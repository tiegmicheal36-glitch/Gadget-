import { useCallback, useEffect, useMemo, useState } from 'react';
import { API, canBuy, money, priceLabel, request, send, type CartItem, type Product, type User } from './api';
import Admin, { type AdminTab } from './Admin';
import Auth, { type AuthMode } from './Auth';
import Support from './Support';
import { useRealtime } from './realtime';

const DEFAULT_NAME = 'TIEG Gadget Store';

// Links from emails: ?reset=, ?support=, ?admin_support=
const params = new URLSearchParams(window.location.search);
const link = {
  reset: params.get('reset') || (window.location.pathname.endsWith('/reset-password') ? params.get('token') : null) || '',
  support: Number(params.get('support')) || null,
  adminSupport: Number(params.get('admin_support')) || null,
};
if (link.reset || link.support || link.adminSupport) window.history.replaceState(null, '', window.location.pathname.replace(/reset-password$/, ''));

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [authMode, setAuthMode] = useState<AuthMode|null>(link.reset ? 'reset' : null);
  const [adminTab, setAdminTab] = useState<AdminTab|null>(null);
  const [detail, setDetail] = useState<Product|null>(null);
  const [storeName, setStoreName] = useState(() => localStorage.getItem('tieg_store_name') || DEFAULT_NAME);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState<User|null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [pending, setPending] = useState<{items:CartItem[];fromCart:boolean;unavailable?:string}|null>(null);
  const [adminCurrentPassword, setAdminCurrentPassword] = useState('');
  const [adminNewEmail, setAdminNewEmail] = useState('');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [newProduct, setNewProduct] = useState({name:'',description:'',price:'',category:'Phones',stock:'1'});
  const [image, setImage] = useState<File|null>(null);

  const { tick, connection } = useRealtime(user?.id);
  const signIn = useCallback(() => setAuthMode('login'), []);

  const loadProducts = async () => { try { const d = await request<{products:Product[]}>('/products'); setProducts(d.products); setLoadError(''); } catch(e) { setLoadError((e as Error).message); } finally { setLoading(false); } };
  const signedIn = (u:User) => {
    setUser(u); setAuthMode(null);
    if(u.role==='admin'&&link.adminSupport) setAdminTab('chat');
  };
  useEffect(() => {
    void loadProducts();
    request<{storeName:string}>('/store/settings').then(d=>setStoreName(d.storeName)).catch(()=>{});
    const saved = localStorage.getItem('tieg_cart'); if(saved) setCart(JSON.parse(saved) as CartItem[]);
    const wantsSignIn = () => { if((link.support||link.adminSupport)&&!link.reset) signIn(); };
    if(!localStorage.getItem('tieg_token')) return wantsSignIn();
    void request<{user:User}>('/auth/me').then(d=>signedIn(d.user)).catch(()=>{localStorage.removeItem('tieg_token');wantsSignIn();});
  }, []);
  useEffect(() => { document.title = storeName; localStorage.setItem('tieg_store_name', storeName); }, [storeName]);
  useEffect(() => {
    if(!link.support || user?.role!=='customer') return;
    const timer = window.setTimeout(()=>document.getElementById('support')?.scrollIntoView(), 400);
    return () => window.clearTimeout(timer);
  }, [user?.id]);
  useEffect(() => { localStorage.setItem('tieg_cart', JSON.stringify(cart)); }, [cart]);
  const categories = useMemo(()=>['All',...Array.from(new Set(products.map(p=>p.category)))], [products]);
  const visible = products.filter(p=>(category==='All'||p.category===category)&&`${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase()));
  const total = cart.reduce((s,i)=>s+i.product.price*i.quantity,0);
  const add = (p:Product) => setCart(old=>{const found=old.find(i=>i.product.id===p.id);return found?old.map(i=>i.product.id===p.id?{...i,quantity:i.quantity+1}:i):[...old,{product:p,quantity:1}];});
  const updateQty=(id:string,delta:number)=>setCart(old=>old.map(i=>i.product.id===id?{...i,quantity:i.quantity+delta}:i).filter(i=>i.quantity>0));
  const askToBuy = async (items:CartItem[], fromCart:boolean) => {
    if(!items.length||busy)return;
    if(!user){setDetail(null);signIn();setMessage('Please sign in before placing an order.');return;}
    setBusy(true);setMessage('');setDetail(null);
    try { const d=await request<{whatsappAvailable:boolean;message:string}>('/store/checkout'); setPending({items,fromCart,unavailable:d.whatsappAvailable?undefined:d.message}); }
    catch(e){setMessage((e as Error).message);}
    finally{setBusy(false);}
  };
  const confirmOrder = async () => {
    if(!pending||busy)return;
    // Open the tab during the click; browsers block one opened after the request returns.
    const tab=window.open('','_blank');
    if(tab)tab.opener=null;
    setBusy(true);
    try {
      const d=await request<{order:{id:string;total:number;whatsappUrl:string}}>('/orders',{method:'POST',body:JSON.stringify({items:pending.items.map(i=>({productId:i.product.id,quantity:i.quantity}))})});
      if(pending.fromCart){setCart([]);setCartOpen(false);}
      setPending(null);
      setMessage(`Order ${d.order.id} created. Complete payment in WhatsApp; the admin will confirm it.`);
      if(tab)tab.location.href=d.order.whatsappUrl;else window.location.assign(d.order.whatsappUrl);
      void loadProducts();
    } catch(e){tab?.close();setPending(null);setMessage((e as Error).message);}
    finally{setBusy(false);}
  };
  const signOut = () => { localStorage.removeItem('tieg_token'); setUser(null); setAdminTab(null); };
  const shortName = storeName.trim().split(/\s+/)[0].toUpperCase();
  return <div className="app">
    <header><a className="brand" href="#"><span className="brandmark">{storeName.trim()[0]?.toUpperCase()}</span><span><b>{storeName.toUpperCase()}</b><small>GOOD TECH. NO GUESSWORK.</small></span></a><nav><a href="#products">Shop</a><a href="#about">About</a><a href="#support">Support</a>{user?.role==='admin'&&<button className="plain" onClick={()=>setAdminTab('products')}>Admin</button>}</nav><div className="actions">{user?<><span className="user-email">{user.email}</span><button className="outline" onClick={signOut}>Sign out</button></>:<button className="outline" onClick={signIn}>Sign in</button>}<button className="black" onClick={()=>setCartOpen(true)}>Cart ({cart.reduce((s,i)=>s+i.quantity,0)})</button></div></header>
    <main><section className="hero"><div><p className="eyebrow">SMARTER SHOPPING STARTS HERE</p><h1>Good tech.<br/>No guesswork.</h1><p>Shop carefully selected gadgets and everyday technology essentials at {storeName}.</p><a className="black linkbtn" href="#products">Explore products</a></div><div className="hero-art"><div className="orb">{shortName.slice(0,8)}<br/><span>TECH</span></div><div className="art-label">QUALITY • VALUE • SERVICE</div></div></section>
    <section id="products" className="shop"><div className="section-head"><div><p className="eyebrow">THE COLLECTION</p><h2>Shop gadgets</h2></div><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products..." /></div><div className="filters">{categories.map(c=><button key={c} className={category===c?'filter active':'filter'} onClick={()=>setCategory(c)}>{c}</button>)}</div><div className="products">{visible.map(p=><article className="product" key={p.id}><button className="product-image" aria-label={`View ${p.name}`} onClick={()=>setDetail(p)}>{p.imageUrl?<img loading="lazy" src={`${API}${p.imageUrl}`} alt={p.name}/>:<span className="placeholder">{shortName}</span>}</button><div className="product-info"><span className="category">{p.category}</span><h3><button onClick={()=>setDetail(p)}>{p.name}</button></h3><p>{p.description.length>110?`${p.description.slice(0,110)}…`:p.description}</p><div className="product-bottom"><b>{priceLabel(p)}</b><div className="product-buttons"><button className="outline" disabled={!canBuy(p)} onClick={()=>add(p)}>Add to cart</button><button className="black" disabled={busy||!canBuy(p)} onClick={()=>void askToBuy([{product:p,quantity:1}],false)}>{p.price>0&&p.stock<1?'Sold out':'Buy'}</button></div></div></div></article>)}</div>{loading?<p className="empty">Loading products…</p>:loadError?<p className="empty">{loadError} <button className="outline" onClick={()=>void loadProducts()}>Try again</button></p>:!visible.length&&<p className="empty">No products found. Please check back soon.</p>}</section>
    <section id="about" className="about"><p className="eyebrow">WHY {shortName}</p><h2>Good products.<br/>Clear service.</h2><p>Find the technology you need with straightforward product information and personal support.</p></section>
    <Support key={user?.id??0} user={user} storeName={storeName} tick={tick} connection={connection} openId={link.support} onSignIn={signIn} onAdmin={()=>setAdminTab('chat')} /></main>
    <footer><b>{storeName.toUpperCase()}</b><a href={`${import.meta.env.BASE_URL}phones/CREDITS.txt`} target="_blank" rel="noreferrer">Photo credits</a><span>© {new Date().getFullYear()} {storeName}. All rights reserved.</span></footer>
    {message&&<div className="toast" onClick={()=>setMessage('')}>{message} <b>×</b></div>}
    {cartOpen&&<div className="scrim" onClick={()=>setCartOpen(false)}><aside className="drawer" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setCartOpen(false)}>×</button><h2>Your cart</h2>{cart.map(i=><div className="cartline" key={i.product.id}><div><b>{i.product.name}</b><small>{money(i.product.price)} each</small></div><div className="qty"><button onClick={()=>updateQty(i.product.id,-1)}>−</button>{i.quantity}<button onClick={()=>updateQty(i.product.id,1)}>+</button></div></div>)}{!cart.length&&<p>Your cart is empty.</p>}<div className="total"><span>Total</span><b>{money(total)}</b></div><button className="black full" disabled={!cart.length||busy} onClick={()=>void askToBuy(cart,true)}>{busy?'Please wait...':'Buy on WhatsApp'}</button><small className="note">You will review the order and payment details in WhatsApp. Payment is confirmed manually by {storeName}.</small></aside></div>}
    {pending&&<div className="scrim confirm-scrim" onClick={()=>!busy&&setPending(null)}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={e=>e.stopPropagation()}>{pending.unavailable?<><h2 id="confirm-title">Ordering unavailable</h2><p className="muted">{pending.unavailable}</p><button className="black full" onClick={()=>setPending(null)}>Close</button></>:<><h2 id="confirm-title">Confirm your order</h2>{pending.items.map(i=><div className="cartline" key={i.product.id}><span>{i.product.name} × {i.quantity}</span><b>{money(i.product.price*i.quantity)}</b></div>)}<div className="total"><span>Total</span><b>{money(pending.items.reduce((s,i)=>s+i.product.price*i.quantity,0))}</b></div><p className="muted">WhatsApp will open with your order message ready to send.</p><div className="confirm-buttons"><button className="outline full" disabled={busy} onClick={()=>setPending(null)}>Cancel</button><button className="black full" disabled={busy} onClick={()=>void confirmOrder()}>{busy?'Please wait...':'Confirm'}</button></div></>}</div></div>}
    {detail&&<div className="scrim" onClick={()=>setDetail(null)}><div className="modal detail" role="dialog" aria-modal="true" aria-labelledby="detail-title" onClick={e=>e.stopPropagation()}><button className="close" aria-label="Close" onClick={()=>setDetail(null)}>×</button><div className="detail-image">{detail.imageUrl?<img src={`${API}${detail.imageUrl}`} alt={detail.name}/>:<span className="placeholder">{shortName}</span>}</div><div><span className="category">{detail.category}</span><h2 id="detail-title">{detail.name}</h2><p className="detail-price">{priceLabel(detail)}</p><p className="detail-text">{detail.description}</p><p className="muted">{detail.stock>0?`${detail.stock} in stock`:'Currently out of stock'}</p><div className="confirm-buttons"><button className="outline full" disabled={!canBuy(detail)} onClick={()=>{add(detail);setDetail(null);setMessage(`${detail.name} added to your cart.`);}}>Add to cart</button><button className="black full" disabled={busy||!canBuy(detail)} onClick={()=>void askToBuy([{product:detail,quantity:1}],false)}>Buy</button></div></div></div></div>}
    {authMode&&<Auth mode={authMode} setMode={setAuthMode} storeName={storeName} resetToken={link.reset} onSignedIn={signedIn} onClose={()=>setAuthMode(null)} />}
    {adminTab&&user?.role==='admin'&&<Admin tab={adminTab} setTab={setAdminTab} tick={tick} connection={connection} openId={link.adminSupport} onClose={()=>setAdminTab(null)} onUser={setUser} onStoreName={setStoreName} onProducts={()=>void loadProducts()} />}
  </div>;
}
