'use client';

import { useMemo, useState } from 'react';
import { ArrowUpRight, Building2, ChevronDown, GitMerge, Search, Users } from 'lucide-react';
import type { ContributionOrg, ContributionPerson, ContributionsOverview } from '@/lib/types';
import { cn, compact, displayName, formatDate, timeAgo } from '@/lib/utils';
import { Columns } from '@/components/charts';

type Tab = 'dashboard' | 'organizations' | 'contributors';

const TABS: { id: Tab; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'organizations', label: 'Organizations' },
  { id: 'contributors', label: 'Contributors' },
];

/** Upstream contributions by club members, modelled on pointblank.club/oss. */
export function ContributionsExplorer({ data }: { data: ContributionsOverview }) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const people = data.contributors.filter((c) => c.prCount > 0);
  const notable = data.organizations.filter((o) => o.type === 'Organization').sort((a, b) => b.followers - a.followers).slice(0, 8);

  return (
    <div>
      <div role="tablist" aria-label="Open source views" className="mb-8 flex flex-wrap justify-center gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={cn(
              'rounded-full px-5 py-2 text-[15px] font-medium transition-colors',
              tab === t.id ? 'bg-brand text-white' : 'border border-line bg-surface text-muted-foreground hover:text-ink',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && (
        <div role="tabpanel" id="panel-dashboard" aria-labelledby="tab-dashboard" className="space-y-10">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <BigStat label="Total PRs merged" value={data.totals.prs} icon={GitMerge} />
            <BigStat label="Total orgs" value={data.totals.orgs} icon={Building2} />
            <BigStat label="Total contributors" value={data.totals.contributors} icon={Users} />
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <div>
              <ListHeader title="Top Organizations" onAll={() => setTab('organizations')} />
              <div className="space-y-3">
                {data.organizations.slice(0, 5).map((o) => (
                  <OrgRow key={o.login} org={o} />
                ))}
                {!data.organizations.length && <Empty text="No organizations yet." />}
              </div>
            </div>
            <div>
              <ListHeader title="Top Contributors" onAll={() => setTab('contributors')} />
              <div className="space-y-3">
                {people.slice(0, 5).map((c) => (
                  <PersonRow key={c.login} person={c} />
                ))}
                {!people.length && <Empty text="No contributors yet." />}
              </div>
            </div>
          </div>

          {notable.length > 0 && (
            <section aria-labelledby="notable">
              <h3 id="notable" className="mb-1 text-xl font-semibold">
                Organizations our members have shipped to
              </h3>
              <p className="mb-5 text-sm text-muted-foreground">Open-source organizations where club members have merged pull requests.</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {notable.map((o) => (
                  <a key={o.login} href={o.url} target="_blank" rel="noreferrer" className="card card-hover group flex flex-col items-center p-5 text-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={o.avatarUrl} alt="" loading="lazy" className="size-14 rounded-2xl bg-white ring-1 ring-line" />
                    <p className="mt-3 w-full truncate font-medium group-hover:text-brand">{o.name}</p>
                    <p className="text-xs text-faint">
                      {o.prCount} PR{o.prCount === 1 ? '' : 's'}
                      {o.followers ? ` - ${compact(o.followers)} followers` : ''}
                    </p>
                  </a>
                ))}
              </div>
            </section>
          )}

          {data.monthly.some((m) => m.prs > 0) && (
            <section className="card p-5" aria-labelledby="activity">
              <h3 id="activity" className="text-sm font-semibold">
                Merged PRs per month
              </h3>
              <p className="mb-4 text-xs text-faint">Last 12 months, all members</p>
              <Columns
                title="Merged pull requests per month"
                data={data.monthly.map((m) => ({ label: new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }), value: m.prs }))}
                labelEvery={1}
              />
            </section>
          )}
        </div>
      )}

      {tab === 'organizations' && (
        <div role="tabpanel" id="panel-organizations" aria-labelledby="tab-organizations">
          <Searchable
            items={data.organizations}
            placeholder="Search organizations"
            keyOf={(o) => o.login}
            match={(o, q) => o.login.toLowerCase().includes(q) || o.name.toLowerCase().includes(q)}
            render={(o) => <OrgRow org={o} />}
            empty="No organizations yet"
          />
        </div>
      )}

      {tab === 'contributors' && (
        <div role="tabpanel" id="panel-contributors" aria-labelledby="tab-contributors">
          <Searchable
            items={people}
            placeholder="Search contributors"
            keyOf={(c) => c.login}
            match={(c, q) => c.login.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.organizations.some((o) => o.owner.toLowerCase().includes(q))}
            render={(c) => <PersonRow person={c} expandable />}
            empty="No contributors yet"
          />
        </div>
      )}

      {data.syncedAt && <p className="mt-8 text-center text-xs text-faint">Updated {timeAgo(data.syncedAt)} from GitHub.</p>}
    </div>
  );
}

