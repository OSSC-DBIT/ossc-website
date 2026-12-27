import type { ContributionOrg, ContributionsOverview } from '@/lib/types';
import { cn, displayName, formatDate } from '@/lib/utils';

type People = Map<string, { name: string; avatarUrl: string }>;
export const peopleOf = (data: ContributionsOverview): People => new Map(data.contributors.map((c) => [c.login.toLowerCase(), { name: displayName(c.name || c.login), avatarUrl: c.avatarUrl }]));

/** One organization per row: who it is, whose code it accepted, and how many pull requests, in dots. */
export function OrgLedger({ orgs, people }: { orgs: ContributionOrg[]; people: People }) {
  return (
    <ul className="border-t border-border">
      {orgs.map((o) => (
        <li key={o.login} className="border-b border-border">
          <a href={o.url} target="_blank" rel="noreferrer" className="group halftone relative isolate grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 overflow-hidden py-4 transition-[padding] duration-300 [--halftone:var(--elevated)] sm:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:gap-x-6 sm:hover:px-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={o.avatarUrl} alt="" loading="lazy" width={44} height={44} className="size-11 rounded-lg bg-white" />
            <span className="min-w-0">
              <span className="block truncate text-xl font-semibold sm:text-2xl">{o.name}</span>
              <span className="block truncate text-sm text-faint sm:hidden">{o.contributors.map((c) => people.get(c.toLowerCase())?.name ?? c).join(', ')}</span>
            </span>
            <span className="hidden min-w-0 items-center gap-3 text-muted-foreground sm:flex">
              <span className="flex shrink-0 -space-x-2">
                {o.contributors.slice(0, 4).map((c) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={c} src={people.get(c.toLowerCase())?.avatarUrl || `https://github.com/${c}.png?size=56`} alt="" loading="lazy" width={28} height={28} className="size-7 rounded-full ring-2 ring-background" />
                ))}
              </span>
              <span className="truncate text-[15px]">{o.contributors.map((c) => people.get(c.toLowerCase())?.name ?? c).join(', ')}</span>
            </span>
            <span aria-hidden="true" className="hidden flex-wrap gap-[3px] sm:flex">
              {Array.from({ length: Math.min(o.prCount, 40) }, (_, i) => (
                <span key={i} className={cn('size-2 rounded-full', i === Math.min(o.prCount, 40) - 1 ? 'bg-amber' : 'bg-brand')} />
              ))}
            </span>
            <span className="text-right whitespace-nowrap">
              <span className="display text-3xl leading-none tabular-nums">{o.prCount}</span> <span className="text-sm text-muted-foreground">PR{o.prCount === 1 ? '' : 's'}</span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Latest merged pull requests: when, what and where, who. */
export function RecentMerges({ items }: { items: ContributionsOverview['recent'] }) {
  return (
    <ol className="border-t border-border">
      {items.map((p) => (
        <li key={p.url} className="border-b border-border">
          <a href={p.url} target="_blank" rel="noreferrer" className="group grid gap-x-8 gap-y-1 py-4 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:items-baseline">
            <time dateTime={p.mergedAt} className="text-sm whitespace-nowrap text-faint">
              {formatDate(p.mergedAt)}
            </time>
            <span className="min-w-0">
              <span className="block text-lg leading-snug font-semibold [overflow-wrap:anywhere] group-hover:text-brand-strong">{p.title}</span>
              <span className="mt-0.5 block text-sm [overflow-wrap:anywhere] text-faint">
                {p.repo}#{p.number}
              </span>
            </span>
            <span className="text-[15px] text-muted-foreground">{displayName(p.name)}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
