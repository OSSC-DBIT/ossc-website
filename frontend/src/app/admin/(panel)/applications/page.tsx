'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Ban, Mail, Download, ExternalLink, Loader2, Search, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { Application, ApplicationStatus, BlockEntry } from '@/lib/types';
import { cn, formatDateTime, safeHref } from '@/lib/utils';
import { PageTitle } from '@/components/admin/AdminShell';
import { Field, Modal, useToast } from '@/components/admin/ui';
import { BlockModal } from '@/components/admin/BlockModal';
import { driveLabel, driveParam, useDrives } from '@/lib/drives';
import { PROFILE_OPTIONS } from '@/lib/filters';

const STATUSES: { value: ApplicationStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Accepted (test)' },
  { value: 'accepted', label: 'Selected' },
  { value: 'rejected', label: 'Rejected' },
];
const YEARS = ['1st', '2nd', '3rd', '4th'];
const BRANCHES = ['CSE', 'AI ML', 'AI DS', 'ISE', 'ECE', 'EEE', 'IOT', 'MECHANICAL', 'CIVIL', 'Other'];

const STATUS_STYLE: Record<ApplicationStatus, string> = {
  pending: 'border-line-strong text-muted-foreground',
  under_review: 'border-brand/40 text-brand',
  shortlisted: 'border-sky-500/40 text-sky-300',
  accepted: 'border-green-500/40 text-green-300',
  rejected: 'border-red-500/40 text-red-300',
};

interface Stats {
  total: number;
  byStatus: Record<string, number>;
  byYear: Record<string, number>;
  byCourse: Record<string, number>;
}

