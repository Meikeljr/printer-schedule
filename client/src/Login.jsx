import React, { useState } from 'react';
import { Lock, LogIn, Printer, User } from 'lucide-react';

// eslint-disable-next-line react/prop-types
export default function Login({ onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        onSuccess(data.username);
        return;
      }
      setError(data.message || 'Login gagal. Coba lagi.');
    } catch {
      setError('Tidak dapat terhubung ke server. Periksa koneksi Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <div className="login-brand">
          <span className="brand-icon"><Printer size={26} /></span>
          <div>
            <h1 id="login-title">Masuk ke Sistem</h1>
            <p>Sistem Isi Ulang Tinta Printer</p>
          </div>
        </div>
        <p className="login-description">Masukkan kredensial admin untuk mengakses data printer dan riwayat isi ulang.</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="login-username">Username</label>
          <div className="login-input">
            <User size={18} aria-hidden="true" />
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
              autoFocus
            />
          </div>
          <label htmlFor="login-password">Password</label>
          <div className="login-input">
            <Lock size={18} aria-hidden="true" />
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" className="btn btn-primary login-submit" disabled={submitting}>
            <LogIn size={18} /> {submitting ? 'Memproses...' : 'Masuk'}
          </button>
        </form>
      </section>
    </main>
  );
}
