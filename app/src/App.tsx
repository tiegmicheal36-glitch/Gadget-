import { useEffect, useMemo, useState } from 'react';

type Product = { id: string; name: string; description: string; price: number; imageUrl?: string; category: string; stock: number };
type CartItem = { product: Product; quantity: number };
const API = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const money = (n: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('tieg_token');
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${API}/api${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data as T;
}
export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [modal, setModal] = useState<'login'|'signup'|'forgot'|'admin'|null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState<{email:string; role:string}|null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [adminPhone, setAdminPhone] = useState('');
  const [savedPhone, setSavedPhone] = useState('');
  const [adminNotice, setAdminNotice] = useState('');
  const [pending, setPending] = useState<{items:CartItem[];fromCart:boolean;unavailable?:string}|null>(null);
  const [adminCurrentPassword, setAdminCurrentPassword] = useState('');
  const [adminNewEmail, setAdminNewEmail] = useState('');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [newProduct, setNewProduct] = useState({name:'',description:'',price:'',category:'Phones',stock:'1'});
  const [image, setImage] = useState<File|null>(null);

  const loadProducts = async () => { try { const d = await request<{products:Product[]}>('/products'); setProducts(d.products); } catch(e) { setMessage((e as Error).message); } };
  useEffect(() => { void loadProducts(); const saved = localStorage.getItem('tieg_cart'); if(saved) setCart(JSON.parse(saved) as CartItem[]); const token = localStorage.getItem('tieg_token'); if(token) void request<{user:{email:string;role:string}}>('/auth/me').then(d=>setUser(d.user)).catch(()=>localStorage.removeItem('tieg_token')); }, []);
  useEffect(() => { localStorage.setItem('tieg_cart', JSON.stringify(cart)); }, [cart]);
  const categories = useMemo(()=>['All',...Array.from(new Set(products.map(p=>p.category)))], [products]);
  const visible = products.filter(p=>(category==='All'||p.category===category)&&`${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase()));
  const total = cart.reduce((s,i)=>s+i.product.price*i.quantity,0);
  const add = (p:Product) => setCart(old=>{const found=old.find(i=>i.product.id===p.id);return found?old.map(i=>i.product.id===p.id?{...i,quantity:i.quantity+1}:i):[...old,{product:p,quantity:1}];});
  const updateQty=(id:string,delta:number)=>setCart(old=>old.map(i=>i.product.id===id?{...i,quantity:i.quantity+delta}:i).filter(i=>i.quantity>0));
  const auth = async (kind:'login'|'signup'|'forgot') => { setBusy(true);setMessage('');try { if(kind==='forgot'){const d=await request<{message:string}>('/auth/forgot-password',{method:'POST',body:JSON.stringify({email})});setMessage(d.message);} else {const d=await request<{token:string;user:{email:string;role:string}}>(`/auth/${kind}`,{method:'POST',body:JSON.stringify({email,password,name})});localStorage.setItem('tieg_token',d.token);setUser(d.user);setModal(null);setMessage('Welcome back.');} }catch(e){setMessage((e as Error).message);}finally{setBusy(false);} };
  const askToBuy = async (items:CartItem[], fromCart:boolean) => {
    if(!items.length||busy)return;
    if(!user){setModal('login');setMessage('Please sign in before placing an order.');return;}
    setBusy(true);setMessage('');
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
  const loadAdmin=async()=>{try{const [p,s]=await Promise.all([request<{products:Product[]}>('/admin/products'),request<{settings:{whatsappNumber:string}}>('/admin/settings')]);setAdminProducts(p.products);setAdminPhone(s.settings.whatsappNumber||'');setSavedPhone(s.settings.whatsappNumber||'');setAdminNotice('');}catch(e){setMessage((e as Error).message);}};
  const saveSettings=async()=>{try{const d=await request<{settings:{whatsappNumber:string}}>('/admin/settings',{method:'PUT',body:JSON.stringify({whatsappNumber:adminPhone})});setAdminPhone(d.settings.whatsappNumber);setSavedPhone(d.settings.whatsappNumber);setAdminNotice('');setMessage('WhatsApp number saved.');}catch(e){setAdminNotice((e as Error).message);}};
  const saveAdminAccount=async()=>{try{const d=await request<{token:string;user:{email:string;role:string};message:string}>('/admin/account',{method:'PUT',body:JSON.stringify({currentPassword:adminCurrentPassword,...(adminNewEmail?{email:adminNewEmail}:{}),...(adminNewPassword?{newPassword:adminNewPassword}:{})})});localStorage.setItem('tieg_token',d.token);setUser(d.user);setAdminCurrentPassword('');setAdminNewEmail('');setAdminNewPassword('');setMessage(d.message);}catch(e){setMessage((e as Error).message);}};
  const createProduct=async()=>{try{const body=new FormData();Object.entries(newProduct).forEach(([k,v])=>body.append(k,v));if(image)body.append('image',image);await request('/admin/products',{method:'POST',body});setNewProduct({name:'',description:'',price:'',category:'Phones',stock:'1'});setImage(null);await loadProducts();await loadAdmin();setMessage('Product added.');}catch(e){setMessage((e as Error).message);}};
  const removeProduct=async(id:string)=>{try{await request(`/admin/products/${id}`,{method:'DELETE'});await loadProducts();await loadAdmin();}catch(e){setMessage((e as Error).message);}};
  return <div className="app">
    <header><a className="brand" href="#"><span className="brandmark">G</span><span><b>TIEG GADGET STORE</b><small>GOOD TECH. NO GUESSWORK.</small></span></a><nav><a href="#products">Shop</a><a href="#about">About</a>{user?.role==='admin'&&<button className="plain" onClick={()=>{setModal('admin');void loadAdmin();}}>Admin</button>}</nav><div className="actions">{user?<><span className="user-email">{user.email}</span><button className="outline" onClick={()=>{localStorage.removeItem('tieg_token');setUser(null);}}>Sign out</button></>:<button className="outline" onClick={()=>setModal('login')}>Sign in</button>}<button className="black" onClick={()=>setCartOpen(true)}>Cart ({cart.reduce((s,i)=>s+i.quantity,0)})</button></div></header>
    <main><section className="hero"><div><p className="eyebrow">SMARTER SHOPPING STARTS HERE</p><h1>Good tech.<br/>No guesswork.</h1><p>Shop carefully selected gadgets and everyday technology essentials.</p><a className="black linkbtn" href="#products">Explore products</a></div><div className="hero-art"><div className="orb">TIEG<br/><span>TECH</span></div><div className="art-label">QUALITY • VALUE • SERVICE</div></div></section>
    <section id="products" className="shop"><div className="section-head"><div><p className="eyebrow">THE COLLECTION</p><h2>Shop gadgets</h2></div><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products..." /></div><div className="filters">{categories.map(c=><button key={c} className={category===c?'filter active':'filter'} onClick={()=>setCategory(c)}>{c}</button>)}</div><div className="products">{visible.map(p=><article className="product" key={p.id}><div className="product-image">{p.imageUrl?<img src={`${API}${p.imageUrl}`} alt={p.name}/>:<div className="placeholder">TIEG</div>}</div><div className="product-info"><span className="category">{p.category}</span><h3>{p.name}</h3><p>{p.description}</p><div className="product-bottom"><b>{money(p.price)}</b><div className="product-buttons"><button className="outline" onClick={()=>add(p)}>Add to cart</button><button className="black" disabled={busy||p.stock<1} onClick={()=>void askToBuy([{product:p,quantity:1}],false)}>{p.stock<1?'Sold out':'Buy'}</button></div></div></div></article>)}</div>{!visible.length&&<p className="empty">No products found. Please check back soon.</p>}</section>
    <section id="about" className="about"><p className="eyebrow">WHY TIEG</p><h2>Good products.<br/>Clear service.</h2><p>Find the technology you need with straightforward product information and personal support.</p></section></main>
    <footer><b>TIEG GADGET STORE</b><span>© {new Date().getFullYear()} TIEG. All rights reserved.</span></footer>
    {message&&<div className="toast" onClick={()=>setMessage('')}>{message} <b>×</b></div>}
    {cartOpen&&<div className="scrim" onClick={()=>setCartOpen(false)}><aside className="drawer" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setCartOpen(false)}>×</button><h2>Your cart</h2>{cart.map(i=><div className="cartline" key={i.product.id}><div><b>{i.product.name}</b><small>{money(i.product.price)} each</small></div><div className="qty"><button onClick={()=>updateQty(i.product.id,-1)}>−</button>{i.quantity}<button onClick={()=>updateQty(i.product.id,1)}>+</button></div></div>)}{!cart.length&&<p>Your cart is empty.</p>}<div className="total"><span>Total</span><b>{money(total)}</b></div><button className="black full" disabled={!cart.length||busy} onClick={()=>void askToBuy(cart,true)}>{busy?'Please wait...':'Buy on WhatsApp'}</button><small className="note">You will review the order and payment details in WhatsApp. Payment is confirmed manually by TIEG.</small></aside></div>}
    {pending&&<div className="scrim confirm-scrim" onClick={()=>!busy&&setPending(null)}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={e=>e.stopPropagation()}>{pending.unavailable?<><h2 id="confirm-title">Ordering unavailable</h2><p className="muted">{pending.unavailable}</p><button className="black full" onClick={()=>setPending(null)}>Close</button></>:<><h2 id="confirm-title">Confirm your order</h2>{pending.items.map(i=><div className="cartline" key={i.product.id}><span>{i.product.name} × {i.quantity}</span><b>{money(i.product.price*i.quantity)}</b></div>)}<div className="total"><span>Total</span><b>{money(pending.items.reduce((s,i)=>s+i.product.price*i.quantity,0))}</b></div><p className="muted">WhatsApp will open with your order message ready to send.</p><div className="confirm-buttons"><button className="outline full" disabled={busy} onClick={()=>setPending(null)}>Cancel</button><button className="black full" disabled={busy} onClick={()=>void confirmOrder()}>{busy?'Please wait...':'Confirm'}</button></div></>}</div></div>}
    {modal&&modal!=='admin'&&<div className="scrim" onClick={()=>setModal(null)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setModal(null)}>×</button><p className="eyebrow">TIEG CUSTOMER ACCOUNT</p><h2>{modal==='login'?'Welcome back':modal==='signup'?'Create your account':'Reset password'}</h2><p className="muted">{modal==='forgot'?'Enter your email and we will send reset instructions.':'Sign in or create an account to manage your orders.'}</p>{modal==='signup'&&<input placeholder="Your name" value={name} onChange={e=>setName(e.target.value)}/>}<input type="email" placeholder="Email address" value={email} onChange={e=>setEmail(e.target.value)}/>{modal!=='forgot'&&<input type="password" placeholder="Password (at least 8 characters)" value={password} onChange={e=>setPassword(e.target.value)}/>}<button className="black full" disabled={busy||!email||(modal!=='forgot'&&!password)} onClick={()=>void auth(modal)}>{busy?'Please wait...':modal==='login'?'Sign in':modal==='signup'?'Create account':'Send reset instructions'}</button><div className="modal-links">{modal==='login'?<><button onClick={()=>setModal('signup')}>Create account</button><button onClick={()=>setModal('forgot')}>Forgot password?</button></>:<button onClick={()=>setModal('login')}>Back to sign in</button>}</div></div></div>}
    {modal==='admin'&&<div className="scrim" onClick={()=>setModal(null)}><div className="modal admin-modal" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setModal(null)}>×</button><p className="eyebrow">STORE MANAGEMENT</p><h2>Admin dashboard</h2><h3>Store settings</h3><label>WhatsApp Business Number (with country code)<input type="tel" value={adminPhone} onChange={e=>setAdminPhone(e.target.value)} placeholder="2348012345678"/></label><button className="black full" disabled={!adminPhone.trim()} onClick={()=>void saveSettings()}>Save WhatsApp number</button><p className="muted" role="status">{adminNotice||(savedPhone?`Customers are sent to +${savedPhone}.`:'No number saved yet. Customers cannot order until you add one.')}</p><hr/><h3>Admin login settings</h3><p className="muted">Change the administrator sign-in email or password. This does not change the Sendliberty email sender.</p><input type="password" autoComplete="current-password" placeholder="Current admin password (required)" value={adminCurrentPassword} onChange={e=>setAdminCurrentPassword(e.target.value)}/><input type="email" autoComplete="email" placeholder="New admin login email (optional)" value={adminNewEmail} onChange={e=>setAdminNewEmail(e.target.value)}/><input type="password" autoComplete="new-password" placeholder="New admin password (optional, min 8 characters)" value={adminNewPassword} onChange={e=>setAdminNewPassword(e.target.value)}/><button className="black full" disabled={!adminCurrentPassword||(!adminNewEmail&&!adminNewPassword)} onClick={()=>void saveAdminAccount()}>Update admin login details</button><hr/><h3>Add product</h3>{(['name','description','price','category','stock'] as const).map(k=><input key={k} placeholder={k[0].toUpperCase()+k.slice(1)} value={newProduct[k]} onChange={e=>setNewProduct({...newProduct,[k]:e.target.value})}/>)}<input type="file" accept="image/*" onChange={e=>setImage(e.target.files?.[0]||null)}/><button className="black full" onClick={()=>void createProduct()}>Add product</button><h3>Products</h3>{adminProducts.map(p=><div className="admin-product" key={p.id}><span>{p.name} — {money(p.price)}</span><button className="plain danger" onClick={()=>void removeProduct(p.id)}>Delete</button></div>)}</div></div>}
  </div>;
}