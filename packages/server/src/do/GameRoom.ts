import {
  applyMove,
  createInitialState,
  DEFAULT_SETUP,
  gameResult,
  isInCheck,
  legalMoves,
  opponent,
  repeatsPosition,
  type GameState,
  type Move,
  type Setup,
  type Side,
  type WingSetup,
} from '@janggi/engine';
import {
  gradeOf,
  isNoLimit,
  type EndReason,
  type GameClientMessage,
  type GameServerMessage,
  type GameSnapshot,
  type Mode,
  type PlayerMeta,
  type RoomInfo,
  type SideClock,
  type TimeControl,
} from '@janggi/protocol';
import type { Env } from '../env.js';
import { insertGame, recordRankedResult } from '../db/queries.js';
import { eloPair } from '../rating/elo.js';

interface Seat extends PlayerMeta {
  formation: [WingSetup, WingSetup];
  ready: boolean;
}

interface RoomData {
  roomId: string;
  roomName: string;
  hostUserId: string | null;
  passwordHash: string | null;
  quick: boolean;
  mode: Mode;
  timeControl: TimeControl;
  status: 'waiting' | 'playing' | 'ended';
  seats: { cho: Seat | null; han: Seat | null };
  clocks: { cho: StoredClock; han: StoredClock };
  turnStartedAt: number | null;
  lastMove: Move | null;
  moveList: Move[];
  setup: Setup;
  result?: { winner: Side | null; reason: EndReason };
  game: GameState | null; // null while waiting
  rematch: { cho: boolean; han: boolean };
  /** Side awaiting the opponent's answer to a take-back (무르기) request. */
  undoBy: Side | null;
  startedAt: number;
  endedAt: number | null;
}

/** Server-side clock: segment-start values (mainMs is the free time left at the
 *  moment the current turn began). `periodMs` is derived only for the wire. */
interface StoredClock {
  mainMs: number;
  periods: number;
  inByoyomi: boolean;
}

function initClock(tc: TimeControl): StoredClock {
  return {
    mainMs: tc.main * 1000,
    periods: tc.periods,
    // A pure byo-yomi control (no free time) starts already counting a period.
    inByoyomi: tc.main <= 0 && tc.periods > 0,
  };
}

/** Current segment allowance in ms for the side to move, or null when the
 *  control has no limit (so no flag-fall alarm is armed). */
function segmentMs(tc: TimeControl, clock: StoredClock): number | null {
  if (isNoLimit(tc)) return null;
  return clock.inByoyomi ? tc.byoyomi * 1000 : clock.mainMs;
}

interface Attachment {
  userId: string;
  nickname: string;
  rating: number;
}

/** Quick-match init: both players known, game starts immediately. */
interface InitBody {
  roomId: string;
  mode: Mode;
  timeControl: TimeControl;
  players: { cho: PlayerMeta; han: PlayerMeta };
  setup?: Setup;
}

/** Lobby-created room: empty seats, host joins via WS and gets auto-seated. */
interface CreateBody {
  roomId: string;
  roomName: string;
  mode: Mode;
  timeControl: TimeControl;
  password?: string;
  hostUserId: string;
}

const DEFAULT_WINGS: [WingSetup, WingSetup] = ['MS', 'MS'];
/** Grace before an empty room's storage is deleted. The room disappears from
 *  the lobby directory immediately; the grace only lets a page refresh
 *  reconnect and resurrect it. */
