import { useEffect, useRef, useState, type FormEvent } from 'react';

type MessageStatus = 'Queued' | 'Sending' | 'Sent' | 'Failed';

interface OutboxMessage {
  clientId: string;
  text: string;
  status: MessageStatus;
}

export default function App() {
  const [online, setOnline] = useState(true);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<OutboxMessage[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const nextIdRef = useRef(1);
  const onlineRef = useRef(online);
  onlineRef.current = online;

  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const drainingRef = useRef(false);

  const updateStatus = (clientId: string, status: MessageStatus) => {
    setMessages((prev) =>
      prev.map((m) => (m.clientId === clientId ? { ...m, status } : m)),
    );
  };

  const sendOne = async (msg: OutboxMessage): Promise<boolean> => {
    updateStatus(msg.clientId, 'Sending');
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: msg.clientId, text: msg.text }),
      });
      if (!res.ok) {
        throw new Error(`Delivery failed for "${msg.text}" (HTTP ${res.status}).`);
      }
      updateStatus(msg.clientId, 'Sent');
      return true;
    } catch (err: unknown) {
      updateStatus(msg.clientId, 'Failed');
      setErrorBanner(
        err instanceof Error ? err.message : 'Message delivery failed.',
      );
      return false;
    }
  };

  const drainQueue = async () => {
    if (drainingRef.current || !onlineRef.current) return;
    drainingRef.current = true;
    try {
      while (onlineRef.current) {
        const next = messagesRef.current.find((m) => m.status === 'Queued');
        if (!next) break;
        await sendOne(next);
        // Yield a microtask so messagesRef reflects latest state
        await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      drainingRef.current = false;
    }
  };

  useEffect(() => {
    if (online) {
      void drainQueue();
    }
  }, [online, messages.length]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    setErrorBanner(null);

    const newMsg: OutboxMessage = {
      clientId: `msg-${nextIdRef.current++}`,
      text,
      status: 'Queued',
    };
    const nextList = [...messagesRef.current, newMsg];
    messagesRef.current = nextList;
    setMessages(nextList);

    if (onlineRef.current) {
      void drainQueue();
    }
  };

  const handleRetry = (msg: OutboxMessage) => {
    setErrorBanner(null);
    const nextList = messagesRef.current.map((m) =>
      m.clientId === msg.clientId ? { ...m, status: 'Queued' as const } : m,
    );
    messagesRef.current = nextList;
    setMessages(nextList);
    if (onlineRef.current) {
      void drainQueue();
    }
  };

  const queuedCount = messages.filter(
    (m) => m.status === 'Queued' || m.status === 'Sending',
  ).length;

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Offline Outbox</h1>
          <p className="subtitle">
            Strict FIFO offline message queue with automatic reconnect sync and retry.
          </p>
        </div>

        <button
          type="button"
          className={`btn ${online ? 'btn-secondary' : 'btn-primary'}`}
          onClick={() => setOnline((prev) => !prev)}
        >
          {online ? 'Go Offline' : 'Go Online'}
        </button>
      </header>

      <div className="status-bar" role="status" aria-live="polite">
        <span className={`conn-pill ${online ? 'is-online' : 'is-offline'}`}>
          {online ? 'Online' : 'Offline'}
        </span>
        <span>Queued: {queuedCount}</span>
      </div>

      {errorBanner && (
        <div role="alert" className="alert-box">
          {errorBanner}
        </div>
      )}

      <form className="composer" onSubmit={handleSubmit}>
        <label htmlFor="message-input" className="composer-label">
          Message
        </label>
        <div className="composer-row">
          <input
            id="message-input"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message..."
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primary">
            Send
          </button>
        </div>
      </form>

      {messages.length === 0 ? (
        <p className="empty">No messages sent yet.</p>
      ) : (
        <ul className="msg-list">
          {messages.map((msg) => (
            <li key={msg.clientId} className="msg-item">
              <div className="msg-body">
                <p className="msg-text">{msg.text}</p>
                <span className={`state-tag state-${msg.status.toLowerCase()}`}>
                  {msg.status}
                </span>
              </div>
              {msg.status === 'Failed' && (
                <button
                  type="button"
                  className="btn btn-danger"
                  aria-label={`Retry ${msg.text}`}
                  onClick={() => handleRetry(msg)}
                >
                  Retry
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
