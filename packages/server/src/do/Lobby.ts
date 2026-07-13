import type { Side, WingSetup } from '@janggi/engine';
import {
  DEFAULT_TIME_CONTROL,
  NO_LIMIT,
  ROOM_NAME_MAX,
  ROOM_PASSWORD_MAX,
  gradeOf,
  isNoLimit,
  type LobbyClientMessage,
  type LobbyServerMessage,
  type Mode,
  type PlayerMeta,
  type RoomInfo,
  type TimeControl,
} from '@janggi/protocol';
import type { Env } from '../env.js';

interface LobbyAttachment {
  userId: string;
  nickname: string;
  rating: number;
}

interface QueueEntry {
  userId: string;
  nickname: string;
  rating: number;
  formation: [WingSetup, WingSetup];
}

const DEFAULT_WINGS: [WingSetup, WingSetup] = ['MS', 'MS'];

export class Lobby {
  private queues: Record<Mode, QueueEntry[]> = { ranked: [], casual: [] };
  /** Live room directory, maintained by reports from GameRoom DOs. */
  private rooms: Record<string, RoomInfo> = {};

  constructor(
    private state: DurableObjectState,
    private env: Env,
  ) {
    this.state.blockConcurrencyWhile(async () => {
      this.queues =
        (await this.state.storage.get<Record<Mode, QueueEntry[]>>('queues')) ?? {
          ranked: [],
          casual: [],
        };
      this.rooms = (await this.state.storage.get<Record<string, RoomInfo>>('rooms')) ?? {};
    });
  }

  private async saveQueues() {
    await this.state.storage.put('queues', this.queues);
  }

