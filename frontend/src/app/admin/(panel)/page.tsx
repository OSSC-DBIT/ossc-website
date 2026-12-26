'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, ClipboardList, FolderGit2, Loader2, RefreshCw, Star, Users } from 'lucide-react';
import { api } from '@/lib/api';
import type { DriveKind } from '@/lib/types';
import type { ApplicationStatus, EventItem } from '@/lib/types';
import { cn, formatDateTime, timeAgo } from '@/lib/utils';
import { PageTitle, useAdmin } from '@/components/admin/AdminShell';
import { useToast } from '@/components/admin/ui';

interface Dashboard {
  counts: { events: number; upcoming: number; members: number; projects: number; admins: number; applications: number; pendingApplications: number };
  nextEvents: EventItem[];
  recentApplications: { _id: string; fullName: string; year: string; course: string; status: ApplicationStatus; createdAt: string }[];
  recruitment: { kind: DriveKind; open: boolean; closesAt: string | null; message: string }[];
  mail: { configured: boolean; providers?: string[] };
  oauth: { providers: ('google' | 'github' | 'linkedin')[] };
  captcha: { configured: boolean; difficulty: number };
  redis: { connected: boolean };
  github: {
    configured: boolean;
    org: string;
    ok?: boolean;
    error?: string;
    stale?: boolean;
    fetchedAt?: string;
    totals?: { repos: number; stars: number; contributors: number };
    rateLimit?: { limit: number; remaining: number; reset: number } | null;
  };
}

