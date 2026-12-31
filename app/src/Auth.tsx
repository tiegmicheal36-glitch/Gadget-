import { FormEvent, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { send, type User } from './api';

export type AuthMode = 'login' | 'signup' | 'forgot' | 'reset';

function PasswordField({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [shown, setShown] = useState(false);
  return <label className="field">{label}
    <span className="password">
      <input type={shown ? 'text' : 'password'} required minLength={autoComplete === 'current-password' ? 1 : 8} autoComplete={autoComplete} value={value} onChange={e => onChange(e.target.value)} />
      <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? <EyeOff size={20} /> : <Eye size={20} />}</button>
    </span>
  </label>;
}

export default function Auth({ mode, storeName, resetToken, setMode, onSignedIn, onClose }: {
  mode: AuthMode; storeName: string; resetToken: string; setMode: (m: AuthMode) => void; onSignedIn: (u: User) => void; onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationPending, setVerificationPending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const go = (m: AuthMode) => { setResult(null); setPassword(''); setConfirm(''); setVerificationCode(''); setVerificationPending(false); setMode(m); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'reset' && password !== confirm) return setResult({ ok: false, text: 'The two passwords do not match.' });
    setBusy(true); setResult(null);
    try {
      if (mode === 'forgot') {
        const d = await send<{ message: string }>('POST', '/auth/forgot-password', { email });
        setResult({ ok: true, text: d.message });
      } else if (mode === 'reset') {
        const d = await send<{ message: string }>('POST', '/auth/reset-password', { token: resetToken, password });
        go('login');
        setResult({ ok: true, text: d.message });
      } else if (mode === 'signup' && verificationPending) {
        const d = await send<{ token: string; user: User }>('POST', '/auth/verify-signup', { email, code: verificationCode });
        localStorage.setItem('tieg_token', d.token);
        onSignedIn(d.user);
      } else if (mode === 'signup') {
        const d = await send<{ message: string }>('POST', '/auth/signup', { email, password, name });
        setPassword('');
        setVerificationCode('');
        setVerificationPending(true);
        setResult({ ok: true, text: d.message });
      } else {
        const d = await send<{ token: string; user: User }>('POST', '/auth/login', { email, password });
        localStorage.setItem('tieg_token', d.token);
        onSignedIn(d.user);
      }
    } catch (err) { setResult({ ok: false, text: (err as Error).message }); }
    finally { setBusy(false); }
  };

  const title = { login: 'Welcome back', signup: 'Create your account', forgot: 'Forgot your password?', reset: 'Choose a new password' }[mode];
  const intro = { login: `Sign in to your ${storeName} account.`, signup: `Join ${storeName} to order and chat with support.`, forgot: 'Enter your email and we will send you a reset link.', reset: 'Use at least 8 characters.' }[mode];
  const action = { login: 'Sign in', signup: 'Create account', forgot: 'Send reset link', reset: 'Save new password' }[mode];

  return <div className="scrim" onClick={onClose}>
    <div className="modal auth" role="dialog" aria-modal="true" aria-labelledby="auth-title" onClick={e => e.stopPropagation()}>
      <button className="close" aria-label="Close" onClick={onClose}>×</button>
      <p className="eyebrow">{storeName.toUpperCase()}</p>
      <h2 id="auth-title">{title}</h2>
      <p className="muted">{intro}</p>
      <form onSubmit={submit}>
        {mode === 'signup' && <label className="field">Your name<input required maxLength={100} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>}
        {mode !== 'reset' && <label className="field">Email address<input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>}
        {(mode === 'login' || mode === 'signup' || mode === 'reset') && <PasswordField key={mode} label={mode === 'reset' ? 'New password' : 'Password'} value={password} onChange={setPassword} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />}
        {mode === 'reset' && <PasswordField label="Repeat new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />}
        {result && <p className={`form-message ${result.ok ? 'success' : 'error'}`} role="alert">{result.text}</p>}
        <button className="black full" disabled={busy}>{busy ? 'Please wait…' : action}</button>
      </form>
      <div className="modal-links">
        {mode === 'login' ? <><button onClick={() => go('signup')}>Create account</button><button onClick={() => go('forgot')}>Forgot password?</button></>
          : <button onClick={() => go('login')}>Back to sign in</button>}
      </div>
    </div>
    {verificationPending && <div className="scrim verification-scrim" onClick={e => { e.stopPropagation(); setVerificationPending(false); setResult(null); }}>
      <div className="modal auth" role="dialog" aria-modal="true" aria-labelledby="verify-title" onClick={e => e.stopPropagation()}>
        <button className="close" aria-label="Back to sign up" onClick={() => { setVerificationPending(false); setResult(null); }}>×</button>
        <p className="eyebrow">{storeName.toUpperCase()}</p>
        <h2 id="verify-title">Verify your email</h2>
        <p className="muted">Enter the 6-digit code sent to <b>{email}</b>. The code expires in 10 minutes.</p>
        <form onSubmit={submit}>
          <label className="field">Verification code<input required inputMode="numeric" autoComplete="one-time-code" aria-label="6-digit verification code" pattern="[0-9]{6}" maxLength={6} value={verificationCode} onChange={e => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))} /></label>
          {result && <p className={`form-message ${result.ok ? 'success' : 'error'}`} role="alert">{result.text}</p>}
          <button className="black full" disabled={busy}>{busy ? 'Verifying…' : 'Verify and create account'}</button>
        </form>
        <div className="modal-links"><button onClick={() => { setVerificationPending(false); setResult(null); }}>Back to sign up</button></div>
      </div>
    </div>}
  </div>;
}
