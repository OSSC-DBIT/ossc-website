import { config } from '../config.js';
import { Contributor } from '../models/Contributor.js';
import { Member } from '../models/Member.js';
import { kv } from '../lib/kv.js';
import { gh } from './github.js';

// Upstream contributions of club members, in the style of pointblank.club/oss:
// every merged pull request a member authored in a repository owned by a GitHub organization.
// PRs to personal accounts' repositories are not counted.
//
// Members come from the GitHub org's member list (needs a GITHUB_TOKEN that can read the org,
// because membership is usually private) minus GITHUB_EXCLUDE_MEMBERS, plus any added by an admin.
// Pull requests come from the search API: `type:pr is:merged author:<login> -user:<login>`.
// The club's own org and members' personal repos are left out, so the page shows work for
// other organisations. Results are stored in MongoDB; the public page never calls GitHub.

const SEARCH_PAGE = 100;
const SEARCH_MAX = 1000; // GitHub caps search results at 1000
const ORG_META_TTL = 7 * 24 * 60 * 60;
const LOCK_KEY = 'contrib:sync-lock';

/** Logins (lower-case) of everyone tracked, used to drop PRs into other members' personal repos. */
async function memberLogins() {
  const all = await Contributor.find({}, { loginLower: 1 }).lean();
  return new Set(all.map((c) => c.loginLower));
}

/** Org member list (private memberships included when the token can read the org). */
export async function fetchOrgMembers(org = config.github.org) {
  const members = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await gh(`/orgs/${encodeURIComponent(org)}/members?per_page=100&page=${page}`);
    members.push(...batch);
    if (batch.length < 100) break;
  }
  return members.filter((m) => m.type === 'User');
}

/** Adds org members as contributors; never removes anyone. Excluded logins are stored hidden. */
export async function seedFromOrg() {
  const members = await fetchOrgMembers();
  let added = 0;
  for (const m of members) {
    const lower = m.login.toLowerCase();
    const res = await Contributor.updateOne(
      { loginLower: lower },
      {
        $setOnInsert: {
          login: m.login,
          loginLower: lower,
          avatarUrl: m.avatar_url || '',
          source: 'org',
          hidden: config.github.excludeMembers.includes(lower),
        },
      },
      { upsert: true },
    );
    if (res.upsertedCount) added++;
  }
  return { members: members.length, added };
}

/** All merged PRs by `login` in public repositories it does not own (paginated, max 1000). */
async function searchMergedPrs(login) {
  // `is:public`: the token may be able to see private repos; those are never fetched or shown.
  const q = encodeURIComponent(`type:pr is:merged is:public author:${login} -user:${login}`);
  const items = [];
  for (let page = 1; page * SEARCH_PAGE <= SEARCH_MAX; page++) {
    const res = await gh(`/search/issues?q=${q}&per_page=${SEARCH_PAGE}&page=${page}&sort=updated&order=desc`);
    items.push(...(res.items || []));
    if (!res.items || res.items.length < SEARCH_PAGE || items.length >= res.total_count) break;
  }
  return items;
}

function toPr(item) {
  // repository_url: https://api.github.com/repos/<owner>/<name>
  const [, owner, name] = new URL(item.repository_url).pathname.split('/').filter(Boolean).slice(0, 3);
  return {
    repo: `${owner}/${name}`,
    owner,
    number: item.number,
    title: String(item.title || '').slice(0, 300),
    url: item.html_url,
    mergedAt: item.pull_request?.merged_at ? new Date(item.pull_request.merged_at) : new Date(item.closed_at || item.updated_at),
  };
}

/** Keep PRs to external organisations: not the club org, not another member's personal repos. */
export function filterExternal(prs, members, clubOrg = config.github.org) {
  const club = clubOrg.toLowerCase();
  return prs.filter((p) => {
    const owner = p.owner.toLowerCase();
    return owner !== club && !members.has(owner);
  });
}

/**
 * Account type for a repo owner ("Organization" or "User"), cached in Redis with the rest of the
 * owner metadata. Unknown (lookup failed) counts as not an organization, so the page never shows
 * a personal account as an org; the next sync retries.
 */
