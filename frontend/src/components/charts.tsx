// Small dependency-free SVG charts for the admin panel and OSS page.
// Every chart has a text alternative (aria-label + a visually hidden table) for screen readers.

import { cn } from '@/lib/utils';

export const CHART_COLORS = ['#fb923c', '#a855f7', '#22d3ee', '#4ade80', '#f472b6', '#facc15', '#60a5fa', '#f87171', '#2dd4bf', '#c084fc'];

export interface Datum {
  label: string;
  value: number;
  color?: string;
  href?: string;
}

function SrTable({ title, data }: { title: string; data: Datum[] }) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      <tbody>
        {data.map((d) => (
          <tr key={d.label}>
            <th scope="row">{d.label}</th>
            <td>{d.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ChartCard({ title, subtitle, children, className, action }: { title: string; subtitle?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={cn('card p-5', className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-faint">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Horizontal bars, good for rankings and categories with long labels. */
export function BarList({ data, title, max, format = String, onSelect }: { data: Datum[]; title: string; max?: number; format?: (n: number) => string; onSelect?: (d: Datum) => void }) {
  const top = max ?? Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="py-6 text-center text-sm text-faint">No data yet</p>;
  return (
    <div>
      <ul className="space-y-2.5" aria-hidden="true">
        {data.map((d, i) => {
          const pct = Math.max(2, (d.value / top) * 100);
          const color = d.color ?? CHART_COLORS[i % CHART_COLORS.length];
          const Row = onSelect ? 'button' : 'div';
          return (
            <li key={d.label}>
              <Row
                {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(d), tabIndex: -1 } : {})}
                className={cn('block w-full text-left', onSelect && 'group')}
              >
                <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                  <span className={cn('truncate text-muted-foreground', onSelect && 'group-hover:text-ink')}>{d.label}</span>
                  <span className="shrink-0 font-mono text-ink">{format(d.value)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/[0.04]">
                  <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: color }} />
                </div>
              </Row>
            </li>
          );
        })}
      </ul>
      <SrTable title={title} data={data} />
    </div>
  );
}

/** Donut with a legend. */
export function Donut({ data, title, center, size = 150 }: { data: Datum[]; title: string; center?: { value: string; label: string }; size?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${title}: ${data.map((d) => `${d.label} ${d.value}`).join(', ')}`} className="shrink-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="12" />
        {total > 0 &&
          data.map((d, i) => {
            const len = (d.value / total) * c;
            const el = (
              <circle
                key={d.label}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={d.color ?? CHART_COLORS[i % CHART_COLORS.length]}
                strokeWidth="12"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
              />
            );
            offset += len;
            return el;
          })}
        {center && (
          <g className="rotate-90" style={{ transformOrigin: '50px 50px' }}>
            <text x="50" y="49" textAnchor="middle" className="fill-ink" fontSize="16" fontWeight="600">
              {center.value}
            </text>
            <text x="50" y="62" textAnchor="middle" className="fill-faint" fontSize="7">
              {center.label}
            </text>
          </g>
        )}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-xs" aria-hidden="true">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: d.color ?? CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="flex-1 truncate text-muted-foreground">{d.label}</span>
            <span className="font-mono text-ink">{d.value}</span>
            <span className="w-10 text-right text-faint">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Vertical columns over time (days or months). Labels are thinned to avoid overlap. */
export function Columns({ data, title, height = 140, labelEvery }: { data: Datum[]; title: string; height?: number; labelEvery?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = labelEvery ?? Math.max(1, Math.ceil(data.length / 8));
  const w = 100 / Math.max(1, data.length);
  return (
    <div>
      <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} role="img" aria-label={`${title}. Peak ${max}.`}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2="100" y1={height * f} y2={height * f} stroke="rgba(255,255,255,0.05)" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />
        ))}
        {data.map((d, i) => {
          const h = (d.value / max) * (height - 4);
          return (
            <rect key={d.label} x={i * w + w * 0.15} y={height - h} width={w * 0.7} height={Math.max(h, d.value ? 1 : 0)} rx="0.6" fill={d.color ?? CHART_COLORS[0]} opacity={d.value ? 0.9 : 0.15}>
              <title>{`${d.label}: ${d.value}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="mt-1.5 flex text-[10px] text-faint" aria-hidden="true">
        {data.map((d, i) => (
          <span key={d.label} className="flex-1 truncate text-center">
            {i % step === 0 ? d.label : ''}
          </span>
        ))}
      </div>
      <SrTable title={title} data={data} />
    </div>
  );
}

/** One stacked horizontal bar per row, e.g. status breakdown per academic year. */
export function StackedBars({ rows, keys, title }: { rows: { label: string; values: Record<string, number> }[]; keys: { key: string; label: string; color: string }[]; title: string }) {
  const max = Math.max(1, ...rows.map((r) => keys.reduce((s, k) => s + (r.values[k.key] || 0), 0)));
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-3 text-xs text-muted-foreground" aria-hidden="true">
        {keys.map((k) => (
          <span key={k.key} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: k.color }} /> {k.label}
          </span>
        ))}
      </div>
      <ul className="space-y-2.5" aria-hidden="true">
        {rows.map((r) => {
          const total = keys.reduce((s, k) => s + (r.values[k.key] || 0), 0);
          return (
            <li key={r.label} className="flex items-center gap-3 text-xs">
              <span className="w-14 shrink-0 text-muted-foreground">{r.label}</span>
              <div className="flex h-3 flex-1 overflow-hidden rounded-full bg-white/[0.04]" style={{ maxWidth: `${(total / max) * 100}%` }}>
                {keys.map((k) =>
                  r.values[k.key] ? <div key={k.key} style={{ width: `${(r.values[k.key] / total) * 100}%`, background: k.color }} title={`${k.label}: ${r.values[k.key]}`} /> : null,
                )}
              </div>
              <span className="w-8 shrink-0 text-right font-mono text-ink">{total}</span>
            </li>
          );
        })}
      </ul>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>Row</th>
            {keys.map((k) => (
              <th key={k.key}>{k.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              {keys.map((k) => (
                <td key={k.key}>{r.values[k.key] || 0}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tiny inline trend line. */
export function Sparkline({ values, className, color = CHART_COLORS[0] }: { values: number[]; className?: string; color?: string }) {
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${30 - (v / max) * 28}`).join(' ');
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className={cn('h-8 w-full', className)} aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}
