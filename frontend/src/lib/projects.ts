import type { Project } from './types';
import { safeHref } from './utils';

// Logos taken from the projects' own repositories, by repository name. An image set in
// Admin > Projects is used first. Projects without a logo show their name instead.
const LOGOS: Record<string, string> = {
  openqz: '/projects/openqz.svg',
  pcms: '/projects/pcms.svg',
};

export function projectLogo(p: Pick<Project, 'image' | 'repo' | 'name'>): string | undefined {
  const repo = (p.repo.split('/').pop() || p.name).toLowerCase();
  return safeHref(p.image) || (Object.hasOwn(LOGOS, repo) ? LOGOS[repo] : undefined);
}
