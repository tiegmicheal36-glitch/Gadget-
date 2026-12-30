import { useEffect, useState } from 'react';
import { API } from './api';

export type Connection = 'connecting' | 'online' | 'offline';

/** `tick` changes whenever chat data may have changed: a server event, a reconnect, or the offline poll. */
export function useRealtime(userId: number | undefined) {
  const [tick, setTick] = useState(0);
  const [connection, setConnection] = useState<Connection>('connecting');

  useEffect(() => {
    if (!userId) return;
    let socket: WebSocket, retry: number, stopped = false, delay = 1000;
    const bump = () => setTick(t => t + 1);
    const connect = () => {
      setConnection(c => (c === 'online' ? 'connecting' : c));
      socket = new WebSocket(`${(API || window.location.origin).replace(/^http/, 'ws')}/ws`);
      socket.onopen = () => socket.send(JSON.stringify({ type: 'auth', token: localStorage.getItem('tieg_token') }));
      socket.onmessage = e => {
        if (JSON.parse(e.data).type === 'ready') { delay = 1000; setConnection('online'); }
        bump();
      };
      socket.onclose = () => {
        if (stopped) return;
        setConnection('offline');
        retry = window.setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
    };
    connect();
    // Safety net while the socket is down.
    const poll = window.setInterval(() => { if (socket.readyState !== WebSocket.OPEN) bump(); }, 10000);
    return () => { stopped = true; window.clearTimeout(retry); window.clearInterval(poll); socket.close(); };
  }, [userId]);

  return { tick, connection };
}