const CLEANUP_MS = 60 * 1000;

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class GameRoom {
  private data: RoomData | null = null;

  constructor(
    private state: DurableObjectState,
    private env: Env,
  ) {
    this.state.blockConcurrencyWhile(async () => {
      this.data = (await this.state.storage.get<RoomData>('data')) ?? null;
    });
  }

  private async save() {
    if (this.data) await this.state.storage.put('data', this.data);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/init')) return this.handleInit(request);
    if (url.pathname.endsWith('/create')) return this.handleCreate(request);

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected websocket', { status: 400 });
    }
    if (!this.data) return new Response('room not found', { status: 404 });

    const userId = request.headers.get('X-User-Id') ?? '';
    const nickname = request.headers.get('X-Nickname') ?? 'Guest';
    const rating = Number(request.headers.get('X-Rating') ?? '1500');

    // Private room: seated players may always reconnect; everyone else must
    // present the password on the upgrade URL.
    if (this.data.passwordHash && this.seatOf(userId) === null) {
      const pw = url.searchParams.get('pw') ?? '';
      if ((await sha256(pw)) !== this.data.passwordHash) {
        return new Response('wrong password', { status: 403 });
      }
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.serializeAttachment({ userId, nickname, rating } satisfies Attachment);
    this.state.acceptWebSocket(server);

    // The room stays alive while anyone is inside.
    if (this.data.status !== 'playing') await this.state.storage.deleteAlarm();

    const side = this.seatOf(userId);
    if (side) this.data.seats[side]!.connected = true;
    // The creator walks into their empty room: seat them on cho by default.
    if (
      !side &&
      this.data.status === 'waiting' &&
      this.data.hostUserId === userId &&
      !this.data.seats.cho &&
      !this.data.seats.han
    ) {
      this.data.seats.cho = this.newSeat(userId, nickname, rating);
    }

    this.broadcastSnapshot();
    await this.reportToLobby();
    await this.save();
    return new Response(null, { status: 101, webSocket: client });
  }

  private async handleInit(request: Request): Promise<Response> {
    const body = (await request.json()) as InitBody;
    const now = Date.now();
    const setup = body.setup ?? DEFAULT_SETUP;
    const game = createInitialState(setup);
    const seat = (m: PlayerMeta): Seat => ({ ...m, formation: DEFAULT_WINGS, ready: true });
    this.data = {
      roomId: body.roomId,
      roomName: 'Quick match',
      hostUserId: null,
      passwordHash: null,
      quick: true,
      mode: body.mode,
      timeControl: body.timeControl,
      status: 'playing',
      seats: { cho: seat(body.players.cho), han: seat(body.players.han) },
      clocks: { cho: initClock(body.timeControl), han: initClock(body.timeControl) },
      turnStartedAt: now,
      lastMove: null,
      moveList: [],
      setup,
      game,
      rematch: { cho: false, han: false },
      undoBy: null,
      startedAt: now,
      endedAt: null,
    };
    // Cho moves first: arm the flag-fall alarm for the side to move.
    await this.armAlarm();
    await this.save();
    return Response.json({ ok: true });
  }

  private async handleCreate(request: Request): Promise<Response> {
    const body = (await request.json()) as CreateBody;
    this.data = {
      roomId: body.roomId,
      roomName: body.roomName,
      hostUserId: body.hostUserId,
      passwordHash: body.password ? await sha256(body.password) : null,
      quick: false,
      mode: body.mode,
      timeControl: body.timeControl,
      status: 'waiting',
      seats: { cho: null, han: null },
      clocks: { cho: initClock(body.timeControl), han: initClock(body.timeControl) },
      turnStartedAt: null,
      lastMove: null,
      moveList: [],
      setup: DEFAULT_SETUP,
      game: null,
      rematch: { cho: false, han: false },
      undoBy: null,
      startedAt: Date.now(),
      endedAt: null,
    };
    // If nobody ever walks in, clean the room up.
    await this.state.storage.setAlarm(Date.now() + CLEANUP_MS);
    await this.save();
    return Response.json({ ok: true });
  }

  /* --------------------------- WebSocket events -------------------------- */

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    if (!this.data) return;
    const att = ws.deserializeAttachment() as Attachment;
    let msg: GameClientMessage;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return this.sendError(ws, 'bad message');
    }

    switch (msg.t) {
      case 'chat':
        this.broadcastChat(att, msg.text);
        break;
      case 'resync':
        this.sendSnapshot(ws, this.seatOf(att.userId));
        break;
      case 'sit':
        await this.handleSit(ws, att, msg.side);
        break;
      case 'stand':
        await this.handleStand(att);
        break;
      case 'ready':
        await this.handleReady(att, msg.formation, true);
        break;
      case 'unready':
        await this.handleReady(att, undefined, false);
        break;
      case 'rematch':
        await this.handleRematch(att);
        break;
      case 'resign': {
        const side = this.seatOf(att.userId);
        if (side && this.data.status === 'playing') {
          await this.endGame(opponent(side), 'resign');
        }
        break;
      }
      case 'move':
      case 'pass':
        await this.handleMove(ws, att, msg);
        break;
      case 'undoRequest':
        await this.handleUndoRequest(att);
        break;
      case 'undoResponse':
        await this.handleUndoResponse(att, msg.accept);
        break;
    }
  }

  async webSocketClose(ws: WebSocket) {
    if (!this.data) return;
    const att = ws.deserializeAttachment() as Attachment;
    // The closing socket can still appear in getWebSockets() while this
    // handler runs, so count the others explicitly.
    const others = this.state.getWebSockets().filter((s) => s !== ws);
    const side = this.seatOf(att.userId);
    const stillHere = others.some((s) => {
      const a = s.deserializeAttachment() as Attachment | null;
      return a?.userId === att.userId;
    });
    if (side && !stillHere) {
      if (this.data.status === 'playing') {
        this.data.seats[side]!.connected = false; // may reconnect mid-game
      } else {
        this.data.seats[side] = null; // free the seat in waiting/ended rooms
        this.data.rematch[side] = false;
      }
    }
    const empty = others.length === 0;
    if (empty && this.data.status !== 'playing') {
      // Vanish from the lobby list right away; keep storage briefly so a
      // refreshing player can walk back in.
      await this.reportToLobby(true);
      await this.state.storage.setAlarm(Date.now() + CLEANUP_MS);
      await this.save();
      return;
    }
    this.broadcastSnapshot();
    await this.reportToLobby();
    await this.save();
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  /** (Re)arm the flag-fall alarm for the side to move, or clear it when the
   *  control has no time limit. Assumes turnStartedAt marks the segment start. */
  private async armAlarm() {
    const d = this.data;
    if (!d || d.status !== 'playing' || !d.game || d.turnStartedAt === null) return;
    const seg = segmentMs(d.timeControl, d.clocks[d.game.turn]);
    if (seg === null) {
      await this.state.storage.deleteAlarm();
    } else {
      await this.state.storage.setAlarm(d.turnStartedAt + seg);
    }
  }

  async alarm() {
    if (!this.data) return;
    // Playing: the alarm is the byo-yomi / flag-fall timer for the side to move.
    if (this.data.status === 'playing' && this.data.turnStartedAt !== null && this.data.game) {
      const d = this.data;
      const toMove = d.game!.turn;
      const c = d.clocks[toMove];
      const now = Date.now();
      if (!c.inByoyomi) {
        // Free time ran out: drop into byo-yomi (no period spent yet) or, if the
        // control has none, fall on time.
        c.mainMs = 0;
        if (c.periods > 0) {
          c.inByoyomi = true;
          d.turnStartedAt = now;
          await this.armAlarm();
          this.broadcastSnapshot();
          await this.save();
        } else {
          await this.endGame(opponent(toMove), 'timeout');
        }
      } else {
        // A byo-yomi period expired: consume one; losing the last is a timeout.
        c.periods -= 1;
        if (c.periods <= 0) {
          await this.endGame(opponent(toMove), 'timeout');
        } else {
          d.turnStartedAt = now;
          await this.armAlarm();
          this.broadcastSnapshot();
          await this.save();
        }
      }
      return;
    }
    // Waiting/ended: the alarm is the empty-room reaper.
    if (this.state.getWebSockets().length === 0) {
      await this.closeRoom();
    }
  }

  /* ----------------------------- Room logic ------------------------------ */

  private newSeat(userId: string, nickname: string, rating: number): Seat {
    return {
      userId,
      nickname,
      rating,
      grade: gradeOf(rating),
      connected: true,
      formation: DEFAULT_WINGS,
      ready: false,
    };
  }

  private seatOf(userId: string): Side | null {
    if (!this.data) return null;
    if (this.data.seats.cho?.userId === userId) return 'cho';
    if (this.data.seats.han?.userId === userId) return 'han';
    return null;
  }

  private async handleSit(ws: WebSocket, att: Attachment, side: Side) {
    const d = this.data!;
    if (d.status === 'playing') return this.sendError(ws, 'game in progress');
    if (d.seats[side]) return this.sendError(ws, 'seat taken');
    const current = this.seatOf(att.userId);
    if (current) {
      d.seats[side] = { ...d.seats[current]!, ready: false };
      d.seats[current] = null;
    } else {
      d.seats[side] = this.newSeat(att.userId, att.nickname, att.rating);
    }
    await this.afterRoomChange();
  }

  private async handleStand(att: Attachment) {
    const d = this.data!;
    if (d.status === 'playing') return;
    const side = this.seatOf(att.userId);
    if (!side) return;
    d.seats[side] = null;
    d.rematch[side] = false;
    await this.afterRoomChange();
  }

  private async handleReady(
    att: Attachment,
    formation: [WingSetup, WingSetup] | undefined,
    ready: boolean,
  ) {
    const d = this.data!;
    if (d.status !== 'waiting') return;
    const side = this.seatOf(att.userId);
    if (!side) return;
    const seat = d.seats[side]!;
    seat.ready = ready;
    if (formation) seat.formation = formation;
    if (ready && d.seats.cho?.ready && d.seats.han?.ready) {
      this.startGame();
    }
    await this.afterRoomChange();
  }

  /** Both seats are ready: deal the board and start the clocks. */
  private startGame() {
    const d = this.data!;
    const now = Date.now();
    d.setup = { cho: d.seats.cho!.formation, han: d.seats.han!.formation };
    d.game = createInitialState(d.setup);
    d.status = 'playing';
    d.clocks = { cho: initClock(d.timeControl), han: initClock(d.timeControl) };
    d.turnStartedAt = now;
    d.lastMove = null;
    d.moveList = [];
    d.result = undefined;
    d.rematch = { cho: false, han: false };
    d.undoBy = null;
    d.startedAt = now;
    d.endedAt = null;
    // Cho moves first: arm the flag-fall alarm for the side to move.
    void this.armAlarm();
  }

  private async handleRematch(att: Attachment) {
    const d = this.data!;
    if (d.status !== 'ended') return;
    const side = this.seatOf(att.userId);
    if (!side) return;
    d.rematch[side] = true;
    if (d.rematch.cho && d.rematch.han && d.seats.cho && d.seats.han) {
      // Swap sides for fairness, then go back to the waiting/ready flow.
      const prevCho = d.seats.cho;
      d.seats.cho = { ...d.seats.han, ready: false };
      d.seats.han = { ...prevCho, ready: false };
      d.status = 'waiting';
      d.game = null;
      d.result = undefined;
      d.lastMove = null;
      d.moveList = [];
      d.rematch = { cho: false, han: false };
    }
    await this.afterRoomChange();
  }

  private async afterRoomChange() {
    this.broadcastSnapshot();
    await this.reportToLobby();
    await this.save();
  }

  /* ------------------------------ Game logic ----------------------------- */

  private async handleMove(
    ws: WebSocket,
    att: Attachment,
    msg: Extract<GameClientMessage, { t: 'move' } | { t: 'pass' }>,
  ) {
    const d = this.data!;
    if (d.status !== 'playing' || !d.game) return this.sendError(ws, 'game not in progress');
    const side = this.seatOf(att.userId);
    if (side !== d.game.turn) return this.sendError(ws, 'not your turn');

    const move: Move = msg.t === 'pass' ? { from: -1, to: -1 } : { from: msg.from, to: msg.to };

    if (msg.t === 'pass') {
      if (isInCheck(d.game.board, d.game.turn)) return this.sendError(ws, 'cannot pass in check');
    } else {
      const legal = legalMoves(d.game.board, d.game.turn).some(
        (m) => m.from === move.from && m.to === move.to,
      );
      if (!legal) return this.sendError(ws, 'illegal move');
      // Repetition is forbidden rather than drawn: reject the repeating move.
      if (repeatsPosition(d.game, move)) return this.sendError(ws, "Repetition isn't allowed");
    }

    // Deduct clock and apply.
    const now = Date.now();
    const mover = d.game.turn;
    const c = d.clocks[mover];
    const elapsed = now - (d.turnStartedAt ?? now);
    if (!isNoLimit(d.timeControl) && !c.inByoyomi) {
      // Spend free time; if it ran out mid-think, drop into byo-yomi (periods
      // are only spent when a period's clock actually expires via the alarm).
      const remain = c.mainMs - elapsed;
      if (remain > 0) {
        c.mainMs = remain;
      } else {
        c.mainMs = 0;
        c.inByoyomi = true;
      }
    }
    // A move completed within a byo-yomi period keeps every period and refreshes
    // the countdown next turn, so nothing is deducted there.
    d.game = applyMove(d.game, move);
    d.lastMove = move;
    d.moveList.push(move);
    d.turnStartedAt = now;
    d.undoBy = null; // a fresh move voids any pending take-back request

    const result = gameResult(d.game);
    if (result.status === 'checkmate') {
      await this.endGame(result.winner, 'checkmate');
      return;
    }
    if (result.status === 'bikjang' || result.status === 'repetition') {
      await this.endGame(null, result.status === 'bikjang' ? 'bikjang' : 'repetition');
      return;
    }

    await this.armAlarm();
    this.broadcastSnapshot();
    await this.save();
  }

  /** A player asks to take back their own last move (무르기). Only the side that
   *  made the most recent move can request, and only one request at a time. */
  private async handleUndoRequest(att: Attachment) {
    const d = this.data!;
    if (d.status !== 'playing' || !d.game || d.undoBy || d.moveList.length === 0) return;
    const side = this.seatOf(att.userId);
    if (!side || side !== opponent(d.game.turn)) return;
    d.undoBy = side;
    this.broadcastSnapshot();
    await this.save();
  }

  /** The opponent answers a pending take-back. On accept, the last move is
   *  replayed away from the setup so the state stays authoritative. */
  private async handleUndoResponse(att: Attachment, accept: boolean) {
    const d = this.data!;
    if (d.status !== 'playing' || !d.game || !d.undoBy) return;
    const side = this.seatOf(att.userId);
    if (!side || side !== opponent(d.undoBy)) return;
    if (accept) {
      d.moveList.pop();
      let game = createInitialState(d.setup);
      for (const m of d.moveList) game = applyMove(game, m);
      d.game = game;
      d.lastMove = d.moveList[d.moveList.length - 1] ?? null;
      d.turnStartedAt = Date.now();
      await this.armAlarm();
    }
    d.undoBy = null;
    this.broadcastSnapshot();
    await this.save();
  }

  private async endGame(winner: Side | null, reason: EndReason) {
    const d = this.data!;
    d.status = 'ended';
    d.result = { winner, reason };
    d.endedAt = Date.now();
    d.turnStartedAt = null;
    await this.state.storage.deleteAlarm();
    await this.persist();
    // Ratings changed: refresh the seats so a rematch uses fresh numbers.
    this.broadcastSnapshot();
    await this.reportToLobby();
    // Quick-match rooms have no waiting room to return to; reap when empty.
    if (this.state.getWebSockets().length === 0) {
      await this.closeRoom();
      return;
    }
    await this.state.storage.setAlarm(Date.now() + CLEANUP_MS);
    await this.save();
  }

  private async persist() {
    const d = this.data!;
    const cho = d.seats.cho;
    const han = d.seats.han;
    if (!cho || !han) return;
    const scoreHan = d.result?.winner === 'han' ? 1 : d.result?.winner === 'cho' ? 0 : 0.5;
    const hanBefore = han.rating;
    const choBefore = cho.rating;

    let hanAfter = han.rating;
    let choAfter = cho.rating;
    if (d.mode === 'ranked') {
      const next = eloPair(han.rating, cho.rating, scoreHan);
      hanAfter = next.a;
      choAfter = next.b;
      await recordRankedResult(
        this.env.DB,
        {
          userId: han.userId,
          before: han.rating,
          after: hanAfter,
          win: scoreHan === 1,
          draw: scoreHan === 0.5,
        },
        {
          userId: cho.userId,
          before: cho.rating,
          after: choAfter,
          win: scoreHan === 0,
          draw: scoreHan === 0.5,
        },
      ).catch(() => {});
      han.rating = hanAfter;
      cho.rating = choAfter;
      han.grade = gradeOf(hanAfter);
      cho.grade = gradeOf(choAfter);
    }

    const result =
      d.result?.winner === 'han' ? 'han_win' : d.result?.winner === 'cho' ? 'cho_win' : 'draw';
    await insertGame(this.env.DB, {
      id: crypto.randomUUID(),
      mode: d.mode,
      hanId: han.userId,
      choId: cho.userId,
      setup: JSON.stringify(d.setup),
      moves: JSON.stringify(d.moveList),
      result,
      resultReason: d.result?.reason ?? null,
      timeControl: `${d.timeControl.main}+${d.timeControl.byoyomi}x${d.timeControl.periods}`,
      hanBefore,
      hanAfter,
      choBefore,
      choAfter,
      startedAt: d.startedAt,
      endedAt: d.endedAt ?? Date.now(),
    }).catch(() => {});
  }

  /* --------------------------- Lobby directory --------------------------- */

  private spectatorCount(): number {
    let n = 0;
    for (const ws of this.state.getWebSockets()) {
      const a = ws.deserializeAttachment() as Attachment | null;
      if (!a || this.seatOf(a.userId) === null) n++;
    }
    return n;
  }

  private roomInfo(): RoomInfo {
    const d = this.data!;
    const hostSeat = d.seats.cho ?? d.seats.han;
    return {
      id: d.roomId,
      name: d.roomName,
      host: hostSeat?.nickname ?? '—',
      hostGrade: hostSeat?.grade ?? '',
      mode: d.mode,
      timeControl: d.timeControl,
      locked: d.passwordHash !== null,
      status: d.status,
      seats: { cho: d.seats.cho?.nickname ?? null, han: d.seats.han?.nickname ?? null },
      spectators: this.spectatorCount(),
      quick: d.quick,
      createdAt: d.startedAt,
    };
  }

  private async reportToLobby(closed = false) {
    if (!this.data) return;
    const stub = this.env.LOBBY.get(this.env.LOBBY.idFromName('global'));
    await stub
      .fetch('https://do/room-update', {
        method: 'POST',
        body: JSON.stringify(closed ? { closedId: this.data.roomId } : { room: this.roomInfo() }),
      })
      .catch(() => {});
  }

  private async closeRoom() {
    await this.reportToLobby(true);
    await this.state.storage.deleteAll();
    this.data = null;
  }

  /* ----------------------------- Messaging ------------------------------ */

  private liveClocks(): { cho: SideClock; han: SideClock } {
    const d = this.data!;
    const tc = d.timeControl;
    const byoyomiMs = tc.byoyomi * 1000;
    const toMove =
      d.status === 'playing' && d.turnStartedAt !== null && d.game ? d.game.turn : null;
    const elapsed = d.turnStartedAt !== null ? Date.now() - d.turnStartedAt : 0;
    const wire = (side: Side): SideClock => {
      const c = d.clocks[side];
      const active = side === toMove && !isNoLimit(tc);
      let mainMs = c.mainMs;
      let periodMs = byoyomiMs;
      if (active) {
        if (c.inByoyomi) periodMs = Math.max(0, byoyomiMs - elapsed);
        else mainMs = Math.max(0, c.mainMs - elapsed);
      }
      return { mainMs, periods: c.periods, inByoyomi: c.inByoyomi, periodMs };
    };
    return { cho: wire('cho'), han: wire('han') };
  }

  private snapshotFor(side: Side | null): GameSnapshot {
    const d = this.data!;
    // While waiting, show a preview board with the currently chosen formations.
    const game =
      d.game ??
      createInitialState({
        cho: d.seats.cho?.formation ?? DEFAULT_WINGS,
        han: d.seats.han?.formation ?? DEFAULT_WINGS,
      });
    const meta = (s: Seat | null): PlayerMeta | null =>
      s
        ? {
            userId: s.userId,
            nickname: s.nickname,
            rating: s.rating,
            grade: s.grade,
            connected: s.connected,
            ready: d.status === 'waiting' ? s.ready : undefined,
          }
        : null;
    return {
      board: game.board,
      turn: game.turn,
      ply: game.ply,
      status: d.status,
      lastMove: d.lastMove,
      clocks: this.liveClocks(),
      timeControl: d.timeControl,
      players: { cho: meta(d.seats.cho), han: meta(d.seats.han) },
      result: d.result,
      you: side,
      roomName: d.roomName,
      hostUserId: d.hostUserId,
      spectators: this.spectatorCount(),
      rematch: d.status === 'ended' ? d.rematch : undefined,
      undoBy: d.status === 'playing' ? d.undoBy : null,
    };
  }

  private send(ws: WebSocket, msg: GameServerMessage) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* socket gone */
    }
  }

  private sendError(ws: WebSocket, message: string) {
    this.send(ws, { t: 'error', message });
  }

  private sendSnapshot(ws: WebSocket, side: Side | null) {
    this.send(ws, { t: 'state', snapshot: this.snapshotFor(side) });
  }

  private broadcastSnapshot() {
    if (!this.data) return;
    for (const ws of this.state.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      this.send(ws, { t: 'state', snapshot: this.snapshotFor(att ? this.seatOf(att.userId) : null) });
    }
  }

  private broadcastChat(att: Attachment, text: string) {
    const clean = text.slice(0, 300);
    const side = this.seatOf(att.userId);
    for (const ws of this.state.getWebSockets()) {
      this.send(ws, { t: 'chat', from: att.nickname, side, text: clean, at: Date.now() });
    }
  }
}
