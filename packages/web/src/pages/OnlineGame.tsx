import type { GameSnapshot, PlayerMeta } from '@janggi/protocol';
import type { Side } from '@janggi/engine';
import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BoardSvg } from '../board/BoardSvg.js';
import { SoundToggle } from '../game/SoundToggle.js';
import { Chat } from '../online/Chat.js';
import { mmss, useNow } from '../online/format.js';
import { useOnlineGame } from '../online/useOnlineGame.js';

function resultText(snap: GameSnapshot): string {
  if (snap.status !== 'ended' || !snap.result) return '';
  const reason: Record<string, string> = {
    checkmate: 'checkmate',
    resign: 'resignation',
    timeout: 'timeout',
    bikjang: 'bikjang',
    repetition: 'repetition',
    disconnect: 'disconnect',
  };
  const w = snap.result.winner;
  const label = w ? `${w === 'han' ? 'Han (漢)' : 'Cho (楚)'} wins` : 'Draw';
  return `${label} · ${reason[snap.result.reason] ?? ''}`;
}

function PlayerBar({
  meta,
  side,
  clockMs,
  active,
}: {
  meta: PlayerMeta | null;
  side: Side;
  clockMs: number;
  active: boolean;
}) {
  return (
    <div className={`player-bar ${active ? 'active' : ''} side-${side}`}>
      <span className="dot" />
      <span className="player-name">{meta?.nickname ?? 'Opponent'}</span>
      <span className="player-side">
        {meta?.grade ?? ''} · {side === 'han' ? 'Han' : 'Cho'}
        {meta && meta.connected === false ? ' · disconnected' : ''}
      </span>
      <span className="clock">{mmss(clockMs)}</span>
    </div>
  );
}

export function OnlineGame() {
  const { id = '' } = useParams();
  const g = useOnlineGame(id);
  const now = useNow(250);
  const snapAt = useRef(Date.now());
  useEffect(() => {
    snapAt.current = Date.now();
  }, [g.snapshot]);

  if (!g.snapshot) {
    return (
      <div className="page">
        <header className="topbar">
          <Link to="/online" className="logo">
            Janggi
          </Link>
          <span className="page-title">Connecting…</span>
        </header>
      </div>
    );
  }

  const snap = g.snapshot;
  const you: Side = snap.you ?? 'han';
  const opp: Side = you === 'han' ? 'cho' : 'han';
  const flipped = you === 'cho';

  const clockOf = (side: Side) => {
    const base = snap.clocks[side];
    const active = snap.status === 'playing' && snap.turn === side;
    return active ? base - (now - snapAt.current) : base;
  };

  return (
    <div className="page">
      <header className="topbar">
        <Link to="/online" className="logo">
          Janggi
        </Link>
        <span className="page-title">Online game</span>
        {g.error && <span className="err">{g.error}</span>}
      </header>

      <div className="game-layout">
        <div className="board-column">
          <PlayerBar
            meta={snap.players[opp]}
            side={opp}
            clockMs={clockOf(opp)}
            active={snap.status === 'playing' && snap.turn === opp}
          />
          <div className="board-wrap">
            <BoardSvg
              board={snap.board}
              flipped={flipped}
              selected={g.selected}
              legalTargets={g.legalTargets}
              lastMove={snap.lastMove}
              checkSquare={g.checkSquare}
              onSquareClick={g.clickSquare}
            />
          </div>
          <PlayerBar
            meta={snap.players[you]}
            side={you}
            clockMs={clockOf(you)}
            active={snap.status === 'playing' && snap.turn === you}
          />
        </div>

        <aside className="side-panel">
          <div className={`status ${snap.status === 'ended' ? 'over' : ''}`}>
            {snap.status === 'ended'
              ? resultText(snap)
              : g.yourTurn
                ? 'Your move'
                : "Opponent's move"}
          </div>
          <div className="controls">
            <button onClick={g.pass} disabled={!g.canPass}>
              Pass
            </button>
            <button onClick={g.resign} disabled={snap.status !== 'playing' || snap.you === null}>
              Resign
            </button>
            <SoundToggle />
          </div>
          <Chat
            lines={g.chat.map((c) => ({ from: c.from, text: c.text, at: c.at }))}
            onSend={g.sendChat}
          />
        </aside>
      </div>
    </div>
  );
}
