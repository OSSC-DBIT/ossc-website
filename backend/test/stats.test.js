import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { adminAgent, app, applicant, mockProviders, oauthConnect, request } from './helpers.js';
import { DEFAULT_SETTINGS, Settings } from '../src/models/Settings.js';
import { Contributor } from '../src/models/Contributor.js';
import { setFetch } from '../src/services/github.js';
import { contributionsOverview, filterExternal, syncAll } from '../src/services/contributions.js';
import { config } from '../src/config.js';
import { resetMemoryStore } from '../src/lib/kv.js';

const FORM = {
  consent: true, fullName: 'Asha Rao', year: '1st', section: 'A', course: 'CSE', usn: 'REG2026001',
  phone: '9876543210', languages: ['C', 'Python'], about: 'I want to learn Linux and contribute to open source.',
};
let n = 0;
const uniq = () => {
  n++;
  return { usn: `REG2026${String(100 + n)}`, phone: `98765${String(10000 + n)}` };
};

describe('admin application filters and stats', () => {
  beforeEach(() =>
    Settings.findOneAndUpdate({ key: 'site' }, { $set: { data: { ...DEFAULT_SETTINGS, recruitment: { open: true, closesAt: '', closedMessage: '' } } } }, { upsert: true }),
  );

  async function seed() {
    // GitHub only
    await (await applicant('gh@example.com', 'github', { login: 'gh-user', id: 'gh-1' })).post('/api/apply').send({ ...FORM, ...uniq() });
    // LinkedIn only, with an extra link, 2nd year
    await (await applicant('li@example.com', 'linkedin', { id: 'li-1', name: 'Li Person' })).post('/api/apply').send({
      ...FORM, ...uniq(), year: '2nd', entryType: 'lateral', usn: 'REG2026777', languages: [], extraLinks: [{ label: 'LeetCode', url: 'https://leetcode.com/x' }],
    });
    // Both
    const both = await applicant('both@example.com', 'github', { login: 'both-user', id: 'gh-2' });
    await oauthConnect(both, 'linkedin', { email: 'both@example.com', id: 'li-2' });
    await both.post('/api/apply').send({ ...FORM, ...uniq(), languages: ['Python'] });
  }

  it('filters by connected profiles', async () => {
    await seed();
    const admin = await adminAgent();
    const names = async (q) => (await admin.get(`/api/applications?${q}`)).body.items.map((a) => a.email).sort();
    expect(await names('profiles=github')).toEqual(['both@example.com', 'gh@example.com']);
    expect(await names('profiles=linkedin')).toEqual(['both@example.com', 'li@example.com']);
    expect(await names('profiles=both')).toEqual(['both@example.com']);
    expect(await names('profiles=github_only')).toEqual(['gh@example.com']);
    expect(await names('profiles=linkedin_only')).toEqual(['li@example.com']);
    expect(await names('profiles=none')).toEqual([]);
    expect(await names('extra=yes')).toEqual(['li@example.com']);
    expect(await names('language=Python')).toEqual(['both@example.com', 'gh@example.com']);
    expect(await names('q=both-user')).toEqual(['both@example.com']);
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    expect((await names(`from=${today}&to=${today}`)).length).toBe(3);
    expect(await names('from=2000-01-01&to=2000-01-02')).toEqual([]);
  });

  it('reports profile, language and daily statistics, following the filters', async () => {
    await seed();
    const admin = await adminAgent();
    const s = (await admin.get('/api/applications/stats')).body;
    expect(s.total).toBe(3);
    expect(s.profiles).toMatchObject({ github: 2, linkedin: 2, both: 1, githubOnly: 1, linkedinOnly: 1, none: 0, extraLinks: 1 });
    expect(s.languages).toEqual(expect.arrayContaining([{ name: 'Python', n: 2 }, { name: 'C', n: 1 }]));
    expect(s.extraLabels).toEqual([{ name: 'LeetCode', n: 1 }]);
    expect(s.daily).toHaveLength(60);
    expect(s.daily.at(-1).n).toBe(3);
    expect(s.byYear).toMatchObject({ '1st': 2, '2nd': 1 });
    expect(s.statusByYear['1st']).toEqual({ pending: 2 });

    const filtered = (await admin.get('/api/applications/stats?profiles=github_only')).body;
    expect(filtered.total).toBe(1);
    expect(filtered.profiles.linkedin).toBe(0);
  });
});