export default function ApplicationsAdmin() {
  const [items, setItems] = useState<Application[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const drives = useDrives();
  const currentDrive = drives?.find((d) => d.current);
  const empty = { drive: '', q: '', status: '', year: '', branch: '', section: '', sort: 'newest', profiles: '', entry: '', extra: '', language: '', from: '', to: '' };
  const [filters, setFilters] = useState(empty);
  const [selected, setSelected] = useState<Application | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [ready, setReady] = useState(false);
  const toast = useToast();

  // Without filters in the URL, start on the current drive. Links from Insights / Sign-ins arrive with filters in the URL (e.g. ?profiles=github_only).
  useEffect(() => {
    if (!drives) return;
    const p = new URLSearchParams(window.location.search);
    const next = { ...empty };
    let any = false;
    for (const k of Object.keys(empty) as (keyof typeof empty)[]) {
      const v = p.get(k);
      if (v) {
        next[k] = v;
        any = true;
      }
    }
    if (!any && currentDrive) next.drive = driveParam(currentDrive.name);
    setFilters(next);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drives]);

  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
  const moreActive = Boolean(filters.profiles || filters.entry || filters.extra || filters.language || filters.from || filters.to);

  const load = useCallback(async () => {
    try {
      const [list, s] = await Promise.all([api<{ items: Application[] }>(`/applications?${query}`), api<Stats>(`/applications/stats?${new URLSearchParams(filters.drive ? { drive: filters.drive } : {})}`)]);
      setItems(list.items);
      setStats(s);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Could not load', 'error');
      setItems([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load, ready]);

  const setF = (k: keyof typeof filters, v: string) => setFilters((p) => ({ ...p, [k]: v }));

  return (
    <>
      <PageTitle title="Applications" intro="Accepted invites them to the test, Selected welcomes them to the club. Each decision emails the applicant once.">
        <a href={`/api/applications/export?${query}`} className="btn-ghost">
          <Download className="size-4" aria-hidden="true" /> Export CSV
        </a>
      </PageTitle>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <select className="input w-auto max-w-full" aria-label="Drive" value={filters.drive} onChange={(e) => setF('drive', e.target.value)}>
          <option value="">All drives</option>
          {drives?.map((d) => (
            <option key={d.name} value={driveParam(d.name)}>
              {driveLabel(d.name)}
              {d.current ? ' (current)' : ''}
            </option>
          ))}
        </select>
        <Link href="/admin/drives" className="text-sm text-brand hover:underline">
          Manage drives
        </Link>
      </div>

      {stats && (
        <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-6">
          <button onClick={() => setF('status', '')} className={cn('card p-4 text-left', !filters.status && 'border-brand/40')}>
            <p className="text-2xl font-semibold">{stats.total}</p>
            <p className="text-xs text-faint">Total</p>
          </button>
          {STATUSES.map((s) => (
            <button key={s.value} onClick={() => setF('status', filters.status === s.value ? '' : s.value)} className={cn('card p-4 text-left', filters.status === s.value && 'border-brand/40')}>
              <p className="text-2xl font-semibold">{stats.byStatus[s.value] ?? 0}</p>
              <p className="text-xs text-faint">{s.label}</p>
            </button>
          ))}
        </div>
      )}

      <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="relative col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input className="input pl-9" placeholder="Name, USN, email, phone" aria-label="Search" value={filters.q} onChange={(e) => setF('q', e.target.value)} />
        </div>
        <select className="input" aria-label="Year" value={filters.year} onChange={(e) => setF('year', e.target.value)}>
          <option value="">All years</option>
          {YEARS.map((y) => (
            <option key={y} value={y}>
              {y} year
            </option>
          ))}
        </select>
        <select className="input" aria-label="Branch" value={filters.branch} onChange={(e) => setF('branch', e.target.value)}>
          <option value="">All branches</option>
          {BRANCHES.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
        <input className="input" placeholder="Section" aria-label="Section" value={filters.section} onChange={(e) => setF('section', e.target.value)} />
        <select className="input" aria-label="Sort" value={filters.sort} onChange={(e) => setF('sort', e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name">Name A-Z</option>
        </select>
      </div>

      <button type="button" className="btn-ghost mb-3 w-full py-2 text-sm sm:hidden" aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
        {showMore ? 'Fewer filters' : moreActive ? 'More filters (active)' : 'More filters'}
      </button>
      <div className={cn('mb-4 grid-cols-2 gap-3 sm:grid lg:grid-cols-6', showMore ? 'grid' : 'hidden')}>
        <select className="input" aria-label="Connected profiles" value={filters.profiles} onChange={(e) => setF('profiles', e.target.value)}>
          {PROFILE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select className="input" aria-label="Entry type" value={filters.entry} onChange={(e) => setF('entry', e.target.value)}>
          <option value="">Any entry</option>
          <option value="regular">Regular</option>
          <option value="lateral">Lateral entry</option>
        </select>
        <select className="input" aria-label="Other profile links" value={filters.extra} onChange={(e) => setF('extra', e.target.value)}>
          <option value="">Coding profiles: any</option>
          <option value="yes">Added coding profiles</option>
          <option value="no">No coding profiles</option>
        </select>
        <input className="input" placeholder="Language (e.g. Python)" aria-label="Language" value={filters.language} onChange={(e) => setF('language', e.target.value)} />
        <input type="date" className="input" aria-label="Submitted from" value={filters.from} onChange={(e) => setF('from', e.target.value)} />
        <input type="date" className="input" aria-label="Submitted to" value={filters.to} onChange={(e) => setF('to', e.target.value)} />
      </div>
      {(moreActive || filters.q || filters.status || filters.year || filters.branch || filters.section) && (
        <div className="mb-4 flex items-center gap-3 text-sm text-muted-foreground">
          <span>{items?.length ?? 0} matching</span>
          <button className="text-brand hover:underline" onClick={() => setFilters({ ...empty, drive: filters.drive })}>
            Clear filters
          </button>
        </div>
      )}

      {/* Phones: one card per application instead of a wide table. */}
      {items && items.length > 0 && (
        <ul className="space-y-3 sm:hidden">
          {items.map((a) => (
            <li key={a._id}>
              <button onClick={() => setSelected(a)} className="card w-full p-4 text-left">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.fullName}</p>
                    <p className="truncate text-xs text-faint">{a.email}</p>
                  </div>
                  <span className={cn('chip shrink-0', STATUS_STYLE[a.status])}>{STATUSES.find((s) => s.value === a.status)?.label}</span>
                </div>
                <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="font-mono">{a.usn}</span>
                  <span>
                    {a.year} year{a.entryType === 'lateral' ? ' (lateral)' : ''}
                  </span>
                  <span>
                    {a.course} {a.section}
                  </span>
                  {a.position && <span className="text-brand">{a.position}</span>}
                  {a.github?.login && <span>@{a.github.login}</span>}
                  {a.linkedin?.providerId && <span>LinkedIn</span>}
                </p>
                <p className="mt-2 text-xs text-faint">
                  {formatDateTime(a.createdAt)}
                  {!filters.drive && `, ${driveLabel(a.drive)}`}
                  {a.blocked && <span className="text-red-300">, blocked</span>}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className={cn('card overflow-x-auto', items && items.length > 0 && 'hidden sm:block')}>        {items === null ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading...
          </div>
        ) : items.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">No applications match.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs text-faint">
              <tr>
                <th className="px-4 py-3 font-medium">Applicant</th>
                <th className="px-4 py-3 font-medium">USN / Reg</th>
                <th className="px-4 py-3 font-medium">Year</th>
                <th className="px-4 py-3 font-medium">Branch</th>
                <th className="px-4 py-3 font-medium">Profiles</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((a) => (
                <tr key={a._id} className="cursor-pointer hover:bg-white/[0.02]" onClick={() => setSelected(a)}>
                  <td className="px-4 py-3">
                    <button className="text-left font-medium hover:text-brand" onClick={() => setSelected(a)}>
                      {a.fullName}
                    </button>
                    {a.blocked && <span className="chip ml-2 border-red-500/40 text-red-300">Blocked</span>}
                    <p className="text-xs text-faint">
                      {a.email}
                      {a.github?.login && ` - @${a.github.login}`}
                    </p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{a.usn}</td>
                  <td className="px-4 py-3">
                    {a.year}
                    {a.entryType === 'lateral' ? ' (L)' : ''}
                  </td>
                  <td className="px-4 py-3">
                    {a.course} <span className="text-faint">{a.section}</span>
                    {a.position && <p className="text-xs text-brand">{a.position}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex gap-1.5" aria-label={`GitHub ${a.github?.login ? 'connected' : 'not connected'}, LinkedIn ${a.linkedin?.providerId ? 'connected' : 'not connected'}`}>
                      <span className={cn('chip px-2', a.github?.login ? 'border-purple-400/40 text-purple-300' : 'opacity-40')} title={a.github?.login ? `@${a.github.login}` : 'No GitHub'}>
                        GH
                      </span>
                      <span className={cn('chip px-2', a.linkedin?.providerId ? 'border-sky-400/40 text-sky-300' : 'opacity-40')} title={a.linkedin?.name || 'No LinkedIn'}>
                        in
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn('chip', STATUS_STYLE[a.status])}>{STATUSES.find((s) => s.value === a.status)?.label}</span>
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-faint">
                    {formatDateTime(a.createdAt)}
                    {!filters.drive && <p>{driveLabel(a.drive)}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <ApplicationDetail
          key={selected._id}
          app={selected}
          onClose={() => setSelected(null)}
          onChanged={(msg, tone) => {
            toast.show(msg, tone);
            load();
          }}
          onUpdated={setSelected}
        />
      )}
      {toast.node}
    </>
  );
}

const MAIL_STATUS: Record<string, string> = {
  sending: 'Sending the decision email...',
  sent: 'Decision email sent.',
  failed: 'The decision email failed to send.',
  not_configured: 'Not emailed: no email provider is configured.',
  skipped: 'Decided without emailing the applicant.',
  unknown: 'No record of a decision email.',
};

// The last test invitation typed in, so inviting many people does not mean retyping it.
const TEST_KEY = 'ossc-test-details';
function lastTest(): { date: string; time: string; venue: string; note: string } {
  try {
    return { date: '', time: '', venue: '', note: '', ...JSON.parse(localStorage.getItem(TEST_KEY) ?? '{}') };
  } catch {
    return { date: '', time: '', venue: '', note: '' };
  }
}

function ApplicationDetail({
  app,
  onClose,
  onChanged,
  onUpdated,
}: {
  app: Application;
  onClose: () => void;
  onChanged: (msg: string, tone?: 'ok' | 'error') => void;
  onUpdated: (a: Application | null) => void;
}) {
  const [status, setStatus] = useState<ApplicationStatus>(app.status);
  const [reason, setReason] = useState('');
  const [nextTestDate, setNextTestDate] = useState('');
  const [test, setTest] = useState(lastTest);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState<{ others: Application[]; block: BlockEntry | null } | null>(null);
  const [blocking, setBlocking] = useState(false);

  const loadMore = useCallback(
    () => api<{ others: Application[]; block: BlockEntry | null }>(`/applications/${app._id}`).then(setMore),
    [app._id],
  );
  useEffect(() => {
    loadMore().catch((e) => onChanged(e instanceof Error ? e.message : 'Could not load the full record', 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadMore]);

  async function openOther(id: string) {
    try {
      onUpdated((await api<{ item: Application }>(`/applications/${id}`)).item);
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Could not open it', 'error');
    }
  }

  async function unblock(b: BlockEntry) {
    if (!confirm(`Unblock ${app.fullName}? They will be able to apply again.`)) return;
    try {
      await api(`/blocks/${b._id}`, { method: 'DELETE' });
      await loadMore();
      onChanged('Unblocked');
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Could not unblock', 'error');
    }
  }

  async function save() {
    setBusy(true);
    try {
      const res = await api<{ item: Application; changed: boolean; notified: string; notifyError?: string }>(`/applications/${app._id}`, {
        method: 'PATCH',
        json: status === 'shortlisted' ? { status, reason: test.note, nextTestDate: test.date, testTime: test.time, testVenue: test.venue, notify } : { status, reason, nextTestDate, notify },
      });
      if (status === 'shortlisted') {
        try {
          localStorage.setItem(TEST_KEY, JSON.stringify(test));
        } catch {
          /* storage disabled: they retype it */
        }
      }
      onUpdated(res.item);
      const mail = {
        sent: ' Decision email sent.',
        failed: ` Email failed: ${res.notifyError}`,
        not_configured: ' No email provider is configured, so no email was sent.',
        not_applicable: '',
      }[res.notified] ?? '';
      onChanged(res.changed ? `Status updated.${mail}` : 'Status unchanged.', res.notified === 'failed' ? 'error' : 'ok');
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Update failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (app.notification?.status === 'sent' && !confirm('This email was already sent. Send it again?')) return;
    setBusy(true);
    try {
      const res = await api<{ item: Application; notified: string; notifyError?: string }>(`/applications/${app._id}/resend-email`, { method: 'POST' });
      onUpdated(res.item);
      if (res.notified === 'sent') onChanged('Decision email sent.');
      else onChanged(res.notifyError ? `Email failed: ${res.notifyError}` : 'No email provider is configured, so no email was sent.', 'error');
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Could not send the email', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete ${app.fullName}'s application permanently?`)) return;
    try {
      await api(`/applications/${app._id}`, { method: 'DELETE' });
      onUpdated(null);
      onChanged('Application deleted');
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Delete failed', 'error');
    }
  }

  const rows: [string, React.ReactNode][] = [
    ['Email', <a key="e" href={`mailto:${app.email}`} className="text-brand">{app.email}</a>],
    ['Phone', <a key="p" href={`tel:+91${app.phone}`} className="text-brand">{app.phone}</a>],
    ['USN / Reg no', <span key="u" className="font-mono">{app.usn}</span>],
    ['Year', `${app.year} (${app.entryType})`],
    ['Branch / section', `${app.course} / ${app.section}`],
    ['Drive', driveLabel(app.drive)],
    ...(app.kind === 'core' ? ([['Position', app.position]] as [string, React.ReactNode][]) : []),
  ];
  if (app.languages.length) rows.push(['Languages', app.languages.join(', ')]);
  rows.push([
    'GitHub',
    app.github?.login ? (
      <a key="gh" href={safeHref(app.github.url)} target="_blank" rel="noreferrer noopener" className="text-brand">
        @{app.github.login} <span className="text-xs text-green-400">verified</span>
      </a>
    ) : (
      <span key="gh" className="text-faint">Not connected</span>
    ),
  ]);
  rows.push([
    'LinkedIn',
    app.linkedin?.providerId ? (
      <span key="li">
        {app.linkedin.name || 'Connected'} {app.linkedin.email && <span className="text-faint">({app.linkedin.email})</span>}{' '}
        <span className="text-xs text-green-400">verified</span>
      </span>
    ) : (
      <span key="li" className="text-faint">Not connected</span>
    ),
  ]);
  if (app.consent?.acceptedAt) rows.push(['Consent', `${formatDateTime(app.consent.acceptedAt)} (policy ${app.consent.version})`]);

  const links = app.extraLinks;

  const isDecision = (s: ApplicationStatus) => s === 'shortlisted' || s === 'accepted' || s === 'rejected';
  const decided = isDecision(status);

  return (
    <>
    <Modal title={app.fullName} onClose={onClose} wide>
      <div className="grid gap-6 md:grid-cols-[1fr_260px]">
        <div className="space-y-5">
          <dl className="grid grid-cols-[130px_1fr] gap-x-4 gap-y-2 text-sm">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-faint">{k}</dt>
                <dd className="min-w-0 break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {links.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {links.map((l) =>
                safeHref(l.url) ? (
                  <a key={l.url} href={safeHref(l.url)} target="_blank" rel="noreferrer noopener" className="chip hover:text-ink">
                    {l.label} <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                ) : null,
              )}
            </div>
          )}
          <div>
            <p className="text-xs text-faint">Statement of intent</p>
            <p className="mt-1.5 rounded-xl border border-line bg-bg p-4 text-sm leading-relaxed whitespace-pre-wrap">{app.about}</p>
          </div>
          {app.experience && (
            <div>
              <p className="text-xs text-faint">What they have done</p>
              <p className="mt-1.5 rounded-xl border border-line bg-bg p-4 text-sm leading-relaxed whitespace-pre-wrap">{app.experience}</p>
            </div>
          )}
          {(app.history?.length ?? 0) > 0 && (
            <div>
              <p className="text-xs text-faint">Review history</p>
              <ol className="mt-1.5 space-y-2 text-sm">
                {app.history!.map((h, i) => (
                  <li key={i} className="rounded-xl border border-line bg-bg px-4 py-2.5">
                    <p>
                      {STATUSES.find((s) => s.value === h.status)?.label ?? h.status}{' '}
                      <span className="text-xs text-faint">
                        {h.by}, {formatDateTime(h.at)}
                      </span>
                    </p>
                    {h.status === 'shortlisted' && (h.testDate || h.testTime || h.testVenue) && (
                      <p className="mt-1 text-muted-foreground">{app.kind === 'core' ? 'Interview' : 'Test'}: {[h.testDate, h.testTime, h.testVenue].filter(Boolean).join(', ')}</p>
                    )}
                    {h.reason && <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{h.reason}</p>}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {more && more.others.length > 0 && (
            <div>
              <p className="text-xs text-faint">Other drives</p>
              <ul className="mt-1.5 space-y-2 text-sm">
                {more.others.map((o) => (
                  <li key={o._id}>
                    <button onClick={() => openOther(o._id)} className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-left hover:border-line-strong">
                      <span>
                        {driveLabel(o.drive)}{' '}
                        <span className="text-xs text-faint">
                          {formatDateTime(o.createdAt)}
                          {o.email !== app.email && `, as ${o.fullName} (${o.email})`}
                        </span>
                      </span>
                      <span className={cn('chip', STATUS_STYLE[o.status])}>{STATUSES.find((s) => s.value === o.status)?.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {more?.block && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
              Blocked by {more.block.by}, {formatDateTime(more.block.createdAt)}.{more.block.reason && ` ${more.block.reason}`}
            </p>
          )}
          <p className="text-xs text-faint">
            Submitted {formatDateTime(app.createdAt)}
            {app.decidedBy ? `. Decided by ${app.decidedBy}${app.decidedAt ? ` on ${formatDateTime(app.decidedAt)}` : ''}` : ''}.
          </p>
        </div>

        <div className="space-y-4 rounded-xl border border-line bg-bg p-4">
          <Field label="Status" htmlFor="status">
            <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value as ApplicationStatus)}>
              {STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          {status === 'shortlisted' && app.status !== 'shortlisted' && (
            <>
              <p className="text-xs text-faint">{app.kind === 'core' ? 'Invites them to the core team interview.' : 'Tells them they can write the screening test.'} The details below go in the email and stay filled in for the next person.</p>
              <Field label={app.kind === 'core' ? 'Interview date' : 'Test date'} htmlFor="t-date" hint="Empty: the email says it will be announced.">
                <input id="t-date" type="date" className="input" value={test.date} onChange={(e) => setTest({ ...test, date: e.target.value })} />
              </Field>
              <Field label="Time" htmlFor="t-time">
                <input id="t-time" type="time" className="input" value={test.time} onChange={(e) => setTest({ ...test, time: e.target.value })} />
              </Field>
              <Field label="Venue" htmlFor="t-venue">
                <input id="t-venue" className="input" maxLength={200} value={test.venue} onChange={(e) => setTest({ ...test, venue: e.target.value })} />
              </Field>
              <Field label="Extra note (optional)" htmlFor="t-note">
                <textarea id="t-note" rows={2} maxLength={1000} className="input" value={test.note} onChange={(e) => setTest({ ...test, note: e.target.value })} />
              </Field>
            </>
          )}
          {status === 'accepted' && app.status !== 'accepted' && <p className="text-xs text-faint">Sends the welcome email: they are in the {app.kind === 'core' ? 'core team' : 'club'}.</p>}
          {status === 'rejected' && (
            <>
              <Field label="Feedback (in email)" htmlFor="reason">
                <textarea id="reason" rows={4} maxLength={1000} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <Field label="Next test date" htmlFor="ntd">
                <input id="ntd" type="date" className="input" value={nextTestDate} onChange={(e) => setNextTestDate(e.target.value)} />
              </Field>
            </>
          )}
          {decided && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="accent-[var(--color-brand)]" />
              Email the applicant
            </label>
          )}
          <button className="btn-primary w-full" onClick={save} disabled={busy || status === app.status}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Update status
          </button>
          {isDecision(app.status) && (
            <div className="space-y-2 border-t border-line pt-4">
              <p className={`text-xs ${app.notification?.status === 'failed' ? 'text-red-300' : 'text-faint'}`}>
                {MAIL_STATUS[app.notification?.status ?? 'unknown']}
              </p>
              <button className="btn-ghost w-full" onClick={resend} disabled={busy}>
                {app.notification?.status === 'sent' ? 'Send email again' : 'Send decision email'}
              </button>
            </div>
          )}
          <Link href={`/admin/mail?to=${encodeURIComponent(app.email)}`} className="btn-ghost w-full">
            <Mail className="size-4" aria-hidden="true" /> Write an email
          </Link>
          {more &&
            (more.block ? (
              <button className="btn-ghost w-full" onClick={() => unblock(more.block!)}>
                Unblock
              </button>
            ) : (
              <button className="btn-danger w-full" onClick={() => setBlocking(true)}>
                <Ban className="size-4" aria-hidden="true" /> Block
              </button>
            ))}
          <button className="btn-danger w-full" onClick={remove}>
            <Trash2 className="size-4" aria-hidden="true" /> Delete
          </button>
        </div>
      </div>
    </Modal>
    {blocking && (
      <BlockModal
        target={{ name: app.fullName, applicationId: app._id }}
        onClose={() => setBlocking(false)}
        onDone={() => {
          setBlocking(false);
          onChanged(`${app.fullName} is blocked`);
          loadMore().catch(() => {});
        }}
      />
    )}
    </>
  );
}
