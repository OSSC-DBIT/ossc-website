'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Ban, Download, Loader2, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { OAuthProvider } from '@/lib/types';
import { cn, formatDateTime, timeAgo } from '@/lib/utils';
import { PageTitle } from '@/components/admin/AdminShell';
import { BlockModal } from '@/components/admin/BlockModal';
import { useToast } from '@/components/admin/ui';
import { Donut } from '@/components/charts';
import { PROVIDERS } from '@/components/apply/SignIn';

interface Row {
  _id: string;
  name: string;
  primaryEmail: string;
  emails: string[];
  identities: { provider: OAuthProvider; email: string; login: string; profileUrl: string; linkedAt: string }[];
  lastLoginAt?: string;
  lastLoginProvider?: OAuthProvider | '';
  loginCount?: number;
  createdAt: string;
  blocked: boolean;
  applicationCount: number;
  /** The latest one. */
  application?: { _id: string; status: string; fullName: string; createdAt: string };
}

interface Resp {
  items: Row[];
  summary: { total: number; applied: number; notApplied: number; byProvider: Partial<Record<OAuthProvider, number>> };
}

const STATUS_LABEL: Record<string, string> = { pending: 'Pending', under_review: 'Under review', shortlisted: 'Accepted (test)', accepted: 'Selected', rejected: 'Rejected' };