// ---------------------------------------------------------------- contributions

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const pr = (owner, name, number, login, mergedAt = '2026-09-10T10:00:00Z') => ({
  number,
  title: `Fix ${number}`,
  html_url: `https://github.com/${owner}/${name}/pull/${number}`,
  repository_url: `https://api.github.com/repos/${owner}/${name}`,
  user: { login },
  pull_request: { merged_at: mergedAt },
});

function mockGithub({ members, prsByLogin, failOnce = new Set(), forbidden = '' }) {
  const calls = [];
  setFetch(async (url) => {
    const u = new URL(url);
    calls.push(u.pathname + u.search);
    if (u.pathname === '/orgs/OSSC-DBIT/members') return json(members.map((login) => ({ login, type: 'User', avatar_url: `https://a/${login}` })));
    if (u.pathname === '/search/issues') {
      const login = /author:(\S+)/.exec(u.searchParams.get('q'))[1];
      if (failOnce.has(login)) {
        failOnce.delete(login);
        return json({ message: 'boom' }, 502);
      }
      const items = prsByLogin[login] || [];
      return json({ total_count: items.length, items });
    }
    if (u.pathname.startsWith('/users/')) {
      const login = u.pathname.split('/')[2];
      if (login === forbidden) return json({ message: 'Forbidden' }, 403);
      return json({ login, name: `Name ${login}`, avatar_url: `https://a/${login}`, type: login.includes('org') ? 'Organization' : 'User', bio: 'About', html_url: `https://github.com/${login}`, followers: 10 });
    }
    return json({ message: 'unexpected' }, 404);
  });
  return calls;
}

