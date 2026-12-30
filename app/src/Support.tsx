import { useEffect, useState } from 'react';
import { ConnectionBadge, Thread, useConversations, when } from './Chat';
import type { Connection } from './realtime';
import type { User } from './api';

export default function Support({ user, storeName, tick, connection, openId, onSignIn, onAdmin }: {
  user: User | null; storeName: string; tick: number; connection: Connection; openId: number | null; onSignIn: () => void; onAdmin: () => void;
}) {
  const { list, error, load } = useConversations(false, tick, Boolean(user));
  // undefined: not chosen yet. null: writing a new conversation.
  const [selected, setSelected] = useState<number | null | undefined>(openId ?? undefined);
  const [fresh, setFresh] = useState(0);
  useEffect(() => { if (selected === undefined && list) setSelected(list[0]?.id ?? null); }, [list, selected]);

  return <section id="support" className="support">
    <p className="eyebrow">WE ARE HERE TO HELP</p>
    <h2>Customer Support</h2>
    {!user ? <div className="support-signin">
      <p>Sign in to chat with {storeName} support and see your earlier conversations.</p>
      <button className="black" onClick={onSignIn}>Sign in to start chatting</button>
    </div> : user.role === 'admin' ? <div className="support-signin">
      <p>You are signed in as the administrator. Customer conversations are in the admin dashboard.</p>
      <button className="black" onClick={onAdmin}>Open Live Chat</button>
    </div> : <>
      <ConnectionBadge connection={connection} />
      <div className="chat">
        <aside className="chat-list">
          <button className="black full" onClick={() => { setSelected(null); setFresh(f => f + 1); }}>New conversation</button>
          {error && <p className="form-message error">{error} <button onClick={() => void load()}>Try again</button></p>}
          {!list && !error && <p className="chat-note">Loading…</p>}
          {list?.map(c => <button key={c.id} className={selected === c.id ? 'chat-item active' : 'chat-item'} onClick={() => setSelected(c.id)}>
            <span><b>Conversation #{c.id}</b><time>{when(c.updatedAt)}</time></span>
            <span className="preview">{c.lastSender === 'customer' ? 'You: ' : ''}{c.lastMessage}</span>
            <span><i className={`pill ${c.status}`}>{c.status === 'open' ? 'Open' : 'Resolved'}</i>{c.unread > 0 && <em className="unread">{c.unread} new</em>}</span>
          </button>)}
        </aside>
        {selected !== undefined && <Thread key={selected ?? `new${fresh}`} side="customer" conversationId={selected} tick={tick}
          onStarted={id => { setSelected(id); void load(); }} />}
      </div>
    </>}
  </section>;
}
