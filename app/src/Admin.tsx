import { FormEvent, useCallback, useEffect, useState } from 'react';
import { API, priceLabel, request, send, type Product, type User } from './api';
import { ConnectionBadge, Thread, useConversations, when } from './Chat';
import type { Connection } from './realtime';
import { STARTER_PHONES } from './starterPhones';

export type AdminTab = 'products' | 'chat' | 'settings' | 'account';
type Settings = { storeName: string; whatsappNumber: string; supportEmail: string };
type Notice = { ok: boolean; text: string } | null;
const empty = { name: '', description: '', price: '', category: 'Phones', stock: '1' };

const Note = ({ notice }: { notice: Notice }) => (notice ? <p className={`form-message ${notice.ok ? 'success' : 'error'}`} role="status">{notice.text}</p> : null);

function Products({ onChanged }: { onChanged: () => void }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(empty);
  const [image, setImage] = useState<File | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [preview, setPreview] = useState('');
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const load = useCallback(async () => {
    try { setProducts((await request<{ products: Product[] }>('/admin/products')).products); }
    catch (e) { setNotice({ ok: false, text: (e as Error).message }); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!image) return setPreview('');
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  const reset = () => { setEditing(null); setForm(empty); setImage(null); setRemoveImage(false); setFileKey(k => k + 1); };
  const edit = (p: Product) => {
    reset(); setNotice(null); setEditing(p);
    setForm({ name: p.name, description: p.description, price: String(p.price), category: p.category, stock: String(p.stock) });
    document.getElementById('product-form')?.scrollIntoView({ behavior: 'smooth' });
  };
  const changed = async () => { await load(); onChanged(); };
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setNotice(null);
    try {
      const body = new FormData();
      Object.entries(form).forEach(([k, v]) => body.append(k, v));
      if (removeImage) body.append('removeImage', 'true');
      if (image) body.append('image', image);
      await request(editing ? `/admin/products/${editing.id}` : '/admin/products', { method: editing ? 'PUT' : 'POST', body });
      setNotice({ ok: true, text: editing ? 'Product updated.' : 'Product added.' });
      reset(); await changed();
    } catch (err) { setNotice({ ok: false, text: (err as Error).message }); }
    finally { setBusy(false); }
  };
  const remove = async (p: Product) => {
    if (!window.confirm(`Delete ${p.name}?`)) return;
    try { await send('DELETE', `/admin/products/${p.id}`); if (editing?.id === p.id) reset(); await changed(); }
    catch (err) { setNotice({ ok: false, text: (err as Error).message }); }
  };
  const addStarters = async () => {
    setBusy(true); setNotice(null);
    try {
      for (const phone of STARTER_PHONES.filter(s => !products?.some(p => p.name === s.name))) {
        const photo = await fetch(`${import.meta.env.BASE_URL}phones/${phone.file}`);
        if (!photo.ok) throw new Error(`Could not load the photo for ${phone.name}`);
        const body = new FormData();
        Object.entries({ name: phone.name, description: phone.description, category: 'Phones', price: '0', stock: '0' }).forEach(([k, v]) => body.append(k, v));
        body.append('image', new File([await photo.blob()], phone.file, { type: 'image/jpeg' }));
        await request('/admin/products', { method: 'POST', body });
      }
      setNotice({ ok: true, text: 'Phones added. Set each price and stock to start selling.' });
    } catch (err) { setNotice({ ok: false, text: (err as Error).message }); }
    finally { await changed(); setBusy(false); }
  };
  const current = preview || (!removeImage && editing?.imageUrl ? `${API}${editing.imageUrl}` : '');
  const missing = products && STARTER_PHONES.some(s => !products.some(p => p.name === s.name));

  return <>
    <form id="product-form" onSubmit={save}>
      <h3>{editing ? `Edit ${editing.name}` : 'Add product'}</h3>
      <label className="field">Product name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>
      <label className="field">Description<textarea rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
      <div className="field-row">
        <label className="field">Price (NGN)<input type="number" min="0" step="any" required value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /></label>
        <label className="field">Stock<input type="number" min="0" step="1" required value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} /></label>
        <label className="field">Category<input required value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></label>
      </div>
      {current && <img className="admin-preview" src={current} alt="Product preview" />}
      <label className="field">{current ? 'Replace image' : 'Product image'} (JPG, PNG, WebP or GIF, up to 8 MB)<input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={e => { setImage(e.target.files?.[0] || null); setRemoveImage(false); }} /></label>
      {current && <button type="button" className="plain danger" onClick={() => { setImage(null); setRemoveImage(true); setFileKey(k => k + 1); }}>Delete image</button>}
      <Note notice={notice} />
      <button className="black full" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add product'}</button>
      {editing && <button type="button" className="outline full" onClick={reset}>Cancel editing</button>}
    </form>
    <h3>Products</h3>
    {missing && <button className="outline full" disabled={busy} onClick={() => void addStarters()}>Add popular phones with photos</button>}
    {!products && <p className="chat-note">Loading…</p>}
    {products?.map(p => <div className="admin-product" key={p.id}>
      {p.imageUrl ? <img src={`${API}${p.imageUrl}`} alt="" /> : <span className="no-image" />}
      <span>{p.name}<small>{priceLabel(p)} · {p.stock} in stock</small></span>
      <button className="plain" onClick={() => edit(p)}>Edit</button>
      <button className="plain danger" onClick={() => void remove(p)}>Delete</button>
    </div>)}
  </>;
}