async function ownerType(owner) {
  const key = `contrib:owner:${owner.toLowerCase()}`;
  const hit = await kv.getJson(key).catch(() => null);
  if (hit?.type) return hit.type;
  try {
    const u = await gh(`/users/${encodeURIComponent(owner)}`, { retries: 2 });
    const meta = { login: u.login, name: u.name || u.login, avatarUrl: u.avatar_url, type: u.type, description: u.bio || u.description || '', url: u.html_url, followers: u.followers || 0 };
    await kv.setJson(key, meta, ORG_META_TTL);
    return meta.type;
  } catch {
    return null;
  }
}

/** Keep PRs whose repository belongs to a GitHub organization (not a personal account). */
async function onlyOrganizations(prs) {
  const owners = [...new Set(prs.map((p) => p.owner))];
  const types = new Map();
  for (const o of owners) types.set(o, await ownerType(o));
  return prs.filter((p) => types.get(p.owner) === 'Organization');
}

export async function syncContributor(contributor, members) {
  try {
    const [profile, items] = await Promise.all([
      gh(`/users/${encodeURIComponent(contributor.login)}`).catch(() => null),
      searchMergedPrs(contributor.login),
    ]);
    const prs = await onlyOrganizations(filterExternal(items.map(toPr), members));
    // Anonymous search cannot see every PR (for one member: 70 anonymous vs 105 authenticated),
    // so without a token, only ever add to what is stored, never shrink it.
    if (!config.github.token && prs.length < contributor.prCount) {
      contributor.syncedAt = new Date();
      contributor.syncError = '';
      await contributor.save();
      return contributor;
    }
    contributor.prs = prs.sort((a, b) => b.mergedAt - a.mergedAt);
    contributor.prCount = prs.length;
    contributor.orgCount = new Set(prs.map((p) => p.owner.toLowerCase())).size;
    if (profile) {
      contributor.name = profile.name || contributor.name;
      contributor.avatarUrl = profile.avatar_url || contributor.avatarUrl;
      if (profile.login && profile.login !== contributor.login) contributor.login = profile.login;
    }
    contributor.syncedAt = new Date();
    contributor.syncError = '';
  } catch (err) {
    contributor.syncError = err.message.slice(0, 300);
  }
  await contributor.save();
  return contributor;
}

/**
 * Creates an editable Admin > Members entry (group "core") for every org member who does not have
 * one yet, so the team page is managed from one place. Each person is imported once: if an admin
 * deletes the entry, it is not recreated on the next sync.
 */
