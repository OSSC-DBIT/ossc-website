'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { api } from '@/lib/api';
import type { OAuthProvider } from '@/lib/types';
import { SIGNIN_ERRORS, SignInOptions } from '@/components/apply/SignIn';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [providers, setProviders] = useState<OAuthProvider[]>([]);

  useEffect(() => {
    api<{ providers: OAuthProvider[] }>('/auth/providers').then((r) => setProviders(r.providers)).catch(() => {});
    // A failed provider sign-in comes back as ?error=<code>.
    const code = new URLSearchParams(window.location.search).get('error');
    if (code) {
      setError(SIGNIN_ERRORS[code] ?? SIGNIN_ERRORS.invalid_request);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/login', { method: 'POST', json: { email, password } });
      router.replace('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
      setBusy(false);
    }
  }

  return (
    <main id="main" className="relative flex min-h-dvh items-center justify-center overflow-hidden px-5">
      <div className="pointer-events-none absolute inset-0 glow" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 grid-bg" aria-hidden="true" />
      <form onSubmit={submit} className="card relative w-full max-w-sm p-8">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="" className="size-10 rounded-full ring-1 ring-brand/40" />
          <div>
            <h1 className="font-semibold">OSSC Admin</h1>
            <p className="text-sm text-faint">Sign in to manage the site</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        )}
        {providers.length > 0 && (
          <div className="mt-6">
            <SignInOptions providers={providers} mode="admin" />
            <p className="mt-6 border-t border-line pt-4 text-xs text-faint">Or use your admin email and password</p>
          </div>
        )}
        <label htmlFor="email" className="label mt-6">
          Email
        </label>
        <input id="email" type="email" autoComplete="username" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="password" className="label mt-4">
          Password
        </label>
        <input id="password" type="password" autoComplete="current-password" required className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn-primary mt-6 w-full" disabled={busy}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />} Sign in
        </button>
      </form>
    </main>
  );
}