function StoreSettings({ onStoreName }: { onStoreName: (n: string) => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  useEffect(() => { request<{ settings: Settings }>('/admin/settings').then(d => setSettings(d.settings)).catch(e => setNotice({ ok: false, text: e.message })); }, []);
  const save = async (e: FormEvent, field: keyof Settings, saved: string) => {
    e.preventDefault(); setNotice(null);
    try {
      const d = await send<{ settings: Settings }>('PUT', '/admin/settings', { [field]: settings![field] });
      // Keep unsaved edits in the other fields.
      setSettings(s => ({ ...s!, [field]: d.settings[field] }));
      if (field === 'storeName') onStoreName(d.settings.storeName);
      setNotice({ ok: true, text: saved });
    } catch (err) { setNotice({ ok: false, text: (err as Error).message }); }
  };
  if (!settings) return <><p className="chat-note">Loading…</p><Note notice={notice} /></>;
  const set = (field: keyof Settings) => (value: string) => setSettings({ ...settings, [field]: value });
  return <>
    <Note notice={notice} />
    <form onSubmit={e => void save(e, 'storeName', 'Website name saved.')}>
      <h3>Website name</h3>
      <label className="field">Shown across the website and in emails<input required minLength={2} maxLength={60} value={settings.storeName} onChange={e => set('storeName')(e.target.value)} /></label>
      <button className="black full">Save website name</button>
    </form>
    <form onSubmit={e => void save(e, 'whatsappNumber', 'WhatsApp number saved.')}>
      <h3>WhatsApp ordering</h3>
      <label className="field">WhatsApp Business Number (with country code)<input type="tel" required placeholder="2348012345678" value={settings.whatsappNumber} onChange={e => set('whatsappNumber')(e.target.value)} /></label>
      <button className="black full">Save WhatsApp number</button>
    </form>
    <form onSubmit={e => void save(e, 'supportEmail', 'Support email saved.')}>
      <h3>Support notifications</h3>
      <label className="field">Email that receives new customer messages<input type="email" placeholder="Leave empty to use the admin login email" value={settings.supportEmail} onChange={e => set('supportEmail')(e.target.value)} /></label>
      <button className="black full">Save support email</button>
    </form>
  </>;
}

function Account({ onUser }: { onUser: (u: User) => void }) {
  const [current, setCurrent] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault(); setNotice(null);
    try {
      const d = await send<{ token: string; user: User; message: string }>('PUT', '/admin/account', { currentPassword: current, ...(email ? { email } : {}), ...(password ? { newPassword: password } : {}) });
      localStorage.setItem('tieg_token', d.token);
      onUser(d.user);
      setCurrent(''); setEmail(''); setPassword('');
      setNotice({ ok: true, text: d.message });
    } catch (err) { setNotice({ ok: false, text: (err as Error).message }); }
  };
  return <form onSubmit={save}>
    <h3>Admin login settings</h3>
    <p className="muted">Change the administrator sign-in email or password. This does not change the SendLiberty email sender.</p>
    <label className="field">Current admin password<input type="password" required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} /></label>
    <label className="field">New login email (optional)<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
    <label className="field">New password (optional, at least 8 characters)<input type="password" minLength={8} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
    <Note notice={notice} />
    <button className="black full" disabled={!current || (!email && !password)}>Update admin login details</button>
  </form>;
}