describe('member contributions', () => {
  const savedToken = config.github.token;
  beforeEach(() => {
    config.github.token = 'test-token';
  });
  afterEach(() => {
    config.github.token = savedToken;
  });

  it('filterExternal drops the club org and members\' personal repos', () => {
    const prs = [
      { owner: 'OSSC-DBIT', repo: 'OSSC-DBIT/site' },
      { owner: 'mithun50', repo: 'mithun50/x' },
      { owner: 'google', repo: 'google/y' },
    ];
    expect(filterExternal(prs, new Set(['mithun50']), 'OSSC-DBIT').map((p) => p.owner)).toEqual(['google']);
  });

  it('seeds members from the org (minus excluded), syncs merged PRs and aggregates by org', async () => {
    mockGithub({
      members: ['dijju', 'osscdbit', 'alice', 'bob'],
      prsByLogin: {
        alice: [pr('google-org', 'tools', 1, 'alice'), pr('google-org', 'tools', 2, 'alice'), pr('bob', 'pet', 3, 'alice'), pr('OSSC-DBIT', 'site', 4, 'alice')],
        bob: [pr('google-org', 'other', 9, 'bob'), pr('element-org', 'web', 5, 'bob')],
      },
    });
    const summary = await syncAll({ pauseMs: 0 });
    expect(summary.seeded).toEqual({ members: 4, added: 4, membersCreated: 2 });
    expect(summary.synced).toBe(2);

    const hidden = await Contributor.find({ hidden: true }).lean();
    expect(hidden.map((c) => c.login).sort()).toEqual(['dijju', 'osscdbit']);

    const o = await contributionsOverview();
    expect(o.totals).toMatchObject({ prs: 4, orgs: 2, contributors: 2, members: 2 });
    expect(o.organizations[0]).toMatchObject({ login: 'google-org', prCount: 3, contributorCount: 2, repoCount: 2, type: 'Organization' });
    expect(o.contributors.map((c) => [c.login, c.prCount, c.orgCount])).toEqual([['alice', 2, 1], ['bob', 2, 2]]);
    expect(o.contributors[0].organizations).toEqual([{ owner: 'google-org', prCount: 2 }]);
    expect(o.monthly).toHaveLength(12);
    expect(o.weekly).toHaveLength(52);
    expect(o.weekly.reduce((s, w) => s + w.prs, 0)).toBeLessThanOrEqual(o.totals.prs);
    expect(o.recent.length).toBeGreaterThan(0);
    expect(o.recent[0]).toMatchObject({ login: expect.any(String), repo: expect.any(String) });
    expect(o.contributors[0].monthly).toHaveLength(12);
    expect(o.contributors[0].monthly.reduce((s, v) => s + v, 0)).toBeLessThanOrEqual(2);
    // Excluded members are never searched.
    expect(o.contributors.find((c) => c.login === 'dijju')).toBeUndefined();
  });

  it('retries a transient GitHub failure', async () => {
    mockGithub({ members: ['carol'], prsByLogin: { carol: [pr('nodejs-org', 'node', 7, 'carol')] }, failOnce: new Set(['carol']) });
    const s = await syncAll({ pauseMs: 0 });
    expect(s.failed).toEqual([]);
    expect((await Contributor.findOne({ login: 'carol' })).prCount).toBe(1);
  });

  it('keeps showing PRs after the Redis cache is lost', async () => {
    mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice')] } });
    await syncAll({ pauseMs: 0 });
    resetMemoryStore();
    expect((await contributionsOverview()).totals.prs).toBe(1);
  });

  it('a failed owner lookup reports the member as failed and keeps their stored PRs', async () => {
    mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice')] } });
    await syncAll({ pauseMs: 0 });
    mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice'), pr('new-org', 'x', 2, 'alice')] }, forbidden: 'new-org' });
    const s = await syncAll({ pauseMs: 0 });
    expect(s.failed).toHaveLength(1);
    expect((await Contributor.findOne({ login: 'alice' })).prCount).toBe(1);
  });

  it('runs one sync at a time', async () => {
    mockGithub({ members: ['alice'], prsByLogin: {} });
    const results = await Promise.all([syncAll({ pauseMs: 0 }), syncAll({ pauseMs: 0 })]);
    expect(results.filter((r) => r.skipped)).toHaveLength(1);
  });

  it('public endpoint and admin management', async () => {
    mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice')], dave: [pr('python-org', 'cpython', 2, 'dave')] } });
    await syncAll({ pauseMs: 0 });
    const pub = await request(app).get('/api/contributions');
    expect(pub.status).toBe(200);
    expect(pub.body.totals.prs).toBe(1);
    expect(pub.headers['cache-control']).toMatch(/max-age=60/);

    expect((await request(app).get('/api/contributors')).status).toBe(401);
    const admin = await adminAgent();
    const added = await admin.post('/api/contributors').send({ login: 'dave' });
    expect(added.status).toBe(201);
    expect(added.body.item.prCount).toBe(1);
    expect((await admin.post('/api/contributors').send({ login: 'dave' })).status).toBe(409);
    expect((await admin.post('/api/contributors').send({ login: 'bad name!' })).status).toBe(400);

    const alice = (await admin.get('/api/contributors')).body.items.find((c) => c.login === 'alice');
    await admin.patch(`/api/contributors/${alice._id}`).send({ hidden: true });
    expect((await request(app).get('/api/contributions')).body.contributors.map((c) => c.login)).toEqual(['dave']);
  });

  it('counts only PRs to repositories owned by GitHub organizations, not personal accounts', async () => {
    mockGithub({
      members: ['alice'],
      prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice'), pr('someuser', 'dotfiles', 2, 'alice'), pr('someuser', 'blog', 3, 'alice')] },
    });
    await syncAll({ pauseMs: 0 });
    const o = await contributionsOverview();
    expect(o.organizations.map((x) => x.login)).toEqual(['rust-org']);
    expect(o.organizations.every((x) => x.type === 'Organization')).toBe(true);
    expect(o.totals).toMatchObject({ prs: 1, orgs: 1 });
    expect(o.contributors[0]).toMatchObject({ prCount: 1, orgCount: 1 });
  });

  // Regression: data saved by a sync from before the organization filter still listed personal
  // accounts on the OSS page.
  it('never shows personal accounts, even from data stored by an older sync', async () => {
    mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice')] } });
    await syncAll({ pauseMs: 0 });
    // Simulate an old record that still contains a PR to a personal account.
    await Contributor.updateOne(
      { login: 'alice' },
      { $push: { prs: { repo: 'someuser/blog', owner: 'someuser', number: 9, title: 'old', url: 'https://github.com/someuser/blog/pull/9', mergedAt: new Date() } }, $set: { prCount: 2, orgCount: 2 } },
    );
    const { kv } = await import('../src/lib/kv.js');
    await kv.setJson('contrib:owner:someuser', { login: 'someuser', type: 'User' }, 600);
    const o = await contributionsOverview();
    expect(o.organizations.map((x) => x.login)).toEqual(['rust-org']);
    expect(o.contributors[0]).toMatchObject({ login: 'alice', prCount: 1, orgCount: 1 });
    expect(o.totals.prs).toBe(1);
  });

  it('core members come from the org list, minus excluded logins, and survive OSS hiding', async () => {
    mockGithub({ members: ['dijju', 'osscdbit', 'alice', 'bob'], prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice')] } });
    await syncAll({ pauseMs: 0 });
    const admin = await adminAgent();
    await admin.post('/api/contributors').send({ login: 'outsider' }); // manual, not a core member
    const bob = (await admin.get('/api/contributors')).body.items.find((c) => c.login === 'bob');
    await admin.patch(`/api/contributors/${bob._id}`).send({ hidden: true });

    const res = await request(app).get('/api/contributions/core-members');
    expect(res.status).toBe(200);
    expect(res.body.items.map((m) => m.login)).toEqual(['alice', 'bob']);
    expect(res.body.items[0]).toMatchObject({ login: 'alice', prCount: 1, orgCount: 1 });
    expect(res.body.items[1]).toMatchObject({ login: 'bob', prCount: 0 });
  });

  it('only searches public pull requests, even when the token can see private repos', async () => {
    const calls = mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('rust-org', 'rust', 1, 'alice')] } });
    await syncAll({ pauseMs: 0 });
    const searches = calls.filter((c) => c.startsWith('/search/issues'));
    expect(searches.length).toBeGreaterThan(0);
    for (const s of searches) expect(new URLSearchParams(s.split('?')[1]).get('q')).toMatch(/\bis:public\b/);
  });

  it('imports org core members into Admin > Members once, as editable entries', async () => {
    mockGithub({ members: ['dijju', 'osscdbit', 'alice', 'bob'], prsByLogin: {} });
    const admin = await adminAgent();
    // Bob already has a hand-made entry (GitHub saved as a pasted link): no duplicate.
    expect((await admin.post('/api/members').send({ name: 'Bob B', role: 'President', group: 'core', github: 'https://github.com/Bob/' })).body.item.github).toBe('Bob');

    const first = await syncAll({ pauseMs: 0 });
    expect(first.seeded.membersCreated).toBe(1);
    const list = (await admin.get('/api/members?all=1')).body.items;
    expect(list.map((m) => [m.name, m.group, m.github]).sort()).toEqual([['Bob B', 'core', 'Bob'], ['alice', 'core', 'alice']].sort());
    expect(list.find((m) => m.github === 'dijju')).toBeUndefined();

    // Admin edits Alice's details; a later sync keeps them.
    const alice = list.find((m) => m.github === 'alice');
    await admin.patch(`/api/members/${alice._id}`).send({ name: 'Alice A', role: 'Tech lead', avatar: '/uploads/a.png', linkedin: 'linkedin.com/in/alice' });
    await syncAll({ pauseMs: 0 });
    const after = (await admin.get('/api/members?all=1')).body.items.find((m) => m.github === 'alice');
    expect(after).toMatchObject({ name: 'Alice A', role: 'Tech lead', avatar: '/uploads/a.png', linkedin: 'https://linkedin.com/in/alice' });

    // Deleted entries are not recreated.
    await admin.delete(`/api/members/${after._id}`);
    expect((await admin.post('/api/contributors/import-members')).body).toEqual({ created: 0 });
    expect((await admin.get('/api/members?all=1')).body.items).toHaveLength(1);
  });

  it('excludes the coordinator by default', () => {
    expect(config.github.excludeMembers).toEqual(expect.arrayContaining(['dijju', 'osscdbit']));
  });

  // Regression: an anonymous search sees fewer PRs (70 vs 105 for a real member), and a background
  // sync without GITHUB_TOKEN used to overwrite good data with that undercount.
  it('does not run without a token, and never replaces data with an unauthenticated lower count', async () => {
    const saved = config.github.token;
    try {
      config.github.token = 'tok';
      mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('a-org', 'x', 1, 'alice'), pr('a-org', 'x', 2, 'alice'), pr('b-org', 'y', 3, 'alice')] } });
      await syncAll({ pauseMs: 0 });
      expect((await Contributor.findOne({ login: 'alice' })).prCount).toBe(3);

      config.github.token = '';
      const skipped = await syncAll({ pauseMs: 0 });
      expect(skipped).toMatchObject({ skipped: true });
      mockGithub({ members: ['alice'], prsByLogin: { alice: [pr('a-org', 'x', 1, 'alice')] } });
      const forced = await syncAll({ pauseMs: 0, allowAnonymous: true });
      expect(forced.synced).toBe(1);
      expect((await Contributor.findOne({ login: 'alice' })).prCount).toBe(3);
    } finally {
      config.github.token = saved;
    }
  });
});

// Silence unused-import lint in environments that check it.
void mockProviders;
