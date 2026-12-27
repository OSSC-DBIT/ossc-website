import { GitMerge } from 'lucide-react';
import type { ContributionsOverview } from '@/lib/types';
import { displayName } from '@/lib/utils';

const LEVELS = ['bg-white/[0.04]', 'bg-[#e95420]/30', 'bg-[#e95420]/55', 'bg-[#e95420]/80', 'bg-[#ff6a33]'];

function level(n: number, max: number) {
  if (!n) return 0;
  return Math.min(4, Math.max(1, Math.ceil((n / Math.max(1, max)) * 4)));
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * The hero's centrepiece: a year of members' merged pull requests as a GitHub-style activity
 * strip, with the latest merges underneath. Real data from /api/contributions.
 */
export function ActivityPanel({ data }: { data: ContributionsOverview }) {
  const weeks = data.weekly ?? [];
  const max = Math.max(0, ...weeks.map((w) => w.prs));
  const total = weeks.reduce((s, w) => s + w.prs, 0);
  const recent = (data.recent ?? []).slice(0, 4);
  const orgAvatar = new Map(data.organizations.map((o) => [o.login.toLowerCase(), o.avatarUrl]));
  // Month labels at the first week of each month.
  const labels = weeks.map((w, i) => {
    const d = new Date(`${w.week}T00:00:00Z`);
    const prev = i ? new Date(`${weeks[i - 1].week}T00:00:00Z`) : null;
    // Skip a label in the first two weeks so it never collides with the next month's label.
    return i > 1 && (!prev || prev.getUTCMonth() !== d.getUTCMonth()) ? d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }) : '';
  });

  return (
    <figure className="relative mx-auto w-full max-w-4xl rounded-3xl border border-white/10 bg-[#1b0c19]/90 p-2 shadow-[0_40px_120px_-40px_rgba(233,84,32,0.45)]">
      <div className="rounded-[1.25rem] border border-white/[0.06] bg-background/80 p-5 text-left sm:p-7">
        <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="text-[15px] font-medium text-foreground">
            {total} pull request{total === 1 ? '' : 's'} merged by members in the last year
          </p>
          <p className="text-sm text-faint">
            across {data.totals.orgs} open-source organization{data.totals.orgs === 1 ? '' : 's'}
          </p>
        </figcaption>

        {/* Heatmap: one column per week. Scrolls sideways on narrow screens. */}
        <div className="mt-5 overflow-x-auto pb-1 [scrollbar-width:none]">
          <div className="min-w-[640px]">
            <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }} role="img" aria-label={`Weekly merged pull requests over the last year, peak ${max} in one week`}>
              {weeks.map((w, i) => (
                <div key={w.week} title={`Week of ${shortDate(w.week)}: ${w.prs} merged`} className={`aspect-square rounded-[3px] ${LEVELS[level(w.prs, max)]} animate-[blur-in_0.5s_ease-out_both]`} style={{ animationDelay: `${600 + i * 12}ms` }} />
              ))}
            </div>
            <div className="mt-2 grid grid-flow-col gap-[3px] text-[11px] text-faint" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }} aria-hidden="true">
              {labels.map((l, i) => (
                <span key={i} className="overflow-visible whitespace-nowrap">
                  {l}
                </span>
              ))}
            </div>
          </div>
        </div>

        {recent.length > 0 && (
          <ul className="mt-6 divide-y divide-border border-t border-border">
            {recent.map((p) => (
              <li key={p.url}>
                <a href={p.url} target="_blank" rel="noreferrer" className="group flex items-center gap-3 py-3">
                  <GitMerge className="size-4 shrink-0 text-[#c084fc]" aria-hidden="true" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={orgAvatar.get(p.owner.toLowerCase()) || `https://github.com/${p.owner}.png?size=48`} alt="" className="size-6 shrink-0 rounded-md bg-white" loading="lazy" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-foreground group-hover:text-brand">{p.title}</span>
                    <span className="block truncate text-xs text-faint">
                      {p.repo} by {displayName(p.name)}
                    </span>
                  </span>
                  <span className="hidden shrink-0 text-xs text-faint sm:block">{shortDate(p.mergedAt)}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </figure>
  );
}
