'use client';

import { useState } from 'react';
import { CheckCircle2, Link2, Loader2, Unlink } from 'lucide-react';
import { api } from '@/lib/api';
import type { ApplicantSession, OAuthProvider } from '@/lib/types';
import { cn, safeHref } from '@/lib/utils';
import { PROVIDERS } from './SignIn';

interface Props {
  session: ApplicantSession;
  providers: OAuthProvider[];
  profileProviders: OAuthProvider[];
  onChange: (s: ApplicantSession) => void;
  onError: (msg: string) => void;
}

/**
 * Linked sign-in accounts. GitHub and LinkedIn are also the applicant's profiles: they can only be
 * added by connecting the real account, never typed in.
 */
export function ConnectedAccounts({ session, providers, profileProviders, onChange, onError }: Props) {
  const [busy, setBusy] = useState<OAuthProvider | ''>('');
  const hasProfile = session.identities.some((i) => profileProviders.includes(i.provider));

  async function unlink(p: OAuthProvider) {
    if (!confirm(`Disconnect ${PROVIDERS[p].label}? You can connect it again later.`)) return;
    setBusy(p);
    try {
      const res = await api<Omit<ApplicantSession, 'application'>>(`/apply/identities/${p}`, { method: 'DELETE' });
      onChange({ ...session, ...res });
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not disconnect');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="card p-5" aria-labelledby="accounts-title">
      <h2 id="accounts-title" className="text-sm font-medium">
        Connected accounts
      </h2>
      <p className="mt-1 text-xs text-faint">Sign in with any of these to reach the same application.</p>
      <ul className="mt-4 space-y-2">
        {providers.map((p) => {
          const id = session.identities.find((i) => i.provider === p);
          const { label, icon: Icon } = PROVIDERS[p];
          const detail = id ? (p === 'github' && id.login ? `@${id.login}` : id.email || id.name) : profileProviders.includes(p) ? 'Profile for your application' : 'Not connected';
          return (
            <li key={p} className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5', id ? 'border-line-strong bg-bg' : 'border-dashed border-line')}>
              <Icon className="size-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  {label}
                  {id && <CheckCircle2 className="size-3.5 text-green-400" aria-label="Connected" />}
                </p>
                <p className="truncate text-xs text-faint">
                  {id && safeHref(id.profileUrl) ? (
                    <a href={safeHref(id.profileUrl)} target="_blank" rel="noreferrer" className="hover:text-ink">
                      {detail}
                    </a>
                  ) : (
                    detail
                  )}
                </p>
              </div>
              {id ? (
                session.identities.length > 1 && (
                  <button
                    type="button"
                    onClick={() => unlink(p)}
                    disabled={busy === p}
                    className="rounded-lg p-1.5 text-faint hover:bg-white/5 hover:text-ink"
                    aria-label={`Disconnect ${label}`}
                  >
                    {busy === p ? <Loader2 className="size-4 animate-spin" /> : <Unlink className="size-4" />}
                  </button>
                )
              ) : (
                // Full navigation: the provider redirects back to /apply?connected=<p>.
                <a href={`/api/apply/oauth/${p}/start?mode=connect`} className="btn-ghost px-3 py-1.5 text-xs">
                  <Link2 className="size-3.5" aria-hidden="true" /> Connect
                </a>
              )}
            </li>
          );
        })}
      </ul>
      {profileProviders.length > 0 && !hasProfile && (
        <p className="mt-3 rounded-lg border border-brand/30 bg-brand/10 px-3 py-2 text-xs text-brand">
          Connect {profileProviders.map((p) => PROVIDERS[p].label).join(' or ')} to submit your application.
        </p>
      )}
    </section>
  );
}
