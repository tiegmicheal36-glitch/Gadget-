import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { request, send } from './api';
import type { Connection } from './realtime';

export type Conversation = { id: number; status: 'open' | 'resolved'; updatedAt: string; customerName: string; customerEmail: string; lastMessage: string; lastSender: string; unread: number };
type Message = { id: number; sender: 'customer' | 'admin'; body: string; createdAt: string; readAt: string | null; clientId: string; emailStatus: string };
type Pending = { clientId: string; body: string; failed?: string };
type Side = 'customer' | 'admin';

export const when = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })}, ${time}`;
};

export function useConversations(admin: boolean, tick: number, enabled: boolean) {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { const d = await request<{ conversations: Conversation[] }>(`/support/conversations${admin ? '?all=1' : ''}`); setList(d.conversations); setError(''); }
    catch (e) { setError((e as Error).message); }
  }, [admin]);
  useEffect(() => { if (enabled) void load(); }, [enabled, tick, load]);
  return { list, error, load };
}

export function ConnectionBadge({ connection }: { connection: Connection }) {
  return <span className={`connection ${connection}`} role="status">{connection === 'online' ? 'Live' : connection === 'connecting' ? 'Connecting…' : 'Offline, reconnecting…'}</span>;
}

/** One conversation. With `conversationId` null, the first message starts a new one. */
export function Thread({ side, conversationId, tick, onStarted, onStatus }: {
  side: Side; conversationId: number | null; tick: number; onStarted?: (id: number) => void; onStatus?: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const [loading, setLoading] = useState(conversationId !== null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState<Pending[]>([]);
  const [draft, setDraft] = useState('');
  const [visible, setVisible] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const query = side === 'admin' ? '?as=admin' : '';

  const load = useCallback(async () => {
    if (conversationId === null) return;
    try {
      const d = await request<{ status: 'open' | 'resolved'; messages: Message[] }>(`/support/conversations/${conversationId}${query}`);
      setMessages(d.messages); setStatus(d.status); setError('');
      setPending(p => p.filter(x => !d.messages.some(m => m.clientId === x.clientId)));
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [conversationId, query]);
  useEffect(() => { void load(); }, [load, tick]);

  // Only count a message as read when the chat is actually on screen.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.3 });
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const markRead = () => {
      if (visible && !document.hidden && conversationId !== null && messages.some(m => m.sender !== side && !m.readAt))
        void send('POST', `/support/conversations/${conversationId}/read${query}`).catch(() => {});
    };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    return () => document.removeEventListener('visibilitychange', markRead);
  }, [visible, messages, conversationId, side, query]);

  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [messages.length, pending.length, loading]);

  const deliver = async (item: Pending) => {
    setPending(p => [...p.filter(x => x.clientId !== item.clientId), { clientId: item.clientId, body: item.body }]);
    try {
      const body = { body: item.body, clientId: item.clientId };
      if (conversationId === null) {
        const d = await send<{ conversationId: number }>('POST', '/support/conversations', body);
        onStarted?.(d.conversationId);
      } else {
        const d = await send<{ message: Message }>('POST', `/support/conversations/${conversationId}/messages${query}`, body);
        setMessages(m => (m.some(x => x.id === d.message.id) ? m : [...m, d.message]));
        setPending(p => p.filter(x => x.clientId !== item.clientId));
        void load();
      }
    } catch (e) {
      setPending(p => p.map(x => (x.clientId === item.clientId ? { ...x, failed: (e as Error).message } : x)));
    }
  };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    void deliver({ clientId: crypto.randomUUID(), body });
  };
  const changeStatus = async (next: 'open' | 'resolved') => {
    try { await send('PATCH', `/support/conversations/${conversationId}/status`, { status: next }); setStatus(next); onStatus?.(); }
    catch (e) { setError((e as Error).message); }
  };
  const retryEmail = async (id: number) => {
    try { await send('POST', `/support/messages/${id}/email`); await load(); }
    catch (e) { setError((e as Error).message); }
  };

  return <div className="thread" ref={root}>
    {side === 'admin' && conversationId !== null && <div className="thread-bar">
      <span className={`pill ${status}`}>{status === 'open' ? 'Open' : 'Resolved'}</span>
      <button className="outline" onClick={() => void changeStatus(status === 'open' ? 'resolved' : 'open')}>{status === 'open' ? 'Mark resolved' : 'Reopen'}</button>
    </div>}
    <div className="bubbles" ref={scroller} aria-live="polite">
      {loading && <p className="chat-note">Loading messages…</p>}
      {!loading && !messages.length && !pending.length && !error && <p className="chat-note">Send us a message. Our replies appear here and in your email.</p>}
      {messages.map(m => <div key={m.id} className={`bubble ${m.sender === side ? 'mine' : 'theirs'}`}>
        <p>{m.body}</p>
        <small>
          {when(m.createdAt)}
          {m.sender === side && <> · {m.readAt ? 'Read ✓✓' : 'Sent ✓'}</>}
          {side === 'admin' && m.sender === 'admin' && <> · {m.emailStatus === 'sent' ? 'Emailed' : m.emailStatus === 'pending' ? 'Emailing…' : <>Email {m.emailStatus === 'failed' ? 'failed' : 'not set up'} <button type="button" onClick={() => void retryEmail(m.id)}>Retry</button></>}</>}
        </small>
      </div>)}
      {pending.map(p => <div key={p.clientId} className={`bubble mine ${p.failed ? 'failed' : ''}`}>
        <p>{p.body}</p>
        <small>{p.failed ? <>Not sent. {p.failed} <button type="button" onClick={() => void deliver(p)}>Retry</button></> : 'Sending…'}</small>
      </div>)}
      {status === 'resolved' && <p className="chat-note">This conversation is resolved.{side === 'customer' && ' Send a message to reopen it.'}</p>}
    </div>
    {error && <p className="form-message error" role="alert">{error} <button type="button" onClick={() => void load()}>Try again</button></p>}
    <form className="composer" onSubmit={submit}>
      <textarea rows={2} maxLength={4000} value={draft} placeholder="Type a message" aria-label="Message" onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }} />
      <button className="black" disabled={!draft.trim()}>Send</button>
    </form>
  </div>;
}
