import type { Member, MemberGroup } from './types';
import { displayName } from './utils';

/** A core member from the GitHub org (GET /api/contributions/core-members). */
export interface CoreMember {
  login: string;
  name: string;
  avatarUrl: string;
  prCount: number;
  orgCount: number;
}

export type TeamMember = Member & { prCount?: number; orgCount?: number };

/**
 * Builds the team list from two sources:
 * - Members added in Admin > Members (role, photo, bio, LinkedIn, group), and
 * - core members read automatically from the GitHub org.
 * A GitHub org member who also has an admin entry (same GitHub username) appears once, with the
 * admin's details and group; otherwise they are listed under Core members.
 */
export function buildTeam(members: Member[], core: CoreMember[]): Record<MemberGroup, TeamMember[]> {
  const byLogin = new Map(core.map((c) => [c.login.toLowerCase(), c]));
  const used = new Set<string>();
  const groups: Record<MemberGroup, TeamMember[]> = { faculty: [], core: [], mentor: [], member: [], alumni: [] };

  for (const m of members) {
    const gh = m.github ? byLogin.get(m.github.toLowerCase()) : undefined;
    if (gh) used.add(gh.login.toLowerCase());
    groups[m.group].push({
      ...m,
      // Entries imported from GitHub carry the username as name; show the person's real name instead.
      name: displayName(gh?.name && m.name.toLowerCase() === m.github.toLowerCase() ? gh.name : m.name),
      avatar: m.avatar || gh?.avatarUrl || '',
      prCount: gh?.prCount,
      orgCount: gh?.orgCount,
    });
  }

  for (const c of core) {
    if (used.has(c.login.toLowerCase())) continue;
    groups.core.push({
      _id: `gh-${c.login}`,
      name: displayName(c.name || c.login),
      role: 'Core member',
      group: 'core',
      domain: '',
      batch: '',
      bio: '',
      avatar: c.avatarUrl,
      github: c.login,
      linkedin: '',
      website: '',
      order: 1000,
      published: true,
      prCount: c.prCount,
      orgCount: c.orgCount,
    });
  }

  // Admin order first, then most upstream contributions, then name.
  for (const list of Object.values(groups)) {
    list.sort((a, b) => a.order - b.order || (b.prCount ?? 0) - (a.prCount ?? 0) || a.name.localeCompare(b.name));
  }
  return groups;
}
