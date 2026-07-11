import { useState } from 'react';

interface Line {
  from: string;
  text: string;
  at: number;
}

export function Chat({ lines, onSend }: { lines: Line[]; onSend: (text: string) => void }) {
  const [draft, setDraft] = useState('');
  const submit = () => {
    const t = draft.trim();
    if (!t) return;
    onSend(t);
    setDraft('');
  };
  return (
    <div className="chat">
      <div className="chat-log">
        {lines.map((l, i) => (
          <div key={i} className="chat-line">
            <span className="chat-from">{l.from}</span>
            <span className="chat-text">{l.text}</span>
          </div>
        ))}
        {lines.length === 0 && <div className="chat-empty">Say hello in the chat.</div>}
      </div>
      <div className="chat-input">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="Type a message…"
          maxLength={300}
        />
        <button onClick={submit}>Send</button>
      </div>
    </div>
  );
}