export async function importCoreMembers() {
  const excluded = config.github.excludeMembers;
  const candidates = await Contributor.find({ source: 'org', memberImported: { $ne: true }, loginLower: { $nin: excluded } });
  let created = 0;
  for (const c of candidates) {
    const exists = await Member.exists({ github: new RegExp(`^${c.login.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
    if (!exists) {
      const last = await Member.findOne({ group: 'core' }).sort({ order: -1 }).lean();
      await Member.create({ name: c.name || c.login, role: 'Core member', group: 'core', github: c.login, order: (last?.order ?? 0) + 1, published: true });
      created++;
    }
    c.memberImported = true;
    await c.save();
  }
  return { created };
}
/**
 * Full sync: seed from the org (when the token allows), then refresh every visible contributor.
 * One sync at a time across processes (Redis lock). Search allows 30 requests/minute, so
 * members are processed sequentially with a short pause.
 */
export async function syncAll({ pauseMs = 2500, allowAnonymous = false } = {}) {
  // Without a token: no org member list (memberships are private), 10 searches/minute, and
  // search results that miss PRs. Refuse unless explicitly forced.
  if (!config.github.token && !allowAnonymous) {
    return { skipped: true, reason: 'GITHUB_TOKEN is not set. Add a token with read:org to sync contributions.' };
  }
  const locked = await kv.get(LOCK_KEY);
  if (locked) return { skipped: true, reason: 'A sync is already running' };
  await kv.set(LOCK_KEY, String(Date.now()), 30 * 60);
  const started = Date.now();
  try {
    let seeded = null;
    try {
      seeded = await seedFromOrg();
      seeded.membersCreated = (await importCoreMembers()).created;
    } catch (err) {
      seeded = { error: err.message };
    }
    const members = await memberLogins();
    const list = await Contributor.find({ hidden: false });
    let ok = 0;
    const failed = [];
    for (const c of list) {
      await syncContributor(c, members);
      if (c.syncError) failed.push({ login: c.login, error: c.syncError });
      else ok++;
      if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
    }
    await refreshOrgMeta();
    const summary = { seeded, synced: ok, failed, ms: Date.now() - started, at: new Date().toISOString() };
    await kv.setJson('contrib:last-sync', summary);
    return summary;
  } finally {
    await kv.del(LOCK_KEY);
  }
}

/** Avatar / description / type for each external org, cached in Redis for a week. */
async function refreshOrgMeta() {
  const owners = await Contributor.distinct('prs.owner', { hidden: false });
  for (const owner of owners) {
    const key = `contrib:owner:${owner.toLowerCase()}`;
    if (await kv.get(key)) continue;
    try {
      const u = await gh(`/users/${encodeURIComponent(owner)}`, { retries: 1 });
      await kv.setJson(key, { login: u.login, name: u.name || u.login, avatarUrl: u.avatar_url, type: u.type, description: u.bio || '', url: u.html_url, followers: u.followers || 0 }, ORG_META_TTL);
    } catch {
      /* fall back to the owner login only */
    }
  }
}

async function ownerMeta(owner) {
  return (await kv.getJson(`contrib:owner:${owner.toLowerCase()}`).catch(() => null)) || {
    login: owner,
    name: owner,
    avatarUrl: `https://github.com/${owner}.png?size=80`,
    type: 'Organization',
    description: '',
    url: `https://github.com/${owner}`,
    followers: 0,
  };
}

/**
 * Public aggregate for the OSS page: totals, organisations (ranked by merged PRs) and
 * contributors (ranked by merged PRs). Built from MongoDB only.
 */
export async function contributionsOverview() {
  const loaded = await Contributor.find({ hidden: false }).lean();
  // Defence in depth: data stored by an older sync may still contain PRs to personal accounts.
  // Only owners known to be GitHub Organizations are shown, whatever is in the database.
  const ownerTypes = new Map();
  for (const owner of new Set(loaded.flatMap((c) => c.prs.map((p) => p.owner)))) {
    const meta = await kv.getJson(`contrib:owner:${owner.toLowerCase()}`).catch(() => null);
    ownerTypes.set(owner, meta?.type ?? null);
  }
  const people = loaded.map((c) => {
    const prs = c.prs.filter((p) => ownerTypes.get(p.owner) === 'Organization');
    return { ...c, prs, prCount: prs.length, orgCount: new Set(prs.map((p) => p.owner.toLowerCase())).size };
  });
  const orgs = new Map();
  const contributors = people
    .map((c) => {
      const byOrg = new Map();
      for (const pr of c.prs) {
        const key = pr.owner.toLowerCase();
        byOrg.set(key, { owner: pr.owner, count: (byOrg.get(key)?.count || 0) + 1 });
        const o = orgs.get(key) || { owner: pr.owner, prCount: 0, contributors: new Set(), repos: new Set(), lastMergedAt: null };
        o.prCount++;
        o.contributors.add(c.login);
        o.repos.add(pr.repo);
        if (!o.lastMergedAt || pr.mergedAt > o.lastMergedAt) o.lastMergedAt = pr.mergedAt;
        orgs.set(key, o);
      }
      return {
        login: c.login,
        name: c.name || c.login,
        avatarUrl: c.avatarUrl || `https://github.com/${c.login}.png?size=96`,
        prCount: c.prCount,
        orgCount: c.orgCount,
        organizations: [...byOrg.values()].sort((a, b) => b.count - a.count).map((o) => ({ owner: o.owner, prCount: o.count })),
        recent: c.prs.slice(0, 5),
        syncedAt: c.syncedAt,
      };
    })
    .sort((a, b) => b.prCount - a.prCount || a.login.localeCompare(b.login));

  const organizations = await Promise.all(
    [...orgs.values()]
      .sort((a, b) => b.prCount - a.prCount || b.contributors.size - a.contributors.size)
      .map(async (o) => {
        const meta = await ownerMeta(o.owner);
        return {
          login: meta.login || o.owner,
          name: meta.name || o.owner,
          avatarUrl: meta.avatarUrl,
          url: meta.url,
          description: meta.description,
          type: meta.type,
          followers: meta.followers,
          prCount: o.prCount,
          contributorCount: o.contributors.size,
          contributors: [...o.contributors],
          repoCount: o.repos.size,
          lastMergedAt: o.lastMergedAt,
        };
      }),
  );

  // Monthly merged PRs over the last 12 months, for charts.
  const now = new Date();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));
    return { month: d.toISOString().slice(0, 7), prs: 0 };
  });
  const idx = new Map(months.map((m, i) => [m.month, i]));
  for (const c of people) for (const pr of c.prs) {
    const i = idx.get(new Date(pr.mergedAt).toISOString().slice(0, 7));
    if (i !== undefined) months[i].prs++;
  }
  // Per-member monthly series over the same 12 months (for admin sparklines).
  for (const person of contributors) {
    const raw = people.find((p) => p.login === person.login);
    const series = months.map(() => 0);
    for (const pr of raw?.prs ?? []) {
      const i = idx.get(new Date(pr.mergedAt).toISOString().slice(0, 7));
      if (i !== undefined) series[i]++;
    }
    person.monthly = series;
  }

  // Merged PRs per week for the last 52 weeks (Monday-based, UTC), for the activity heatmap.
  const weekStart = (d) => {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
    return x;
  };
  const thisWeek = weekStart(now);
  const weeks = Array.from({ length: 52 }, (_, i) => {
    const d = new Date(thisWeek);
    d.setUTCDate(d.getUTCDate() - (51 - i) * 7);
    return { week: d.toISOString().slice(0, 10), prs: 0 };
  });
  const wIdx = new Map(weeks.map((w, i) => [w.week, i]));
  for (const c of people) for (const pr of c.prs) {
    const i = wIdx.get(weekStart(new Date(pr.mergedAt)).toISOString().slice(0, 10));
    if (i !== undefined) weeks[i].prs++;
  }

  // Latest merged PRs across everyone (public data only; personal-account repos already removed).
  const recent = people
    .flatMap((c) => c.prs.map((p) => ({ ...p, login: c.login, name: c.name || c.login, avatarUrl: c.avatarUrl || `https://github.com/${c.login}.png?size=64` })))
    .sort((a, b) => new Date(b.mergedAt) - new Date(a.mergedAt))
    .slice(0, 8);

  const synced = people.map((c) => c.syncedAt).filter(Boolean).sort((a, b) => b - a)[0] || null;
  return {
    totals: {
      prs: contributors.reduce((s, c) => s + c.prCount, 0),
      orgs: organizations.length,
      contributors: contributors.filter((c) => c.prCount > 0).length,
      members: contributors.length,
    },
    organizations,
    contributors,
    monthly: months,
    weekly: weeks,
    recent,
    syncedAt: synced,
  };
}

let timer = null;
/** Background refresh every CONTRIBUTIONS_SYNC_HOURS (first run 1 minute after start). */
export function scheduleSync() {
  const hours = config.github.contributionsSyncHours;
  if (!hours || timer || config.isTest) return;
  if (!config.github.token) {
    console.warn('[ossc] Contributions sync is off: set GITHUB_TOKEN (with read:org) to enable it.');
    return;
  }
  const run = () => syncAll().catch((err) => console.error('[ossc] contributions sync failed:', err.message));
  setTimeout(run, 60_000).unref();
  timer = setInterval(run, hours * 60 * 60 * 1000);
  timer.unref();
}
