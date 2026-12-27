import type { ContributionsOverview } from '@/lib/types';

const ROWS = 8;
const day = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' });

/** A year of merged pull requests: one column per week, one dot per pull request. */
export function PullRequestDots({ weeks }: { weeks: ContributionsOverview['weekly'] }) {
  if (!weeks.length) return null;
  const max = Math.max(1, ...weeks.map((w) => w.prs));
  const total = weeks.reduce((n, w) => n + w.prs, 0);
  const per = Math.ceil(max / ROWS); // pull requests per dot, 1 until a week has more than ROWS
  const rows = Math.min(ROWS, Math.max(4, Math.ceil(max / per)));
  const months = weeks
    .map((w, i) => ({ i, label: day(w.week, { month: 'short' }), first: i > 0 && w.week.slice(5, 7) !== weeks[i - 1].week.slice(5, 7) }))
    .filter((m) => m.first && m.i < weeks.length - 1);
  return (
    <figure>
      <svg viewBox={`0 0 ${weeks.length} ${rows}`} role="img" aria-label={`${total} pull requests merged in the last ${weeks.length} weeks, at most ${max} in one week`} className="w-full overflow-visible">
        {weeks.map((w, x) => {
          const dots = Math.ceil(w.prs / per);
          return (
            <g key={w.week}>
              <title>{`Week of ${day(w.week, { day: 'numeric', month: 'short' })}: ${w.prs} merged`}</title>
              <rect x={x} y={0} width={1} height={rows} fill="transparent" />
              {dots === 0 && <circle cx={x + 0.5} cy={rows - 0.5} r={0.14} className="fill-line-strong" />}
              {Array.from({ length: dots }, (_, y) => (
                <circle key={y} cx={x + 0.5} cy={rows - 0.5 - y} r={0.42} className={y === dots - 1 ? 'fill-amber' : 'fill-brand'} />
              ))}
            </g>
          );
        })}
      </svg>
      <div aria-hidden="true" className="relative mt-2 h-5 text-xs text-faint">
        {months.map((m, n) => (
          <span key={m.i} className={n % 3 ? 'absolute max-sm:hidden' : 'absolute'} style={{ left: `${(m.i / weeks.length) * 100}%` }}>
            {m.label}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 text-sm text-faint">
        The last 12 months. {per === 1 ? 'Each dot is one merged pull request.' : `Each dot is up to ${per} merged pull requests.`}
      </figcaption>
    </figure>
  );
}