function LiveChat({ tick, connection, openId }: { tick: number; connection: Connection; openId: number | null }) {
  const { list, error, load } = useConversations(true, tick, true);
  const [selected, setSelected] = useState<number | null>(openId);
  const [show, setShow] = useState<'open' | 'resolved' | 'all'>(openId ? 'all' : 'open');
  const chosen = list?.find(c => c.id === selected);
  const shown = list?.filter(c => show === 'all' || c.status === show);
  return <>
    <div className="chat-head"><h3>Customer Support / Live Chat</h3><ConnectionBadge connection={connection} /></div>
    <div className="filters">{(['open', 'resolved', 'all'] as const).map(f => <button key={f} className={show === f ? 'filter active' : 'filter'} onClick={() => setShow(f)}>{f[0].toUpperCase() + f.slice(1)}</button>)}</div>
    <div className={`chat ${selected ? 'has-selection' : ''}`}>
      <aside className="chat-list">
        {error && <p className="form-message error">{error} <button onClick={() => void load()}>Try again</button></p>}
        {!list && !error && <p className="chat-note">Loading…</p>}
        {shown && !shown.length && <p className="chat-note">No {show === 'all' ? '' : show} conversations.</p>}
        {shown?.map(c => <button key={c.id} className={selected === c.id ? 'chat-item active' : 'chat-item'} onClick={() => setSelected(c.id)}>
          <span><b>{c.customerName || c.customerEmail}</b><time>{when(c.updatedAt)}</time></span>
          <span className="email">{c.customerEmail}</span>
          <span className="preview">{c.lastSender === 'admin' ? 'You: ' : ''}{c.lastMessage}</span>
          <span><i className={`pill ${c.status}`}>{c.status === 'open' ? 'Open' : 'Resolved'}</i>{c.unread > 0 && <em className="unread">{c.unread} new</em>}</span>
        </button>)}
      </aside>
      {selected ? <div className="chat-main">
        <div className="chat-who"><button className="plain back" onClick={() => setSelected(null)}>← All chats</button><b>{chosen?.customerName}</b><span>{chosen?.customerEmail}</span></div>
        <Thread key={selected} side="admin" conversationId={selected} tick={tick} onStatus={() => void load()} />
      </div> : <p className="chat-note chat-empty">Select a conversation to reply.</p>}
    </div>
  </>;
}

export default function Admin({ tab, setTab, tick, connection, openId, onClose, onUser, onStoreName, onProducts }: {
  tab: AdminTab; setTab: (t: AdminTab) => void; tick: number; connection: Connection; openId: number | null;
  onClose: () => void; onUser: (u: User) => void; onStoreName: (n: string) => void; onProducts: () => void;
}) {
  const { list } = useConversations(true, tick, true);
  const unread = list?.reduce((n, c) => n + c.unread, 0) || 0;
  const tabs: [AdminTab, string][] = [['products', 'Products'], ['chat', 'Live Chat'], ['settings', 'Settings'], ['account', 'Admin login']];
  return <div className="scrim" onClick={onClose}>
    <div className="modal admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-title" onClick={e => e.stopPropagation()}>
      <button className="close" aria-label="Close" onClick={onClose}>×</button>
      <p className="eyebrow">STORE MANAGEMENT</p>
      <h2 id="admin-title">Admin dashboard</h2>
      <div className="tabs">{tabs.map(([key, label]) => <button key={key} className={tab === key ? 'filter active' : 'filter'} onClick={() => setTab(key)}>{label}{key === 'chat' && unread > 0 && <em className="unread">{unread}</em>}</button>)}</div>
      {tab === 'products' && <Products onChanged={onProducts} />}
      {tab === 'chat' && <LiveChat tick={tick} connection={connection} openId={openId} />}
      {tab === 'settings' && <StoreSettings onStoreName={onStoreName} />}
      {tab === 'account' && <Account onUser={onUser} />}
    </div>
  </div>;
}
