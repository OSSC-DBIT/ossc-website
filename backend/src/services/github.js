import { config } from '../config.js';
import { kv } from '../lib/kv.js';

// Thin GitHub REST client cached in Redis. A fresh copy lives for GITHUB_CACHE_MINUTES; a
// stale copy is kept for a day and served if GitHub is unreachable or rate-limited, so the
// public OSS page never breaks because of an upstream hiccup.

const API = 'https://api.github.com';
const PREFIX = 'gh:';
const STALE_TTL_SECONDS = 24 * 60 * 60;
let fetchImpl = (...args) => fetch(...args);
// Coalesces concurrent cold-cache requests into one upstream fetch.
const inflight = new Map();

/** Test hook: swap the fetch implementation. */
export function setFetch(fn) {
  fetchImpl = fn;
}

export async function clearGithubCache() {
  await kv.delPrefix(PREFIX);
}

/**
 * GitHub REST call with retries for transient failures (network drops, 5xx, secondary rate
 * limits). Exported for the contributions service.
 */
export async function gh(path, { retries = 3 } = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'ossc-website',
  };
  if (config.github.token) headers.Authorization = `Bearer ${config.github.token}`;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(`${API}${path}`, { headers, signal: AbortSignal.timeout(15_000) });
      // 204: empty repository (contributors endpoint).
      if (res.status === 204) return [];
      if (res.ok) return res.json();
      const err = new Error(`GitHub ${res.status} for ${path}`);
      err.status = res.status;
      // 403/429 with a rate-limit header, or a 5xx, is worth retrying; other 4xx are not.
      const limited = (res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0';
      if (!(res.status >= 500 || res.status === 429 || limited)) throw err;
      lastErr = err;
      const reset = Number(res.headers.get('retry-after')) || 0;
      await sleep(Math.min(reset ? reset * 1000 : 2000 * (attempt + 1), 65_000));
    } catch (err) {
      if (err.status && err.status < 500 && err.status !== 429 && err.status !== 403) throw err;
      lastErr = err;
      if (attempt < retries) await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastErr;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cached(key, loader) {
  const fullKey = `${PREFIX}${key}`;
  const hit = await kv.getJson(fullKey).catch(() => null);
  if (hit && Date.now() - hit.at < config.github.cacheTtlMs) return hit.value;
  if (inflight.has(fullKey)) return inflight.get(fullKey);

  const run = (async () => {
    try {
      const value = await loader();
      await kv.setJson(fullKey, { at: Date.now(), value }, STALE_TTL_SECONDS).catch(() => {});
      return value;
    } catch (err) {
      if (hit) return { ...hit.value, stale: true };
      throw err;
    } finally {
      inflight.delete(fullKey);
    }
  })();
  inflight.set(fullKey, run);
  return run;
}

function mapRepo(r) {
  return {
    name: r.name,
    fullName: r.full_name,
    description: r.description || '',
    url: r.html_url,
    homepage: r.homepage || '',
    language: r.language || '',
    topics: r.topics || [],
    stars: r.stargazers_count || 0,
    forks: r.forks_count || 0,
    openIssues: r.open_issues_count || 0,
    archived: Boolean(r.archived),
    fork: Boolean(r.fork),
    pushedAt: r.pushed_at,
    license: r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id : '',
  };
}

async function listOrgRepos(org) {
  const repos = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await gh(`/orgs/${encodeURIComponent(org)}/repos?type=public&per_page=100&page=${page}&sort=pushed`);
    repos.push(...batch);
    if (batch.length < 100) break;
  }
  // type=public already, but filter again so a private repo can never reach the page.
  return repos.filter((r) => !r.private && (r.visibility ?? 'public') === 'public').map(mapRepo);
}

async function aggregateContributors(org, repos) {
  const targets = repos
    .filter((r) => !r.fork)
    .sort((a, b) => new Date(b.pushedAt) - new Date(a.pushedAt))
    .slice(0, config.github.contributorRepoLimit);

  const byLogin = new Map();
  const results = await Promise.allSettled(
    targets.map((r) => gh(`/repos/${encodeURIComponent(org)}/${encodeURIComponent(r.name)}/contributors?per_page=100`)),
  );
  for (const result of results) {
    if (result.status !== 'fulfilled' || !Array.isArray(result.value)) continue;
    for (const c of result.value) {
      if (!c.login || c.type === 'Bot' || c.login.endsWith('[bot]')) continue;
      const prev = byLogin.get(c.login) || {
        login: c.login,
        avatarUrl: c.avatar_url,
        url: c.html_url,
        contributions: 0,
        repos: 0,
      };
      prev.contributions += c.contributions || 0;
      prev.repos += 1;
      byLogin.set(c.login, prev);
    }
  }
  return [...byLogin.values()].sort((a, b) => b.contributions - a.contributions);
}

/** Org profile, repos and aggregated contributors. */
export async function getOrgOverview() {
  const org = config.github.org;
  return cached(`org:${org}`, async () => {
    const [profile, repos] = await Promise.all([gh(`/orgs/${encodeURIComponent(org)}`), listOrgRepos(org)]);
    const contributors = await aggregateContributors(org, repos);
    const visible = repos.filter((r) => !r.archived);
    return {
      org: {
        login: profile.login,
        name: profile.name || profile.login,
        description: profile.description || '',
        avatarUrl: profile.avatar_url,
        url: profile.html_url,
      },
      repos: visible.sort((a, b) => b.stars - a.stars || new Date(b.pushedAt) - new Date(a.pushedAt)),
      contributors,
      totals: {
        repos: visible.length,
        stars: visible.reduce((s, r) => s + r.stars, 0),
        forks: visible.reduce((s, r) => s + r.forks, 0),
        contributors: contributors.length,
        contributions: contributors.reduce((s, c) => s + c.contributions, 0),
      },
      fetchedAt: new Date().toISOString(),
      authenticated: Boolean(config.github.token),
    };
  });
}

/** Live stats for a single public repo ("owner/name"); null when unavailable or private. */
export async function getRepo(fullName) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) return null;
  try {
    return await cached(`repo:${fullName.toLowerCase()}`, async () => {
      const [owner, name] = fullName.split('/');
      const r = await gh(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`);
      // The token may be able to read private repos; never publish their details.
      if (r.private || r.visibility === 'private' || r.visibility === 'internal') return null;
      return mapRepo(r);
    });
  } catch {
    return null;
  }
}

/** Rate limit status, for the admin dashboard. */
export async function getRateLimit() {
  const data = await gh('/rate_limit');
  return data.resources?.core || data.rate || null;
}
