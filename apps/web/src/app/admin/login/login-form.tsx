"use client";
import { useState, type FormEvent } from 'react';
export default function LoginForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError('');
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
      if (!response.ok) { const data = await response.json(); setError(data.message ?? 'Η σύνδεση απέτυχε.'); return; }
      const data=await response.json();window.location.assign(data.user.role==='employee'?'/employee':'/admin');
    } catch { setError('Δεν ήταν δυνατή η σύνδεση. Δοκίμασε ξανά.'); }
    finally { setPending(false); }
  }
  return <form className="auth-form" onSubmit={submit}>
    <label htmlFor="username">Όνομα χρήστη</label><input id="username" name="username" autoComplete="username" required minLength={3} maxLength={64} autoCapitalize="none" spellCheck={false} />
    <label htmlFor="password">Κωδικός πρόσβασης</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256} />
    {error && <p role="alert" className="form-error">{error}</p>}
    <button className="button" type="submit" disabled={pending}>{pending ? 'Σύνδεση…' : 'Είσοδος στη διαχείριση'}</button>
  </form>;
}
