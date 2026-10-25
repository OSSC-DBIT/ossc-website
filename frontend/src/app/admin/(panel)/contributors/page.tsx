'use client';

import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { ContributionsOverview } from '@/lib/types';
import { cn, formatDateTime, timeAgo } from '@/lib/utils';
import { PageTitle } from '@/components/admin/AdminShell';
import { useToast } from '@/components/admin/ui';
import { BarList, CHART_COLORS, ChartCard, Columns, Donut, Sparkline } from '@/components/charts';

interface Row {
  _id: string;
  login: string;
  name: string;
  avatarUrl: string;
  source: 'org' | 'manual';
  hidden: boolean;
  prCount: number;
  orgCount: number;
  syncedAt?: string;
  syncError?: string;
}

interface ListResponse {
  items: Row[];
  syncing: boolean;
  lastSync: { seeded?: { members?: number; added?: number; error?: string }; synced: number; failed: { login: string; error: string }[]; ms: number; at: string } | null;
}

/** Monthly PR counts for one contributor over the overview's 12 months. */
function monthlyFor(o: ContributionsOverview, login: string) {
  return o.contributors.find((c) => c.login === login)?.monthly ?? o.monthly.map(() => 0);
}

export default function ContributorsAdmin() {
  const [list, setList] = useState<ListResponse | null>(null);
  const [overview, setOverview] = useState<ContributionsOverview | null>(null);
  const [login, setLogin] = useState('');
  const [busy, setBusy] = useState('');
  const toast = useToast();

  const load = useCallback(async () => {
    const [l, o] = await Promise.all([api<ListResponse>('/contributors'), api<ContributionsOverview>('/contributions')]);
    setList(l);
    setOverview(o);
    return l;
  }, []);

  useEffect(() => {
    load().catch((e) => toast.show(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While a background sync runs, poll until it finishes.
  useEffect(() => {
    if (!list?.syncing) return;
    const t = setInterval(() => {
      load().then((l) => !l.syncing && toast.show('Sync finished')).catch(() => {});
    }, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list?.syncing]);

  async function act(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast.show(ok);
      await load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Failed', 'error');
    } finally {
      setBusy('');
    }
  }

  if (!list || !overview) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading contributors...
      </div>
    );
  }

  const visible = list.items.filter((c) => !c.hidden);
  const active = visible.filter((c) => c.prCount > 0).length;
  const people = overview.contributors;

  return (
    <>
      <PageTitle title="Contributors" intro="Club members' merged pull requests to other open-source organizations. Shown on the OSS page.">
        <button className="btn-primary" disabled={list.syncing || busy === 'sync'} onClick={() => act('sync', () => api('/contributors/sync', { method: 'POST' }), 'Sync started. This takes a few minutes.')}>
          <RefreshCw className={cn('size-4', list.syncing && 'animate-spin')} aria-hidden="true" />
          {list.syncing ? 'Syncing...' : 'Sync from GitHub'}
        </button>
      </PageTitle>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Merged PRs" value={overview.totals.prs} />
        <Kpi label="Organizations" value={overview.totals.orgs} />
        <Kpi label="Active contributors" value={active} sub={`of ${visible.length} members`} />
        <Kpi label="Last sync" text={list.lastSync ? timeAgo(list.lastSync.at) : 'never'} sub={list.lastSync ? `${list.lastSync.synced} synced, ${list.lastSync.failed.length} failed` : undefined} />
      </div>

      {list.lastSync?.seeded?.error && (
        <p role="alert" className="mb-4 rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm text-brand">
          Could not read the GitHub org member list ({list.lastSync.seeded.error}). The GITHUB_TOKEN needs the read:org scope when memberships are private. Existing contributors were still synced.
        </p>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <ChartCard title="Merged PRs per member" subtitle="Ranked, external organizations only">
          <BarList title="Merged PRs per member" data={people.filter((p) => p.prCount > 0).map((p) => ({ label: p.name === p.login ? `@${p.login}` : `${p.name} (@${p.login})`, value: p.prCount }))} />
        </ChartCard>
        <ChartCard title="Share of contributions" subtitle="By member">
          <Donut
            title="Share of merged PRs by member"
            center={{ value: String(overview.totals.prs), label: 'merged PRs' }}
            data={people.filter((p) => p.prCount > 0).slice(0, 8).map((p, i) => ({ label: `@${p.login}`, value: p.prCount, color: CHART_COLORS[i % CHART_COLORS.length] }))}
          />
        </ChartCard>
        <ChartCard title="Top organizations" subtitle="By merged PRs">
          <BarList title="Top organizations" data={overview.organizations.slice(0, 10).map((o, i) => ({ label: `${o.name} (${o.contributorCount} member${o.contributorCount === 1 ? '' : 's'})`, value: o.prCount, color: CHART_COLORS[(i + 1) % CHART_COLORS.length] }))} />
        </ChartCard>
        <ChartCard title="Activity" subtitle="Merged PRs per month, last 12 months">
          <Columns
            title="Merged PRs per month"
            data={overview.monthly.map((m) => ({ label: new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }), value: m.prs }))}
            labelEvery={1}
          />
        </ChartCard>
      </div>

      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (login.trim()) act('add', () => api('/contributors', { method: 'POST', json: { login: login.trim() } }).then(() => setLogin('')), `Added @${login.trim()}`);
        }}
      >
        <input className="input max-w-xs" placeholder="GitHub username (not in the org)" aria-label="GitHub username to track" value={login} onChange={(e) => setLogin(e.target.value)} />
        <button className="btn-ghost" disabled={busy === 'add' || !login.trim()}>
          {busy === 'add' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />} Track member
        </button>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-xs text-faint">
            <tr>
              <th className="px-4 py-3 font-medium">Member</th>
              <th className="px-4 py-3 font-medium">Merged PRs</th>
              <th className="px-4 py-3 font-medium">Orgs</th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">Recent activity</th>
              <th className="px-4 py-3 font-medium">Synced</th>
              <th className="px-4 py-3 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.items.map((c) => (
              <tr key={c._id} className={cn(c.hidden && 'opacity-50')}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.avatarUrl || `https://github.com/${c.login}.png?size=64`} alt="" className="size-8 rounded-full ring-1 ring-line" />
                    <div className="min-w-0">
                      <a href={`https://github.com/${c.login}`} target="_blank" rel="noreferrer" className="block truncate font-medium hover:text-brand">
                        {c.name || c.login}
                      </a>
                      <p className="truncate text-xs text-faint">
                        @{c.login} - {c.source === 'org' ? 'org member' : 'added manually'}
                        {c.hidden && ' - hidden'}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono">{c.prCount}</td>
                <td className="px-4 py-3 font-mono">{c.orgCount}</td>
                <td className="hidden w-40 px-4 py-3 md:table-cell">{!c.hidden && <Sparkline values={monthlyFor(overview, c.login)} />}</td>
                <td className="px-4 py-3 text-xs whitespace-nowrap text-faint">
                  {c.syncError ? <span className="text-red-300" title={c.syncError}>failed</span> : c.syncedAt ? <span title={formatDateTime(c.syncedAt)}>{timeAgo(c.syncedAt)}</span> : 'never'}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    {!c.hidden && (
                      <button className="rounded-lg p-2 text-faint hover:bg-white/5 hover:text-ink" aria-label={`Sync @${c.login}`} disabled={busy === c._id} onClick={() => act(c._id, () => api(`/contributors/${c._id}/sync`, { method: 'POST' }), `Synced @${c.login}`)}>
                        <RefreshCw className={cn('size-4', busy === c._id && 'animate-spin')} />
                      </button>
                    )}
                    <button
                      className="rounded-lg p-2 text-faint hover:bg-white/5 hover:text-ink"
                      aria-label={c.hidden ? `Show @${c.login}` : `Hide @${c.login}`}
                      onClick={() => act(`h${c._id}`, () => api(`/contributors/${c._id}`, { method: 'PATCH', json: { hidden: !c.hidden } }), c.hidden ? 'Shown on the OSS page' : 'Hidden from the OSS page')}
                    >
                      {c.hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
                    </button>
                    {c.source === 'manual' && (
                      <button
                        className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300"
                        aria-label={`Remove @${c.login}`}
                        onClick={() => confirm(`Stop tracking @${c.login}?`) && act(`d${c._id}`, () => api(`/contributors/${c._id}`, { method: 'DELETE' }), 'Removed')}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-faint">
        Org members are added automatically on each sync (every 12 hours). Hidden members, such as the faculty coordinator, are kept out of the OSS page and are not synced.
      </p>
      {toast.node}
    </>
  );
}

function Kpi({ label, value, text, sub }: { label: string; value?: number; text?: string; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-2xl font-semibold">{text ?? value}</p>
      <p className="text-xs text-faint">{label}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
