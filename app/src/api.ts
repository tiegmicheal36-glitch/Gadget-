export type Product = { id: string; name: string; description: string; price: number; imageUrl?: string; category: string; stock: number };
export type CartItem = { product: Product; quantity: number };
export type User = { id: number; email: string; role: string };

export const API = (import.meta.env.VITE_API_URL || 'https://gadget-backend-1-production-7a45f8d5.up.railway.app').replace(/\/$/, '');
export const money = (n: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n);
export const priceLabel = (p: Product) => (p.price > 0 ? money(p.price) : 'Price coming soon');
export const canBuy = (p: Product) => p.price > 0 && p.stock > 0;

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('tieg_token');
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try { res = await fetch(`${API}/api${path}`, { ...options, headers }); }
  catch { throw new Error('Cannot reach the store right now. Check your connection and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data as T;
}
export const send = <T,>(method: string, path: string, body?: unknown) => request<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
