import { findGeneral, isInCheck, legalMoves, type Side } from '@janggi/engine';
import type { GameServerMessage, GameSnapshot } from '@janggi/protocol';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playCapture, playMove } from '../game/sfx.js';
import { WS_BASE } from './config.js';

export interface OnlineChatLine {
  from: string;
  side: Side | null;
  text: string;
  at: number;
}

export function useOnlineGame(gameId: string) {
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [chat, setChat] = useState<OnlineChatLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const prevRef = useRef<{ ply: number; count: number }>({ ply: -1, count: 0 });

  useEffect(() => {
    let closed = false;
    let ws: WebSocket;
    const connect = () => {
      ws = new WebSocket(`${WS_BASE}/ws/game/${gameId}`);
      wsRef.current = ws;
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data as string) as GameServerMessage;
        if (msg.t === 'state') {
          const snap = msg.snapshot;
          const count = snap.board.reduce((n, p) => (p ? n + 1 : n), 0);
          if (prevRef.current.ply >= 0 && snap.ply > prevRef.current.ply && snap.lastMove && snap.lastMove.from >= 0) {
            (count < prevRef.current.count ? playCapture : playMove)();
          }
          prevRef.current = { ply: snap.ply, count };
          setSnapshot(snap);
          setSelected(null);
        } else if (msg.t === 'chat') {
          setChat((c) => [...c.slice(-100), msg]);
        } else if (msg.t === 'error') {
          setError(msg.message);
          setTimeout(() => setError(null), 2500);
        }
      };
      ws.onclose = () => {
        if (!closed) setTimeout(connect, 1000); // reconnect → server resends state
      };
    };
    connect();
    return () => {
      closed = true;
      ws?.close();
    };
  }, [gameId]);

  const send = useCallback((m: object) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  }, []);

  const you = snapshot?.you ?? null;
  const yourTurn = !!snapshot && snapshot.status === 'playing' && you !== null && snapshot.turn === you;

  const moves = useMemo(
    () => (snapshot && yourTurn ? legalMoves(snapshot.board, snapshot.turn) : []),
    [snapshot, yourTurn],
  );
  const legalTargets = useMemo(
    () => (selected == null ? new Set<number>() : new Set(moves.filter((m) => m.from === selected).map((m) => m.to))),
    [selected, moves],
  );
  const checkSquare = useMemo(() => {
    if (!snapshot) return null;
    return isInCheck(snapshot.board, snapshot.turn) ? findGeneral(snapshot.board, snapshot.turn) : null;
  }, [snapshot]);

  const clickSquare = useCallback(
    (sq: number) => {
      if (!snapshot || !yourTurn) return;
      if (selected != null && legalTargets.has(sq)) {
        send({ t: 'move', from: selected, to: sq });
        setSelected(null);
        return;
      }
      const piece = snapshot.board[sq];
      if (piece && piece.side === snapshot.turn) setSelected(sq);
      else setSelected(null);
    },
    [snapshot, yourTurn, selected, legalTargets, send],
  );

  const canPass = yourTurn && !!snapshot && !isInCheck(snapshot.board, snapshot.turn);

  return {
    snapshot,
    you,
    yourTurn,
    selected,
    legalTargets,
    checkSquare,
    chat,
    error,
    canPass,
    clickSquare,
    pass: () => send({ t: 'pass' }),
    resign: () => send({ t: 'resign' }),
    sendChat: (text: string) => send({ t: 'chat', text }),
  };
}
