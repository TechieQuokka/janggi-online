import type { WingSetup } from '@janggi/engine';
import type {
  LobbyClientMessage,
  LobbyServerMessage,
  Mode,
  RoomInfo,
  TimeControl,
} from '@janggi/protocol';
import { useCallback, useEffect, useRef, useState } from 'react';
import { WS_BASE } from './config.js';

export interface LobbyChatLine {
  from: string;
  text: string;
  at: number;
}

export interface CreateRoomOptions {
  name: string;
  mode: Mode;
  timeControl: TimeControl;
  password?: string;
}

export function useLobby(
  onMatched: (gameId: string, side: 'cho' | 'han') => void,
  onRoomCreated?: (roomId: string) => void,
) {
  const [online, setOnline] = useState(0);
  const [queuedMode, setQueuedMode] = useState<Mode | null>(null);
  const [rooms, setRooms] = useState<RoomInfo[]>([]);
  const [chat, setChat] = useState<LobbyChatLine[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const matchedRef = useRef(onMatched);
  matchedRef.current = onMatched;
  const roomCreatedRef = useRef(onRoomCreated);
  roomCreatedRef.current = onRoomCreated;

  useEffect(() => {
    const ws = new WebSocket(`${WS_BASE}/ws/lobby`);
    wsRef.current = ws;
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data as string) as LobbyServerMessage;
      switch (msg.t) {
        case 'online':
          setOnline(msg.count);
          break;
        case 'queued':
          setQueuedMode(msg.mode);
          break;
        case 'matched':
          setQueuedMode(null);
          matchedRef.current(msg.gameId, msg.side);
          break;
        case 'rooms':
          setRooms(msg.rooms);
          break;
        case 'roomCreated':
          roomCreatedRef.current?.(msg.roomId);
          break;
        case 'lobbyChat':
          setChat((c) => [...c.slice(-100), { from: msg.from, text: msg.text, at: msg.at }]);
          break;
      }
    };
    return () => ws.close();
  }, []);

  const send = useCallback((m: LobbyClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);

  return {
    online,
    queuedMode,
    rooms,
    chat,
    queue: (mode: Mode, formation: [WingSetup, WingSetup]) => send({ t: 'queue', mode, formation }),
    cancelQueue: () => {
      send({ t: 'cancelQueue' });
      setQueuedMode(null);
    },
    createRoom: (opts: CreateRoomOptions) => send({ t: 'createRoom', ...opts }),
    sendChat: (text: string) => send({ t: 'chat', text }),
  };
}