  private async saveRooms() {
    await this.state.storage.put('rooms', this.rooms);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Internal endpoint: GameRoom DOs report their lifecycle here. Not
    // reachable from the internet — the Worker only forwards WS upgrades.
    if (url.pathname.endsWith('/room-update') && request.method === 'POST') {
      const body = (await request.json()) as { room?: RoomInfo; closedId?: string };
      if (body.closedId) delete this.rooms[body.closedId];
      if (body.room) this.rooms[body.room.id] = body.room;
      await this.saveRooms();
      this.broadcastRooms();
      return Response.json({ ok: true });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected websocket', { status: 400 });
    }
    const userId = request.headers.get('X-User-Id') ?? '';
    const nickname = request.headers.get('X-Nickname') ?? 'Guest';
    const rating = Number(request.headers.get('X-Rating') ?? '1500');

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    server.serializeAttachment({ userId, nickname, rating } satisfies LobbyAttachment);
    this.state.acceptWebSocket(server);
    this.broadcastOnline();
    this.trySend(server, { t: 'rooms', rooms: this.roomList() });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const att = ws.deserializeAttachment() as LobbyAttachment;
    let msg: LobbyClientMessage;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
    } catch {
      return;
    }
    switch (msg.t) {
      case 'chat':
        this.broadcast({
          t: 'lobbyChat',
          from: att.nickname,
          text: msg.text.slice(0, 300),
          at: Date.now(),
        });
        break;
      case 'cancelQueue':
        this.removeFromQueues(att.userId);
        await this.saveQueues();
        break;
      case 'queue':
        await this.enqueue(msg.mode, att, msg.formation ?? DEFAULT_WINGS);
        break;
      case 'createRoom':
        await this.createRoom(ws, att, msg);
        break;
    }
  }

  async webSocketClose(ws: WebSocket) {
    const att = ws.deserializeAttachment() as LobbyAttachment;
    this.removeFromQueues(att.userId);
    await this.saveQueues();
    this.broadcastOnline();
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  /* ------------------------------- Rooms --------------------------------- */

  private roomList(): RoomInfo[] {
    return Object.values(this.rooms).sort((a, b) => b.createdAt - a.createdAt);
  }

  private async createRoom(
    ws: WebSocket,
    att: LobbyAttachment,
    msg: Extract<LobbyClientMessage, { t: 'createRoom' }>,
  ) {
    const name = msg.name.trim().slice(0, ROOM_NAME_MAX) || `${att.nickname}'s room`;
    const password = msg.password?.slice(0, ROOM_PASSWORD_MAX) || undefined;
    const raw = msg.timeControl;
    const timeControl: TimeControl = isNoLimit(raw)
      ? NO_LIMIT
      : {
          main: Math.min(Math.max(Math.round(raw.main), 0), 3600),
          byoyomi: Math.min(Math.max(Math.round(raw.byoyomi), 5), 120),
          periods: Math.min(Math.max(Math.round(raw.periods), 0), 9),
        };
    const roomId = crypto.randomUUID();

    const stub = this.env.GAME_ROOM.get(this.env.GAME_ROOM.idFromName(roomId));
    const res = await stub
      .fetch('https://do/create', {
        method: 'POST',
        body: JSON.stringify({
          roomId,
          roomName: name,
          mode: msg.mode,
          timeControl,
          password,
          hostUserId: att.userId,
        }),
      })
      .catch(() => null);
    if (!res?.ok) {
      this.trySend(ws, { t: 'error', message: 'could not create room' });
      return;
    }

    this.rooms[roomId] = {
      id: roomId,
      name,
      host: att.nickname,
      hostGrade: gradeOf(att.rating),
      mode: msg.mode,
      timeControl,
      locked: !!password,
      status: 'waiting',
      seats: { cho: null, han: null },
      spectators: 0,
      quick: false,
      createdAt: Date.now(),
    };
    await this.saveRooms();
    this.broadcastRooms();
    this.trySend(ws, { t: 'roomCreated', roomId });
  }

  /* ---------------------------- Quick match ------------------------------ */

  private removeFromQueues(userId: string) {
    for (const mode of Object.keys(this.queues) as Mode[]) {
      this.queues[mode] = this.queues[mode].filter((e) => e.userId !== userId);
    }
  }

  private async enqueue(mode: Mode, att: LobbyAttachment, formation: [WingSetup, WingSetup]) {
    this.removeFromQueues(att.userId);
    // Try to match with the closest-rated waiting opponent.
    const q = this.queues[mode];
    if (q.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < q.length; i++) {
        if (Math.abs(q[i]!.rating - att.rating) < Math.abs(q[bestIdx]!.rating - att.rating)) {
          bestIdx = i;
        }
      }
      const opponent = q.splice(bestIdx, 1)[0]!;
      await this.saveQueues();
      await this.createGame(mode, opponent, {
        userId: att.userId,
        nickname: att.nickname,
        rating: att.rating,
        formation,
      });
      return;
    }
    q.push({ userId: att.userId, nickname: att.nickname, rating: att.rating, formation });
    await this.saveQueues();
    this.sendToUser(att.userId, { t: 'queued', mode });
  }

  private async createGame(mode: Mode, a: QueueEntry, b: QueueEntry) {
    const gameId = crypto.randomUUID();
    const hanFirst = Math.random() < 0.5;
    const hanEntry = hanFirst ? a : b;
    const choEntry = hanFirst ? b : a;
    const meta = (e: QueueEntry): PlayerMeta => ({
      userId: e.userId,
      nickname: e.nickname,
      rating: e.rating,
      grade: gradeOf(e.rating),
      connected: false,
    });

    const stub = this.env.GAME_ROOM.get(this.env.GAME_ROOM.idFromName(gameId));
    await stub.fetch('https://do/init', {
      method: 'POST',
      body: JSON.stringify({
        roomId: gameId,
        mode,
        timeControl: DEFAULT_TIME_CONTROL,
        players: { han: meta(hanEntry), cho: meta(choEntry) },
        setup: { han: hanEntry.formation, cho: choEntry.formation },
      }),
    });

    // Quick matches appear in the directory too, so others can spectate.
    this.rooms[gameId] = {
      id: gameId,
      name: 'Quick match',
      host: choEntry.nickname,
      hostGrade: gradeOf(choEntry.rating),
      mode,
      timeControl: DEFAULT_TIME_CONTROL,
      locked: false,
      status: 'playing',
      seats: { cho: choEntry.nickname, han: hanEntry.nickname },
      spectators: 0,
      quick: true,
      createdAt: Date.now(),
    };
    await this.saveRooms();
    this.broadcastRooms();

    this.sendToUser(hanEntry.userId, { t: 'matched', gameId, side: 'han' as Side });
    this.sendToUser(choEntry.userId, { t: 'matched', gameId, side: 'cho' as Side });
  }

  /* ----------------------------- Messaging ------------------------------- */

  private sendToUser(userId: string, msg: LobbyServerMessage) {
    for (const ws of this.state.getWebSockets()) {
      const att = ws.deserializeAttachment() as LobbyAttachment | null;
      if (att?.userId === userId) this.trySend(ws, msg);
    }
  }

  private broadcast(msg: LobbyServerMessage) {
    for (const ws of this.state.getWebSockets()) this.trySend(ws, msg);
  }

  private broadcastOnline() {
    this.broadcast({ t: 'online', count: this.state.getWebSockets().length });
  }

  private broadcastRooms() {
    this.broadcast({ t: 'rooms', rooms: this.roomList() });
  }

  private trySend(ws: WebSocket, msg: LobbyServerMessage) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      /* gone */
    }
  }
}