function BigStat({ label, value, icon: Icon }: { label: string; value: number; icon: React.ElementType }) {
  return (
    <div className="card relative overflow-hidden p-6">
      <div className="pointer-events-none absolute -top-10 -right-10 size-32 rounded-full bg-brand/10 blur-2xl" aria-hidden="true" />
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-5xl font-semibold tracking-tight text-gradient">{value}</p>
        </div>
        <Icon className="size-7 text-brand" aria-hidden="true" />
      </div>
    </div>
  );
}

function ListHeader({ title, onAll }: { title: string; onAll: () => void }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h3 className="text-xl font-semibold">{title}</h3>
      <button onClick={onAll} className="btn-ghost px-3 py-1.5 text-xs">
        View all
      </button>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="card p-6 text-center text-sm text-muted-foreground">{text}</p>;
}

function OrgRow({ org }: { org: ContributionOrg }) {
  return (
    <a href={org.url} target="_blank" rel="noreferrer" className="card card-hover group flex items-center gap-4 p-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={org.avatarUrl} alt="" loading="lazy" className="size-12 shrink-0 rounded-xl bg-white ring-1 ring-line" />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-semibold group-hover:text-brand">
          <span className="truncate">{org.name}</span>
          <ArrowUpRight className="size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
        </p>
        <p className="truncate text-xs text-faint">{org.description || `github.com/${org.login}`}</p>
        <p className="mt-1 text-xs">
          <span className="font-semibold text-brand">{org.prCount} PRs</span>
          <span className="text-faint">
            {' '}
            - {org.contributorCount} contributor{org.contributorCount === 1 ? '' : 's'} - {org.repoCount} repo{org.repoCount === 1 ? '' : 's'}
          </span>
        </p>
      </div>
    </a>
  );
}

function PersonRow({ person, expandable = false }: { person: ContributionPerson; expandable?: boolean }) {
  const [open, setOpen] = useState(false);
  const head = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={person.avatarUrl} alt="" loading="lazy" className="size-12 shrink-0 rounded-xl ring-1 ring-line" />
      <div className="min-w-0 flex-1 text-left">
        <p className="truncate font-semibold">{displayName(person.name)}</p>
        <p className="truncate text-xs text-faint">@{person.login}</p>
        <p className="mt-1 text-xs">
          <span className="font-semibold text-brand">{person.prCount} PRs</span>
          <span className="text-faint">
            {' '}
            - {person.orgCount} org{person.orgCount === 1 ? '' : 's'}
          </span>
        </p>
      </div>
    </>
  );
  if (!expandable) {
    return (
      <a href={`https://github.com/${person.login}`} target="_blank" rel="noreferrer" className="card card-hover flex items-center gap-4 p-4">
        {head}
      </a>
    );
  }
  return (
    <div className="card">
      <button className="flex w-full items-center gap-4 p-4" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {head}
        <ChevronDown className={cn('size-4 shrink-0 text-faint transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="space-y-4 border-t border-line p-4 text-sm">
          <div className="flex flex-wrap gap-1.5">
            {person.organizations.map((o) => (
              <a key={o.owner} href={`https://github.com/${o.owner}`} target="_blank" rel="noreferrer" className="chip hover:text-ink">
                {o.owner} <span className="text-brand">{o.prCount}</span>
              </a>
            ))}
          </div>
          <ul className="space-y-2">
            {person.recent.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer" className="group flex items-start gap-2">
                  <GitMerge className="mt-0.5 size-3.5 shrink-0 text-purple-400" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block truncate group-hover:text-brand">{p.title}</span>
                    <span className="block text-xs text-faint">
                      {p.repo}#{p.number} - merged {formatDate(p.mergedAt)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <a href={`https://github.com/pulls?q=${encodeURIComponent(`is:pr is:merged author:${person.login}`)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand">
            All merged PRs on GitHub <ArrowUpRight className="size-3" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );
}

function Searchable<T>({ items, placeholder, keyOf, match, render, empty }: { items: T[]; placeholder: string; keyOf: (t: T) => string; match: (t: T, q: string) => boolean; render: (t: T) => React.ReactNode; empty: string }) {
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(20);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? items.filter((i) => match(i, needle)) : items;
  }, [items, q, match]);
  return (
    <div>
      <div className="relative mx-auto mb-6 max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
        <input className="input rounded-full pl-10" placeholder={placeholder} aria-label={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {filtered.length ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.slice(0, limit).map((i) => (
            <div key={keyOf(i)}>{render(i)}</div>
          ))}
        </div>
      ) : (
        <Empty text={q ? 'Nothing matches.' : empty} />
      )}
      {filtered.length > limit && (
        <div className="mt-8 flex justify-center">
          <button className="btn-ghost" onClick={() => setLimit((l) => l + 20)}>
            Load more
          </button>
        </div>
      )}
    </div>
  );
}
