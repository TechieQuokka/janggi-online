import { opponent, scores, type Side, type WingSetup } from '@janggi/engine';
import { isNoLimit, type GameSnapshot, type PlayerMeta, type SideClock } from '@janggi/protocol';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BoardSvg } from '../board/BoardSvg.js';
import { CapturedTray } from '../game/CapturedTray.js';
import { capturedByEach, type CapturedPiece } from '../game/captured.js';
import { ClockView } from '../game/ClockView.js';
import { SoundToggle } from '../game/SoundToggle.js';
import { FormationPicker } from '../game/FormationPicker.js';
import { DEFAULT_WINGS } from '../game/formations.js';
import { Chat } from '../online/Chat.js';
import { useNow } from '../online/format.js';
import { useOnlineGame } from '../online/useOnlineGame.js';
import { useMeContext } from '../online/MeContext.js';
import { Brand } from '../ui/Brand.js';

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
  score,
  captured,
  clock,
  active,
  showClock,
}: {
  meta: PlayerMeta | null;
  side: Side;
  score: number;
  captured: CapturedPiece[];
  clock: SideClock;
  active: boolean;
  showClock: boolean;
}) {
  return (
    <div className={`player-bar ${active ? 'active' : ''} side-${side}`}>
      <span className="dot" />
      <span className="player-name">{meta?.nickname ?? 'Empty seat'}</span>
      <span className="player-side">
        {meta?.grade ? `${meta.grade} · ` : ''}
        {side === 'han' ? 'Han (漢)' : 'Cho (楚)'}
        {meta && meta.connected === false ? ' · disconnected' : ''}
        {meta?.ready ? ' · ready' : ''}
      </span>
      <CapturedTray pieces={captured} />
      <span className="player-score" title="Points">
        {score}
      </span>
      {showClock && <ClockView clock={clock} active={active} />}
    </div>
  );
}

/** Side-panel content for a room that hasn't started (or restarted) yet. */
function WaitingPanel({
  snap,
  g,
  myUserId,
}: {
  snap: GameSnapshot;
  g: ReturnType<typeof useOnlineGame>;
  myUserId: string;
}) {
  const [formation, setFormation] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);
  const mySeat: Side | null =
    snap.players.cho?.userId === myUserId
      ? 'cho'
      : snap.players.han?.userId === myUserId
        ? 'han'
        : null;
  const myMeta = mySeat ? snap.players[mySeat] : null;

  const seatButton = (side: Side) => {
    const occupant = snap.players[side];
    if (occupant) return null;
    return (
      <button className="seat-btn" onClick={() => g.sit(side)}>
        Sit as {side === 'cho' ? 'Cho (楚)' : 'Han (漢)'}
      </button>
    );
  };

  return (
    <>
      <div className="status">Waiting for players…</div>
      <p className="hint">
        Both players sit and press Ready — the game starts automatically. Cho moves first;
        Han gets +1.5 points.
      </p>
      <div className="controls">
        {seatButton('cho')}
        {seatButton('han')}
        {mySeat && <button onClick={g.stand}>Stand up</button>}
      </div>
      {mySeat && (
        <>
          <FormationPicker label="Your" value={formation} onChange={setFormation} />
          {myMeta?.ready ? (
            <button onClick={g.unready}>Cancel ready</button>
          ) : (
            <button className="start-btn" onClick={() => g.ready(formation)}>
              Ready
            </button>
          )}
        </>
      )}
      {(snap.spectators ?? 0) > 0 && (
        <p className="hint">👁 {snap.spectators} watching</p>
      )}
    </>
  );
}

