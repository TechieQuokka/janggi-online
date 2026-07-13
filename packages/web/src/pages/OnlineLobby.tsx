import type { WingSetup } from '@janggi/engine';
import {
  TIME_PRESETS,
  timeControlLabel,
  type Mode,
  type RoomInfo,
  type TimeControl,
} from '@janggi/protocol';
import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormationPicker } from '../game/FormationPicker.js';
import { DEFAULT_WINGS } from '../game/formations.js';
import { Chat } from '../online/Chat.js';
import { useLobby } from '../online/useLobby.js';
import { Brand } from '../ui/Brand.js';
import { UserChip } from '../ui/UserChip.js';

function statusBadge(room: RoomInfo): { label: string; cls: string } {
  if (room.status === 'playing') return { label: 'Playing', cls: 'playing' };
  if (room.status === 'ended') return { label: 'Finished', cls: 'ended' };
  return { label: 'Waiting', cls: 'waiting' };
}

function RoomRow({ room, onEnter }: { room: RoomInfo; onEnter: (pw?: string) => void }) {
  const [askPw, setAskPw] = useState(false);
  const [pw, setPw] = useState('');
  const badge = statusBadge(room);
  const seated = (room.seats.cho ? 1 : 0) + (room.seats.han ? 1 : 0);
  const joinable = room.status === 'waiting' && seated < 2;

  const enter = () => {
    if (room.locked && !askPw) {
      setAskPw(true);
      return;
    }
    onEnter(room.locked ? pw : undefined);
  };

  return (
    <li className="room-row">
      <div className="room-row-main">
        <span className="room-name">
          {room.locked ? <span aria-label="private room">🔒 </span> : null}
          {room.name}
        </span>
        <span className="room-host">
          {room.host}
          {room.hostGrade ? ` · ${room.hostGrade}` : ''}
        </span>
        <span className={`room-badge mode-${room.mode}`}>
          {room.mode === 'ranked' ? 'Ranked' : 'Casual'}
        </span>
        <span className="room-time">{timeControlLabel(room.timeControl)}</span>
        <span className={`room-badge status-${badge.cls}`}>{badge.label}</span>
        <span className="room-seats">
          {seated}/2{room.spectators > 0 ? ` · 👁 ${room.spectators}` : ''}
        </span>
        <button className="room-enter" onClick={enter}>
          {joinable ? 'Join' : 'Watch'}
        </button>
      </div>
      {askPw && (
        <div className="room-pw">
          <input
            type="password"
            placeholder="Room password"
            value={pw}
            autoFocus
            onChange={(e) => setPw(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && enter()}
          />
          <button onClick={enter}>Enter</button>
          <button onClick={() => setAskPw(false)}>Cancel</button>
        </div>
      )}
    </li>
  );
}

function CreateRoomPanel({
  onCreate,
  onCancel,
}: {
  onCreate: (opts: { name: string; mode: Mode; timeControl: TimeControl; password?: string }) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [mode, setMode] = useState<Mode>('casual');
  const [tc, setTc] = useState<TimeControl>(TIME_PRESETS[1]!);
  const [password, setPassword] = useState('');

  return (
    <div className="create-room">
      <input
        className="create-room-name"
        placeholder="Room name"
        value={name}
        maxLength={24}
        autoFocus
        onChange={(e) => setName(e.target.value)}
      />
      <div className="setup-group">
        <label>Mode</label>
        <div className="choice-row">
          <button className={mode === 'casual' ? 'chosen' : ''} onClick={() => setMode('casual')}>
            Casual
          </button>
          <button className={mode === 'ranked' ? 'chosen' : ''} onClick={() => setMode('ranked')}>
            Ranked
          </button>
        </div>
      </div>
      <div className="setup-group">
        <label>Time</label>
        <div className="choice-row">
          {TIME_PRESETS.map((p) => (
            <button
              key={p.main}
              className={tc.main === p.main ? 'chosen' : ''}
              onClick={() => setTc(p)}
            >
              {timeControlLabel(p)}
            </button>
          ))}
        </div>
      </div>
      <input
        className="create-room-pw"
        type="password"
        placeholder="Password (optional — makes the room private)"
        value={password}
        maxLength={20}
        onChange={(e) => setPassword(e.target.value)}
      />
      <div className="controls">
        <button
          className="start-btn"
          onClick={() => onCreate({ name, mode, timeControl: tc, password: password || undefined })}
        >
          Create room
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

function LobbyMain() {
  const navigate = useNavigate();
  const [wings, setWings] = useState<[WingSetup, WingSetup]>(DEFAULT_WINGS);
  const [creating, setCreating] = useState(false);
  const onMatched = useCallback(
    (gameId: string) => navigate(`/online/game/${gameId}`),
    [navigate],
  );
  const onRoomCreated = useCallback(
    (roomId: string) => navigate(`/online/game/${roomId}`),
    [navigate],
  );
  const lobby = useLobby(onMatched, onRoomCreated);

  const enterRoom = (room: RoomInfo, pw?: string) => {
    const q = pw ? `?pw=${encodeURIComponent(pw)}` : '';
    navigate(`/online/game/${room.id}${q}`);
  };

  return (
    <div className="lobby-grid rooms-layout">
      <section className="hanji-card lobby-card rooms-card">
        <div className="rooms-head">
          <h2 className="card-heading">Rooms</h2>
          <span className="muted">{lobby.online} online</span>
          {!creating && (
            <button className="btn-gold rooms-create" onClick={() => setCreating(true)}>
              Create room
            </button>
          )}
        </div>
        {creating && (
          <CreateRoomPanel
            onCreate={(opts) => {
              lobby.createRoom(opts);
              setCreating(false);
            }}
            onCancel={() => setCreating(false)}
          />
        )}
        {lobby.rooms.length === 0 ? (
          <p className="muted rooms-empty">
            No rooms yet — create one and wait for a challenger, or use quick match.
          </p>
        ) : (
          <ul className="room-list">
            {lobby.rooms.map((r) => (
              <RoomRow key={r.id} room={r} onEnter={(pw) => enterRoom(r, pw)} />
            ))}
          </ul>
        )}
      </section>

      <div className="lobby-side">
        <section className="hanji-card lobby-card">
          <h2 className="card-heading">Quick match</h2>
          <FormationPicker label="Your" value={wings} onChange={setWings} />
          {lobby.queuedMode ? (
            <>
              <p>Finding an opponent… ({lobby.queuedMode})</p>
              <button onClick={lobby.cancelQueue}>Cancel</button>
            </>
          ) : (
            <div className="controls">
              <button className="start-btn" onClick={() => lobby.queue('ranked', wings)}>
                Ranked
              </button>
              <button onClick={() => lobby.queue('casual', wings)}>Casual</button>
            </div>
          )}
        </section>
        <section className="hanji-card lobby-card">
          <h2 className="card-heading">Lobby chat</h2>
          <Chat lines={lobby.chat} onSend={lobby.sendChat} />
        </section>
      </div>
    </div>
  );
}

/** The gate above this route guarantees a signed-in session. */
export function OnlineLobby() {
  return (
    <div className="page hall">
      <header className="topbar hall-topbar">
        <Brand />
        <span className="page-title">Online</span>
        <span style={{ marginLeft: 'auto' }}>
          <UserChip />
        </span>
      </header>
      <LobbyMain />
    </div>
  );
}
