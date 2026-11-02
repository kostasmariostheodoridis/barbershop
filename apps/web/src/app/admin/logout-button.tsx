"use client";
import { useState } from 'react';
export default function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function logout() {
    setPending(true); setError('');
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!response.ok) throw new Error('Logout failed');
      window.location.assign('/admin/login');
    } catch { setError('Η αποσύνδεση απέτυχε. Δοκίμασε ξανά.'); setPending(false); }
  }
  return <div><button className="button" onClick={logout} disabled={pending}>{pending ? 'Αποσύνδεση…' : 'Αποσύνδεση'}</button>{error && <p role="alert">{error}</p>}</div>;
}
