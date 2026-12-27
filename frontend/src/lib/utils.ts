import clsx, { type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** clsx + tailwind-merge, the shadcn convention. */
export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

const TZ = 'Asia/Kolkata';

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ, ...opts });
}

export function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: TZ,
  });
}

export function dateParts(iso: string) {
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString('en-IN', { day: '2-digit', timeZone: TZ }),
    month: d.toLocaleDateString('en-IN', { month: 'short', timeZone: TZ }).toUpperCase(),
    weekday: d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: TZ }),
    time: d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: TZ }),
  };
}

export function isUpcoming(e: { date: string; endDate?: string | null }) {
  const end = e.endDate ? new Date(e.endDate) : new Date(e.date);
  return end.getTime() >= Date.now();
}

export function compact(n: number) {
  return Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** Only allow http(s) and site-relative links in hrefs/srcs coming from the database. */
export function safeHref(url: string | undefined | null): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url) || /^\/(?!\/)/.test(url)) return url;
  return undefined;
}

/** The OSSC Journal, the club's blog (repository OSSC-DBIT/ossc-journal). */
export const BLOG_URL = 'https://blog.ossc-dbit.org.in';

/** "Open source projects" -> "open-source-projects", for page addresses. */
export const slugify = (t: string) =>
  t
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** GitHub names typed in capitals read as shouting: "ASHA RAO K" -> "Asha Rao K". */
export const displayName = (name: string) =>
  /[a-z]/.test(name) || !/[A-Z]{3}/.test(name) ? name : name.replace(/[A-Z]+/g, (w) => w[0] + w.slice(1).toLowerCase());

const TITLE = /^(?:(?:dr|mr|mrs|ms|prof)\.?\s+)+/i;

/** First name for small cards; a name with a title is kept whole ("Dr Asha Rao"). */
export const shortName = (name: string) => (TITLE.test(name) ? name : name.split(' ')[0]);

/** "Dr Asha Rao" -> "AR"; titles are skipped. */
export function initials(name: string) {
  return name
    .replace(TITLE, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export function timeAgo(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
    [Infinity, 'year'],
  ];
  let value = s;
  for (const [size, unit] of units) {
    if (Math.abs(value) < size) return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(-value, unit);
    value = Math.round(value / size);
  }
  return '';
}

export const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Go: '#00ADD8',
  Rust: '#dea584',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  Shell: '#89e051',
  HTML: '#e34c26',
  CSS: '#563d7c',
  Dart: '#00B4AB',
  Kotlin: '#A97BFF',
  Dockerfile: '#384d54',
};
