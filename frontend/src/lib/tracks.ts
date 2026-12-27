import type { ContributionsOverview, RepoInfo, SiteSettings } from './types';
import { slugify } from './utils';

export type TrackKind = 'dsa' | 'oss' | 'ai' | 'web' | 'linux' | 'other';
export type Track = SiteSettings['domains'][number] & { slug: string; kind: TrackKind };

// Tracks are free text in Admin > Site content, so their picture and related work go by keywords.
const KINDS: [TrackKind, RegExp][] = [
  ['dsa', /\b(dsa|algorithms?|competitive|data structures)\b/i],
  ['oss', /\bopen[- ]?source\b/i],
  ['ai', /\b(ai|ml|agents?|machine learning)\b/i],
  ['linux', /\b(linux|systems?|devops|ubuntu)\b/i],
  ['web', /\b(web|apps?|mobile|frontend|backend)\b/i],
];

export const trackKind = (title: string): TrackKind => KINDS.find(([, re]) => re.test(title))?.[0] ?? 'other';

export function getTracks(s: Pick<SiteSettings, 'domains'>): Track[] {
  return s.domains.map((d) => ({ ...d, slug: slugify(d.title), kind: trackKind(d.title) })).filter((t) => t.slug);
}

const REPOS: Partial<Record<TrackKind, RegExp>> = {
  ai: /\b(ai|agents?|vision|mediapipe|llm|forecasting)\b/i,
  web: /\b(website|web|pwa|site|express|nextjs|next\.js|dashboard)\b/i,
  linux: /\b(linux|docker|router|firewall|ci|embedded)\b/i,
};

/** Club repositories whose description or topics fit the track. */
export function trackRepos(kind: TrackKind, repos: RepoInfo[]) {
  const own = repos.filter((r) => !r.fork && !r.archived && r.description);
  if (kind === 'oss') return own;
  const re = REPOS[kind];
  return re ? own.filter((r) => re.test(`${r.description} ${r.topics.join(' ')}`)) : [];
}

/** How the club runs, as described in Site content, for the track it belongs to. */
export const trackHighlights = (track: Track, highlights: SiteSettings['highlights']) =>
  highlights.filter((h) => track.kind !== 'other' && trackKind(h.title) === track.kind);

/** Organizations that accepted members' code, best known first. */
export const byReach = (data: ContributionsOverview | null) =>
  (data?.organizations ?? []).filter((o) => o.type === 'Organization').sort((a, b) => b.followers - a.followers);
