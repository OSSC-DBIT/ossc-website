import type { SiteSettings } from './types';

/**
 * Whether applications are actually being accepted right now. Mirrors windowState() in
 * backend/src/lib/application.js: the switch must be on AND any deadline must be in the future.
 * Every page uses this, so the header, home page and form never disagree.
 */
export function recruitmentOpen(r: Pick<SiteSettings['recruitment'], 'open' | 'closesAt'>, now = new Date()) {
  if (!r.open) return false;
  if (!r.closesAt) return true;
  const t = new Date(r.closesAt).getTime();
  return Number.isNaN(t) || t > now.getTime();
}

/** The switch is on but the deadline has passed: closed automatically. */
export function deadlinePassed(r: Pick<SiteSettings['recruitment'], 'open' | 'closesAt'>, now = new Date()) {
  return r.open && Boolean(r.closesAt) && new Date(r.closesAt).getTime() <= now.getTime();
}
