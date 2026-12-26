'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Trash2, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import type { Admin, AuditEntry, OAuthProvider } from '@/lib/types';
import { formatDateTime } from '@/lib/utils';
import { PageTitle, useAdmin } from '@/components/admin/AdminShell';
import { Field, useToast } from '@/components/admin/ui';
import { PROVIDERS, SIGNIN_ERRORS } from '@/components/apply/SignIn';

export default function AccountAdmin() {
  const me = useAdmin();
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [activity, setActivity] = useState<AuditEntry[]>([]);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState<'' | 'add' | 'pw'>('');
  const [providers, setProviders] = useState<OAuthProvider[]>([]);
  const toast = useToast();
  // From the list, so it is current after connecting or changing the password.
  const self = admins.find((a) => a._id === me?._id);

  const load = useCallback(() => api<{ items: Admin[] }>('/admins').then((r) => setAdmins(r.items)), []);
  useEffect(() => {
    load();
    api<{ items: AuditEntry[] }>('/audit?limit=50').then((r) => setActivity(r.items)).catch(() => {});
    api<{ providers: OAuthProvider[] }>('/auth/providers').then((r) => setProviders(r.providers)).catch(() => {});
    // Back from connecting an account: ?connected=<provider> or ?error=<code>.
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');
    const code = params.get('error');
    if (connected && connected in PROVIDERS) toast.show(`${PROVIDERS[connected as OAuthProvider].label} connected. You can now sign in with it.`);
    if (code) toast.show(code === 'account_in_use' ? 'That account is already connected to another admin.' : (SIGNIN_ERRORS[code] ?? SIGNIN_ERRORS.invalid_request), 'error');
    if (connected || code) window.history.replaceState(null, '', window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function disconnect(p: OAuthProvider) {
    if (!confirm(`Disconnect ${PROVIDERS[p].label}? An account with the same email as your admin account can still sign in.`)) return;
    try {
      await api(`/auth/identities/${p}`, { method: 'DELETE' });
      toast.show(`${PROVIDERS[p].label} disconnected`);
      load();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed', 'error');
    }
  }

  async function addAdmin(e: React.FormEvent) {
    e.preventDefault();
    setBusy('add');
    try {
      await api('/admins', { method: 'POST', json: form });
      setForm({ name: '', email: '', password: '' });
      toast.show(form.password ? 'Admin added. Share the password with them securely.' : `Admin added. They can sign in with an account that uses ${form.email}.`);
      load();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setBusy('');
    }
  }

  async function removeAdmin(a: Admin) {
    if (!confirm(`Remove ${a.email} as admin?`)) return;
    try {
      await api(`/admins/${a._id}`, { method: 'DELETE' });
      toast.show('Admin removed');
      load();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed', 'error');
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.newPassword !== pw.confirm) return toast.show('New passwords do not match', 'error');
    setBusy('pw');
    try {
      await api('/auth/password', { method: 'POST', json: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.show('Password changed. Other devices were signed out.');
      load();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <PageTitle title="Admins & account" intro="Everyone listed here has full access to this panel." />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6 lg:col-span-2" aria-labelledby="admins">
          <h2 id="admins" className="font-semibold">
            Admins
          </h2>
          <ul className="mt-4 divide-y divide-line">
            {admins.map((a) => (
              <li key={a._id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {a.name} {a._id === me?._id && <span className="chip ml-1">you</span>}
                  </p>
                  <p className="truncate text-xs text-faint">
                    {a.email} - last login {a.lastLoginAt ? formatDateTime(a.lastLoginAt) : 'never'}
                    {a.identities.length > 0 && ` - ${a.identities.map((i) => PROVIDERS[i.provider].label).join(', ')}`}
                  </p>
                </div>
                {a._id !== me?._id && (
                  <button onClick={() => removeAdmin(a)} className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300" aria-label={`Remove ${a.email}`}>
                    <Trash2 className="size-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        {self && providers.length > 0 && (
          <section className="card p-6 lg:col-span-2" aria-labelledby="signin">
            <h2 id="signin" className="font-semibold">
              Your sign-in accounts
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Connect an account to sign in here without your password.</p>
            <ul className="mt-4 divide-y divide-line">
              {providers.map((p) => {
                const { label, icon: Icon } = PROVIDERS[p];
                const linked = self.identities.find((i) => i.provider === p);
                return (
                  <li key={p} className="flex items-center gap-3 py-3">
                    <Icon className="size-5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">{label}</p>
                      <p className="truncate text-xs text-faint">{linked ? (linked.login ? `@${linked.login}` : linked.email) : 'Not connected'}</p>
                    </div>
                    {linked ? (
                      <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => disconnect(p)}>
                        Disconnect
                      </button>
                    ) : (
                      <a className="btn-ghost px-3 py-1.5 text-xs" href={`/api/apply/oauth/${p}/start?mode=admin-connect`}>
                        Connect
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <form onSubmit={addAdmin} className="card space-y-4 p-6">
          <h2 className="font-semibold">Add an admin</h2>
          <Field label="Name" htmlFor="a-name">
            <input id="a-name" required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email" htmlFor="a-email">
            <input id="a-email" type="email" required className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Temporary password (optional)" htmlFor="a-pw" hint="Leave empty if they will sign in with Google, GitHub or LinkedIn using this email. Otherwise at least 10 characters.">
            <input id="a-pw" type="password" autoComplete="new-password" minLength={10} className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <button className="btn-primary" disabled={busy === 'add'}>
            {busy === 'add' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <UserPlus className="size-4" aria-hidden="true" />} Add admin
          </button>
        </form>

        <form onSubmit={changePassword} className="card space-y-4 p-6">
          <h2 className="font-semibold">{self?.passwordless ? 'Set a password' : 'Change your password'}</h2>
          {!self?.passwordless && <Field label="Current password" htmlFor="p-cur">
            <input id="p-cur" type="password" autoComplete="current-password" required className="input" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
          </Field>}
          <Field label="New password" htmlFor="p-new" hint="At least 10 characters.">
            <input id="p-new" type="password" autoComplete="new-password" minLength={10} required className="input" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
          </Field>
          <Field label="Confirm new password" htmlFor="p-conf">
            <input id="p-conf" type="password" autoComplete="new-password" required className="input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
          </Field>
          <button className="btn-primary" disabled={busy === 'pw'}>
            {busy === 'pw' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Update password
          </button>
        </form>

        <section className="card p-6 lg:col-span-2" aria-labelledby="activity">
          <h2 id="activity" className="font-semibold">
            Recent activity
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Changes and exports made by admins. Kept for a year.</p>
          {activity.length === 0 ? (
            <p className="mt-4 text-sm text-faint">Nothing recorded yet.</p>
          ) : (
            <ul className="mt-4 max-h-96 divide-y divide-line overflow-y-auto text-sm">
              {activity.map((a) => (
                <li key={a._id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
                  <span className="min-w-0 font-mono text-xs break-all">
                    {a.method} {a.path.replace(/^\/api\//, '')}
                  </span>
                  <span className="text-xs text-faint">
                    {a.adminEmail}, {formatDateTime(a.at)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {toast.node}
    </>
  );
}