export default function DashboardPage() {
  const admin = useAdmin();
  const [data, setData] = useState<Dashboard | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const toast = useToast();

  const load = () => api<Dashboard>('/dashboard').then(setData).catch((e) => toast.show(e.message, 'error'));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshGithub() {
    setRefreshing(true);
    try {
      await api('/github/refresh', { method: 'POST' });
      toast.show('GitHub data refreshed');
      await load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Refresh failed', 'error');
    } finally {
      setRefreshing(false);
    }
  }

  if (!data) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading dashboard...
      </div>
    );
  }

  const tiles = [
    { href: '/admin/applications', label: 'Applications', value: data.counts.applications, sub: `${data.counts.pendingApplications} awaiting review`, icon: ClipboardList },
    { href: '/admin/events', label: 'Events', value: data.counts.events, sub: `${data.counts.upcoming} upcoming`, icon: CalendarDays },
    { href: '/admin/members', label: 'Members', value: data.counts.members, sub: 'across all groups', icon: Users },
    { href: '/admin/projects', label: 'Projects', value: data.counts.projects, sub: 'curated on OSS page', icon: FolderGit2 },
  ];

  const health: { label: string; ok: boolean; text: string; neutral?: boolean }[] = [
    ...data.recruitment.map((r) => ({
      label: r.kind === 'core' ? 'Core team drive' : 'Recruitment',
      ok: r.open,
      text: r.open ? (r.closesAt ? `Open until ${formatDateTime(r.closesAt)}` : 'Open, no deadline') : 'Closed',
      neutral: !r.open,
    })),
    {
      label: 'Applicant sign-in',
      ok: data.oauth.providers.length > 0,
      text: data.oauth.providers.length
        ? `Enabled: ${data.oauth.providers.map((p) => ({ google: 'Google', github: 'GitHub', linkedin: 'LinkedIn' })[p]).join(', ')}`
        : 'No provider configured: applicants cannot sign in. Set GOOGLE_*, GITHUB_OAUTH_* or LINKEDIN_* in .env.',
    },
    { label: 'Email', ok: data.mail.configured, text: data.mail.configured ? `Sending via ${(data.mail.providers ?? []).map((p) => (p === 'resend' ? 'Resend' : p === 'smtp' ? 'SMTP' : p)).join(', then ') || 'configured provider'}` : 'Not configured: set RESEND_API_KEY or SMTP_* to send decision emails' },
    {
      label: 'Captcha (self-hosted)',
      ok: data.captcha.configured,
      text: `Proof of work on the application form, difficulty ${data.captcha.difficulty} bits`,
    },
    { label: 'Redis', ok: data.redis.connected, text: data.redis.connected ? 'Connected' : 'Not connected: using in-memory fallback' },
    {
      label: 'GitHub',
      ok: Boolean(data.github.ok && data.github.configured),
      text: !data.github.ok
        ? `Error: ${data.github.error}`
        : !data.github.configured
          ? 'Working without a token (60 requests/hour). Set GITHUB_TOKEN.'
          : `${data.github.org}${data.github.stale ? ' (stale cache)' : ''}`,
    },
  ];

  return (
    <>
      <PageTitle title={`Welcome, ${admin?.name.split(' ')[0] ?? 'admin'}`} intro="Everything on the public site is managed from here.">
        <Link href="/admin/settings" className="btn-ghost">
          Edit site content
        </Link>
      </PageTitle>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map(({ href, label, value, sub, icon: Icon }) => (
          <Link key={href} href={href} className="card card-hover p-5">
            <Icon className="size-4 text-brand" aria-hidden="true" />
            <p className="mt-3 text-3xl font-semibold tracking-tight">{value}</p>
            <p className="text-sm font-medium">{label}</p>
            <p className="text-xs text-faint">{sub}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="card p-5" aria-labelledby="health">
          <h2 id="health" className="font-semibold">
            System status
          </h2>
          <ul className="mt-4 space-y-3">
            {health.map((h) => (
              <li key={h.label} className="flex items-start gap-3 text-sm">
                {h.ok ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-400" aria-hidden="true" />
                ) : (
                  <AlertTriangle className={cn('mt-0.5 size-4 shrink-0', h.neutral ? 'text-faint' : 'text-brand')} aria-hidden="true" />
                )}
                <div>
                  <p className="font-medium">{h.label}</p>
                  <p className="text-muted-foreground">{h.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5" aria-labelledby="gh">
          <div className="flex items-center justify-between">
            <h2 id="gh" className="font-semibold">
              GitHub org
            </h2>
            <button className="btn-ghost px-3 py-1.5 text-xs" onClick={refreshGithub} disabled={refreshing}>
              <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} aria-hidden="true" /> Refresh now
            </button>
          </div>
          {data.github.totals ? (
            <div className="mt-4 grid grid-cols-3 gap-3">
              {[
                ['Repos', data.github.totals.repos],
                ['Stars', data.github.totals.stars],
                ['Contributors', data.github.totals.contributors],
              ].map(([l, v]) => (
                <div key={l} className="rounded-xl border border-line bg-bg p-3">
                  <p className="text-xl font-semibold">{v}</p>
                  <p className="text-xs text-faint">{l}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No data yet.</p>
          )}
          <p className="mt-3 text-xs text-faint">
            {data.github.fetchedAt && `Fetched ${timeAgo(data.github.fetchedAt)}. `}
            {data.github.rateLimit && `API quota: ${data.github.rateLimit.remaining}/${data.github.rateLimit.limit} left this hour.`}
          </p>
        </section>

        <section className="card p-5" aria-labelledby="next">
          <div className="flex items-center justify-between">
            <h2 id="next" className="font-semibold">
              Upcoming events
            </h2>
            <Link href="/admin/events" className="text-sm text-brand">
              Manage
            </Link>
          </div>
          {data.nextEvents.length ? (
            <ul className="mt-4 divide-y divide-line">
              {data.nextEvents.map((e) => (
                <li key={e._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="truncate">{e.title}</span>
                  <span className="shrink-0 text-xs text-faint">{formatDateTime(e.date)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">Nothing scheduled.</p>
          )}
        </section>

        <section className="card p-5" aria-labelledby="recent">
          <div className="flex items-center justify-between">
            <h2 id="recent" className="font-semibold">
              Latest applications
            </h2>
            <Link href="/admin/applications" className="text-sm text-brand">
              Review
            </Link>
          </div>
          {data.recentApplications.length ? (
            <ul className="mt-4 divide-y divide-line">
              {data.recentApplications.map((a) => (
                <li key={a._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="truncate">
                    {a.fullName} <span className="text-faint">- {a.year} {a.course}</span>
                  </span>
                  <span className="shrink-0 text-xs text-faint">{timeAgo(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">No applications yet.</p>
          )}
        </section>
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-faint">
        <Star className="size-3" aria-hidden="true" /> {data.counts.admins} admin{data.counts.admins === 1 ? '' : 's'} have access to this panel.
      </p>
      {toast.node}
    </>
  );
}
