import 'server-only';
import type { ContributionsOverview, EventItem, GithubOverview, Member, Project, SiteSettings } from './types';
import type { CoreMember } from './team';

// Server components talk to the backend over the internal Docker network.
const BASE = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000';

async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${BASE}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    // Backend down: pages render their empty states instead of crashing.
    return null;
  }
}

export async function getSettings(): Promise<SiteSettings | null> {
  return (await get<{ settings: SiteSettings }>('/api/settings'))?.settings ?? null;
}

export async function getEvents(params = ''): Promise<EventItem[]> {
  return (await get<{ items: EventItem[] }>(`/api/events${params}`))?.items ?? [];
}

export async function getEvent(slug: string): Promise<EventItem | null> {
  return (await get<{ item: EventItem }>(`/api/events/${encodeURIComponent(slug)}`))?.item ?? null;
}

export async function getMembers(): Promise<Member[]> {
  return (await get<{ items: Member[] }>('/api/members'))?.items ?? [];
}

export async function getProjects(): Promise<Project[]> {
  return (await get<{ items: Project[] }>('/api/projects'))?.items ?? [];
}

export async function getGithub(): Promise<GithubOverview | null> {
  return get<GithubOverview>('/api/github/overview');
}

export async function getContributions(): Promise<ContributionsOverview | null> {
  return get<ContributionsOverview>('/api/contributions');
}

export async function getCoreMembers(): Promise<CoreMember[]> {
  return (await get<{ items: CoreMember[] }>('/api/contributions/core-members'))?.items ?? [];
}