export function OnlineGame() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const { me } = useMeContext();
  const g = useOnlineGame(id, params.get('pw') ?? undefined);
  const now = useNow(250);
  const snapAt = useRef(Date.now());
  useEffect(() => {
    snapAt.current = Date.now();
  }, [g.snapshot]);

  // The side panel is a drawer: closed for a clear board while playing, opened
  // automatically when the game is waiting (seat/ready) or ended (result/rematch).
  const status = g.snapshot?.status;
  const [panelOpen, setPanelOpen] = useState(false);
  useEffect(() => {
    if (status) setPanelOpen(status !== 'playing');
  }, [status]);
  // A pending take-back request needs attention, so surface the panel.
  const pendingUndo = g.snapshot?.undoBy ?? null;
  useEffect(() => {
    if (pendingUndo) setPanelOpen(true);
  }, [pendingUndo]);

  if (g.joinError) {
    return (
      <div className="page hall">
        <header className="topbar hall-topbar">
          <Brand />
        </header>
        <main className="setup-main">
          <section className="hanji-card setup-panel">
            <h1 className="setup-title">Cannot enter</h1>
            <p className="setup-sub">{g.joinError}</p>
            <Link className="btn-gold" to="/online">
              Back to lobby
            </Link>
          </section>
        </main>
      </div>
    );
  }

  if (!g.snapshot) {
    return (
      <div className="page">
        <header className="topbar">
          <Brand />
          <span className="page-title">Connecting…</span>
        </header>
      </div>
    );
  }

  const snap = g.snapshot;
  const waiting = snap.status === 'waiting';
  const you: Side = snap.you ?? 'han';
  const opp: Side = you === 'han' ? 'cho' : 'han';
  const flipped = you === 'cho';
  const mySeat: Side | null =
    me && snap.players.cho?.userId === me.id
      ? 'cho'
      : me && snap.players.han?.userId === me.id
        ? 'han'
        : null;
  const myRematchVote = mySeat ? (snap.rematch?.[mySeat] ?? false) : false;
  const rematchVotes = (snap.rematch?.cho ? 1 : 0) + (snap.rematch?.han ? 1 : 0);

  const liveClock = (side: Side): SideClock => {
    const c = snap.clocks[side];
    const active = snap.status === 'playing' && snap.turn === side;
    const elapsed = active ? now - snapAt.current : 0;
    return c.inByoyomi
      ? { ...c, periodMs: Math.max(0, c.periodMs - elapsed) }
      : { ...c, mainMs: Math.max(0, c.mainMs - elapsed) };
  };
  const s = scores(snap.board);
  const captured = capturedByEach(snap.board);
  const showClock = !waiting && !isNoLimit(snap.timeControl);

  // Take-back (무르기): you may ask to undo your own last move; the opponent
  // must approve. A pending request pops the panel open so it is not missed.
  const undoBy = snap.undoBy ?? null;
  const iCanRequestUndo =
    snap.status === 'playing' &&
    mySeat !== null &&
    !undoBy &&
    !!snap.lastMove &&
    snap.turn === opponent(mySeat);
  const undoToApprove = mySeat !== null && undoBy === opponent(mySeat) ? undoBy : null;
  const undoPendingMine = mySeat !== null && undoBy === mySeat;

  return (
    <div className="page">
      <header className="topbar">
        <Brand />
        <span className="page-title">
          {snap.roomName ?? 'Online game'}
          {snap.you === null ? ' · spectating' : ''}
        </span>
        {g.error && <span className="err">{g.error}</span>}
        <Link to="/online" style={{ marginLeft: g.error ? undefined : 'auto' }} className="page-title">
          Lobby
        </Link>
      </header>

      <div className="game-layout">
        <div className="board-column">
          <PlayerBar
            meta={snap.players[opp]}
            side={opp}
            score={s[opp]}
            captured={captured[opp]}
            clock={liveClock(opp)}
            active={snap.status === 'playing' && snap.turn === opp}
            showClock={showClock}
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
            score={s[you]}
            captured={captured[you]}
            clock={liveClock(you)}
            active={snap.status === 'playing' && snap.turn === you}
            showClock={showClock}
          />
        </div>

        <button className="panel-toggle" onClick={() => setPanelOpen(true)}>
          ☰ Menu
        </button>
        {panelOpen && (
          <button
            className="panel-scrim"
            aria-label="Close menu"
            onClick={() => setPanelOpen(false)}
          />
        )}
        <aside className={`side-panel ${panelOpen ? 'open' : ''}`}>
          <div className="panel-head">
            <span>Menu</span>
            <button className="panel-close" aria-label="Close" onClick={() => setPanelOpen(false)}>
              ×
            </button>
          </div>
          {waiting ? (
            <WaitingPanel snap={snap} g={g} myUserId={me?.id ?? ''} />
          ) : (
            <>
              <div className={`status ${snap.status === 'ended' ? 'over' : ''}`}>
                {snap.status === 'ended'
                  ? resultText(snap)
                  : g.yourTurn
                    ? 'Your move'
                    : snap.you === null
                      ? 'Watching'
                      : "Opponent's move"}
              </div>
              <div className="controls">
                {snap.status === 'playing' && snap.you !== null && (
                  <>
                    <button onClick={g.pass} disabled={!g.canPass}>
                      Pass
                    </button>
                    <button onClick={g.undoRequest} disabled={!iCanRequestUndo}>
                      Undo (무르기)
                    </button>
                    <button onClick={g.resign}>Resign</button>
                  </>
                )}
                {snap.status === 'ended' && mySeat && (
                  <button className="start-btn" onClick={g.rematch} disabled={myRematchVote}>
                    {myRematchVote ? `Rematch ${rematchVotes}/2…` : `Rematch (${rematchVotes}/2)`}
                  </button>
                )}
                <SoundToggle />
              </div>
              {undoToApprove && (
                <div className="undo-prompt">
                  <p>Opponent asks to take back their last move.</p>
                  <div className="controls">
                    <button className="start-btn" onClick={() => g.undoRespond(true)}>
                      Allow
                    </button>
                    <button onClick={() => g.undoRespond(false)}>Decline</button>
                  </div>
                </div>
              )}
              {undoPendingMine && (
                <p className="hint">Take-back requested — waiting for the opponent…</p>
              )}
            </>
          )}
          <Chat
            lines={g.chat.map((c) => ({ from: c.from, text: c.text, at: c.at }))}
            onSend={g.sendChat}
          />
        </aside>
      </div>
    </div>
  );
}
