import {
  applyMove,
  createInitialState,
  DEFAULT_SETUP,
  gameResult,
  isInCheck,
  legalMoves,
  opponent,
  type GameState,
  type Move,
  type Setup,
  type Side,
} from '@janggi/engine';
import {
  gradeOf,
  type EndReason,
  type GameClientMessage,
  type GameServerMessage,
  type GameSnapshot,
  type Mode,
  type PlayerMeta,
  type TimeControl,
} from '@janggi/protocol';
import type { Env } from '../env.js';
import { insertGame, recordRankedResult } from '../db/queries.js';
import { eloPair } from '../rating/elo.js';

interface RoomData {
  mode: Mode;
  timeControl: TimeControl;
  status: 'waiting' | 'playing' | 'ended';
  players: { cho: PlayerMeta; han: PlayerMeta };
  clocks: { cho: number; han: number }; // milliseconds remaining
  turnStartedAt: number | null;
  lastMove: Move | null;
  moveList: Move[];
  setup: Setup;
  result?: { winner: Side | null; reason: EndReason };
  game: GameState;
  startedAt: number;
  endedAt: number | null;
}

interface Attachment {
  side: Side | null;
  userId: string;
  nickname: string;
}

interface InitBody {
  mode: Mode;
  timeControl: TimeControl;
  players: { cho: PlayerMeta; han: PlayerMeta };
  setup?: Setup;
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

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected websocket', { status: 400 });
    }
    if (!this.data) return new Response('room not initialized', { status: 404 });

    const userId = request.headers.get('X-User-Id') ?? '';
    const nickname = request.headers.get('X-Nickname') ?? 'Guest';
    const side: Side | null =
      this.data.players.cho.userId === userId
        ? 'cho'
        : this.data.players.han.userId === userId
          ? 'han'
          : null;

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const attachment: Attachment = { side, userId, nickname };
    server.serializeAttachment(attachment);
    this.state.acceptWebSocket(server, [side ?? 'spectator']);

    if (side) this.setConnected(side, true);
    this.sendSnapshot(server, side);
    await this.save();
    return new Response(null, { status: 101, webSocket: client });
  }

  private async handleInit(request: Request): Promise<Response> {
    const body = (await request.json()) as InitBody;
    const now = Date.now();
    const mainMs = body.timeControl.main * 1000;
    const setup = body.setup ?? DEFAULT_SETUP;
    const game = createInitialState(setup);
    this.data = {
      mode: body.mode,
      timeControl: body.timeControl,
      status: 'playing',
      players: body.players,
      clocks: { cho: mainMs, han: mainMs },
      turnStartedAt: now,
      lastMove: null,
      moveList: [],
      setup,
      game,
      startedAt: now,
      endedAt: null,
    };
    // Cho moves first: arm the timeout alarm for the side to move.
    await this.state.storage.setAlarm(now + this.data.clocks[game.turn]);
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
        this.sendSnapshot(ws, att.side);
        break;
      case 'resign':
        if (att.side && this.data.status === 'playing') {
          await this.endGame(opponent(att.side), 'resign');
        }
        break;
      case 'move':
      case 'pass':
        await this.handleMove(ws, att, msg);
        break;
    }
  }

  async webSocketClose(ws: WebSocket) {
    const att = ws.deserializeAttachment() as Attachment;
    if (att.side) this.setConnected(att.side, false);
    await this.save();
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    if (!this.data || this.data.status !== 'playing' || this.data.turnStartedAt === null) return;
    const toMove = this.data.game.turn;
    const remaining = this.data.clocks[toMove] - (Date.now() - this.data.turnStartedAt);
    if (remaining <= 0) {
      await this.endGame(opponent(toMove), 'timeout');
    } else {
      await this.state.storage.setAlarm(Date.now() + remaining);
    }
  }

  /* ------------------------------- Logic -------------------------------- */

  private async handleMove(
    ws: WebSocket,
    att: Attachment,
    msg: Extract<GameClientMessage, { t: 'move' } | { t: 'pass' }>,
  ) {
    const d = this.data!;
    if (d.status !== 'playing') return this.sendError(ws, 'game not in progress');
    if (att.side !== d.game.turn) return this.sendError(ws, 'not your turn');

    const move: Move = msg.t === 'pass' ? { from: -1, to: -1 } : { from: msg.from, to: msg.to };

    if (msg.t === 'pass') {
      if (isInCheck(d.game.board, d.game.turn)) return this.sendError(ws, 'cannot pass in check');
    } else {
      const legal = legalMoves(d.game.board, d.game.turn).some(
        (m) => m.from === move.from && m.to === move.to,
      );
      if (!legal) return this.sendError(ws, 'illegal move');
    }

    // Deduct clock and apply.
    const now = Date.now();
    const mover = d.game.turn;
    d.clocks[mover] = d.clocks[mover] - (now - (d.turnStartedAt ?? now)) + d.timeControl.increment * 1000;
    d.game = applyMove(d.game, move);
    d.lastMove = move;
    d.moveList.push(move);
    d.turnStartedAt = now;

    const result = gameResult(d.game);
    if (result.status === 'checkmate') {
      await this.endGame(result.winner, 'checkmate');
      return;
    }
    if (result.status === 'bikjang' || result.status === 'repetition') {
      await this.endGame(null, result.status === 'bikjang' ? 'bikjang' : 'repetition');
      return;
    }

    await this.state.storage.setAlarm(now + d.clocks[d.game.turn]);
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
    this.broadcastSnapshot();
    await this.persist();
    await this.save();
  }

  private async persist() {
    const d = this.data!;
    const { cho, han } = d.players;
    const scoreHan = d.result?.winner === 'han' ? 1 : d.result?.winner === 'cho' ? 0 : 0.5;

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
      timeControl: `${d.timeControl.main}+${d.timeControl.increment}`,
      hanBefore: han.rating,
      hanAfter,
      choBefore: cho.rating,
      choAfter,
      startedAt: d.startedAt,
      endedAt: d.endedAt ?? Date.now(),
    }).catch(() => {});
  }

  private setConnected(side: Side, connected: boolean) {
    if (!this.data) return;
    this.data.players[side].connected = connected;
    this.broadcastSnapshot();
  }

  /* ----------------------------- Messaging ------------------------------ */

  private liveClocks(): { cho: number; han: number } {
    const d = this.data!;
    const clocks = { ...d.clocks };
    if (d.status === 'playing' && d.turnStartedAt !== null) {
      const toMove = d.game.turn;
      clocks[toMove] = Math.max(0, clocks[toMove] - (Date.now() - d.turnStartedAt));
    }
    return clocks;
  }

  private snapshotFor(side: Side | null): GameSnapshot {
    const d = this.data!;
    const withGrade = (m: PlayerMeta): PlayerMeta => ({ ...m, grade: gradeOf(m.rating) });
    return {
      board: d.game.board,
      turn: d.game.turn,
      ply: d.game.ply,
      status: d.status,
      lastMove: d.lastMove,
      clocks: this.liveClocks(),
      players: { cho: withGrade(d.players.cho), han: withGrade(d.players.han) },
      result: d.result,
      you: side,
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
    for (const ws of this.state.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      this.send(ws, { t: 'state', snapshot: this.snapshotFor(att?.side ?? null) });
    }
  }

  private broadcastChat(att: Attachment, text: string) {
    const clean = text.slice(0, 300);
    for (const ws of this.state.getWebSockets()) {
      this.send(ws, { t: 'chat', from: att.nickname, side: att.side, text: clean, at: Date.now() });
    }
  }
}