export default function SigninsAdmin() {
  const [data, setData] = useState<Resp | null>(null);
  const [f, setF] = useState({ q: '', applied: '', provider: '', sort: 'recent' });
  const [blocking, setBlocking] = useState<Row | null>(null);
  const toast = useToast();
  const query = useMemo(() => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString(), [f]);

  const load = useCallback(() => api<Resp>(`/applicants?${query}`).then(setData), [query]);
  useEffect(() => {
    const t = setTimeout(() => load().catch((e) => toast.show(e.message, 'error')), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  async function remove(r: Row) {
    const what = r.application ? 'their sign-in record, linked accounts AND all their applications, in every drive' : 'their sign-in record and linked accounts';
    if (!confirm(`Delete all data for ${r.primaryEmail}?\n\nThis permanently removes ${what}. It cannot be undone.`)) return;
    try {
      const res = await api<{ deleted: { applications: number } }>(`/applicants/${r._id}`, { method: 'DELETE' });
      toast.show(`Deleted ${r.primaryEmail}${res.deleted.applications ? ' and their applications' : ''}`);
      load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Delete failed', 'error');
    }
  }

  async function purge() {
    const days = prompt('Delete every sign-in that never submitted an application and is older than how many days? (0 = all of them)', '30');
    if (days === null) return;
    const n = Number(days);
    if (!Number.isFinite(n) || n < 0) return toast.show('Enter a number of days', 'error');
    try {
      const res = await api<{ deleted: number }>('/applicants/purge-unapplied', { method: 'POST', json: { olderThanDays: n } });
      toast.show(`Deleted ${res.deleted} sign-in${res.deleted === 1 ? '' : 's'} without an application`);
      load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Failed', 'error');
    }
  }

  const s = data?.summary;
  return (
    <>
      <PageTitle title="Sign-ins" intro="Everyone who signed in on the apply page, including people who never submitted the form.">
        <a href={`/api/applicants/export?${query}`} className="btn-ghost">
          <Download className="size-4" aria-hidden="true" /> Export CSV
        </a>
        <button className="btn-danger" onClick={purge}>
          <Trash2 className="size-4" aria-hidden="true" /> Delete unapplied
        </button>
      </PageTitle>

      {s && (
        <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="grid grid-cols-3 gap-3">
            <Kpi label="Signed in" value={s.total} onClick={() => setF((p) => ({ ...p, applied: '' }))} active={!f.applied} />
            <Kpi label="Applied" value={s.applied} onClick={() => setF((p) => ({ ...p, applied: 'yes' }))} active={f.applied === 'yes'} />
            <Kpi label="Signed in, not applied" value={s.notApplied} onClick={() => setF((p) => ({ ...p, applied: 'no' }))} active={f.applied === 'no'} highlight />
          </div>
          <div className="card p-4">
            <p className="mb-3 text-xs text-faint">Linked accounts by sign-in method</p>
            <Donut
              size={110}
              title="Linked accounts by provider"
              data={(['google', 'github', 'linkedin'] as OAuthProvider[]).map((p) => ({
                label: PROVIDERS[p].label,
                value: s.byProvider[p] || 0,
                color: { google: '#fbbc05', github: '#a855f7', linkedin: '#0a66c2' }[p],
              }))}
            />
          </div>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input className="input pl-9" placeholder="Email, name or GitHub username" aria-label="Search sign-ins" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        </div>
        <select className="input" aria-label="Sign-in method" value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })}>
          <option value="">Any sign-in method</option>
          <option value="google">Has Google</option>
          <option value="github">Has GitHub</option>
          <option value="linkedin">Has LinkedIn</option>
        </select>
        <select className="input" aria-label="Sort" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}>
          <option value="recent">Last sign-in first</option>
          <option value="oldest">First seen, oldest first</option>
          <option value="logins">Most sign-ins</option>
        </select>
      </div>

      {/* Phones: one card per person. */}
      {data && data.items.length > 0 && (
        <ul className="space-y-3 sm:hidden">
          {data.items.map((r) => (
            <li key={r._id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">
{r.name || '(no name)'}
{r.blocked && <span className="ml-2 text-xs text-red-300">Blocked</span>}
</p>
                  <p className="truncate text-xs text-faint">{r.primaryEmail}</p>
                </div>
                <span className="flex shrink-0 justify-end">
{!r.blocked && (
  <button onClick={() => setBlocking(r)} className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300" aria-label={`Block ${r.primaryEmail}`}>
    <Ban className="size-4" />
  </button>
)}
<button onClick={() => remove(r)} className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300" aria-label={`Delete all data for ${r.primaryEmail}`}>
                  <Trash2 className="size-4" />
                </button>
</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {r.identities.map((i) => {
                  const P = PROVIDERS[i.provider];
                  return (
                    <span key={i.provider} className="chip">
                      <P.icon className="size-3.5" /> {i.provider === 'github' && i.login ? `@${i.login}` : P.label}
                    </span>
                  );
                })}
                {r.application ? <span className="chip">{STATUS_LABEL[r.application.status] ?? r.application.status}</span> : <span className="chip border-brand/30 text-brand">Not applied</span>}
              </div>
              <p className="mt-2 text-xs text-faint">
                {r.lastLoginAt ? `Last sign-in ${timeAgo(r.lastLoginAt)}` : `First seen ${formatDateTime(r.createdAt)}`}
                {r.loginCount ? `, ${r.loginCount} total` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div className={cn('card overflow-x-auto', data && data.items.length > 0 && 'hidden sm:block')}>        {!data ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading...
          </div>
        ) : data.items.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">No sign-ins match.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs text-faint">
              <tr>
                <th className="px-4 py-3 font-medium">Person</th>
                <th className="px-4 py-3 font-medium">Signed in with</th>
                <th className="px-4 py-3 font-medium">Last sign-in</th>
                <th className="px-4 py-3 font-medium">Application</th>
                <th className="px-4 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.items.map((r) => (
                <tr key={r._id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-medium">
{r.name || '(no name)'}
{r.blocked && <span className="chip ml-2 border-red-500/40 text-red-300">Blocked</span>}
</p>
                    <p className="text-xs text-faint">{r.primaryEmail}</p>
                    {r.emails.length > 1 && <p className="text-xs text-faint">also {r.emails.filter((e) => e !== r.primaryEmail).join(', ')}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <ul className="space-y-1">
                      {r.identities.map((i) => {
                        const P = PROVIDERS[i.provider];
                        return (
                          <li key={i.provider} className="flex items-center gap-2 text-xs">
                            <P.icon className="size-4 shrink-0" />
                            <span className="text-muted-foreground">
                              {i.provider === 'github' && i.login ? (
                                <a href={i.profileUrl} target="_blank" rel="noreferrer" className="hover:text-ink">
                                  @{i.login}
                                </a>
                              ) : (
                                i.email || P.label
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    {r.lastLoginAt ? (
                      <>
                        <span title={formatDateTime(r.lastLoginAt)}>{timeAgo(r.lastLoginAt)}</span>
                        <p className="text-faint">
                          {r.lastLoginProvider ? `via ${PROVIDERS[r.lastLoginProvider as OAuthProvider]?.label ?? r.lastLoginProvider}` : ''}
                          {r.loginCount ? ` - ${r.loginCount} sign-in${r.loginCount === 1 ? '' : 's'}` : ''}
                        </p>
                        <p className="text-faint">first seen {formatDateTime(r.createdAt)}</p>
                      </>
                    ) : (
                      <span className="text-faint">{formatDateTime(r.createdAt)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {r.application ? (
                      <Link href={`/admin/applications?q=${encodeURIComponent(r.primaryEmail)}`} className="chip hover:text-ink">
                        {STATUS_LABEL[r.application.status] ?? r.application.status}
                        {r.applicationCount > 1 && `, ${r.applicationCount} in total`}
                      </Link>
                    ) : (
                      <span className={cn('chip border-brand/30 text-brand')}>Not applied</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="flex shrink-0 justify-end">
{!r.blocked && (
  <button onClick={() => setBlocking(r)} className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300" aria-label={`Block ${r.primaryEmail}`}>
    <Ban className="size-4" />
  </button>
)}
<button onClick={() => remove(r)} className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300" aria-label={`Delete all data for ${r.primaryEmail}`}>
                      <Trash2 className="size-4" />
                    </button>
</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-3 text-xs text-faint">Deleting removes the person&apos;s sign-in record, linked accounts and all their applications. If they sign in again, they start fresh. A block stays until you remove it under Blocked.</p>
      {blocking && (
        <BlockModal
          target={{ name: blocking.name || blocking.primaryEmail, applicantId: blocking._id }}
          onClose={() => setBlocking(null)}
          onDone={() => {
            setBlocking(null);
            toast.show('Blocked');
            load().catch((e) => toast.show(e.message, 'error'));
          }}
        />
      )}
      {toast.node}
    </>
  );
}

function Kpi({ label, value, onClick, active, highlight }: { label: string; value: number; onClick: () => void; active: boolean; highlight?: boolean }) {
  return (
    <button onClick={onClick} aria-pressed={active} className={cn('card p-4 text-left', active && 'border-brand/50')}>
      <p className={cn('text-2xl font-semibold', highlight && 'text-brand')}>{value}</p>
      <p className="text-xs text-faint">{label}</p>
    </button>
  );
}
