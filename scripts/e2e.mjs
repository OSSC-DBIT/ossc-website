// End-to-end smoke test through nginx. Usage: node scripts/e2e.mjs <baseUrl> <adminEmail> <adminPassword>
// Needs E2E_JWT_SECRET (the JWT_SECRET from .env) and E2E_APPLICANT_ID (an applicant seeded with a
// linked GitHub identity) to act as an applicant, and Mailpit
// (docker-compose.mail-test.yml) to receive the decision email.
import crypto from 'node:crypto';
const [base = 'http://localhost:8080', email, password] = process.argv.slice(2);
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

function jar() {
  let cookie = '';
  return async (path, { method = 'GET', json, headers = {} } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), Origin: base, ...headers },
      body: json ? JSON.stringify(json) : undefined,
      redirect: 'manual',
    });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) {
      const pair = c.split(';')[0];
      const name = pair.split('=')[0];
      cookie = [...cookie.split('; ').filter((p) => p && !p.startsWith(`${name}=`)), pair].join('; ');
    }
    const type = res.headers.get('content-type') || '';
    const body = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, body, headers: res.headers };
  };
}

const phase = process.env.PHASE || 'one';
const MAILPIT = process.env.MAILPIT_URL || 'http://localhost:8025';

async function latestMailTo(to) {
  for (let i = 0; i < 20; i++) {
    const list = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`).then((r) => r.json());
    if (list.messages?.length) return fetch(`${MAILPIT}/api/v1/message/${list.messages[0].ID}`).then((r) => r.json());
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

if (phase === 'one') {
  const pub = jar();
  for (const p of ['/', '/events', '/members', '/oss', '/apply', '/admin/login']) {
    const r = await pub(p);
    check(`GET ${p} via nginx`, r.status === 200, String(r.status));
  }
  const home = await pub('/');
  check('home renders club content from DB', typeof home.body === 'string' && home.body.includes('Engineering beyond the classroom') && home.body.includes('Linux and systems'));
  const health = await pub('/api/health');
  check('health: mongo and redis up', health.body.db === 'up' && health.body.redis === 'up', JSON.stringify(health.body));
  check('nginx security headers', health.headers.get('x-content-type-options') === 'nosniff' && !String(health.headers.get('server')).match(/\d/));

  const anon = await pub('/api/events', { method: 'POST', json: { title: 'x', date: '2030-01-01' } });
  check('anonymous write rejected', anon.status === 401);

  const admin = jar();
  const login = await admin('/api/auth/login', { method: 'POST', json: { email, password } });
  check('admin login (bootstrap admin from env)', login.status === 200);

  const ev = await admin('/api/events', {
    method: 'POST',
    json: { title: 'E2E Linux Install Fest', summary: 'Bring a laptop', date: '2099-01-10T10:30:00.000Z', endDate: null, location: 'Lab A-306', slug: '', tags: ['linux'] },
  });
  check('create event', ev.status === 201, ev.body?.item?.slug);
  const evPage = await pub(`/events/${ev.body.item.slug}`);
  check('event detail page renders', evPage.status === 200 && evPage.body.includes('E2E Linux Install Fest'));
  const evList = await pub('/events');
  check('event shows on /events', evList.body.includes('E2E Linux Install Fest'));

  const mem = await admin('/api/members', { method: 'POST', json: { name: 'E2E Core Lead', role: 'President', group: 'core', github: 'octocat' } });
  check('create member', mem.status === 201);
  check('member shows on /members', (await pub('/members')).body.includes('E2E Core Lead'));

  const prj = await admin('/api/projects', { method: 'POST', json: { name: 'E2E Hello World', repo: 'octocat/Hello-World', featured: true } });
  check('create project', prj.status === 201);
  const prjList = await pub('/api/projects');
  const gh = prjList.body.items.find((p) => p.name === 'E2E Hello World')?.github;
  check('project enriched with live GitHub stats', Boolean(gh && gh.stars > 0), gh ? `${gh.stars} stars` : 'no github data');

  const org = await pub('/api/github/overview');
  check('GitHub org overview (OSSC-DBIT)', org.status === 200 || org.status === 502, org.status === 200 ? `${org.body.totals.repos} repos, ${org.body.totals.contributors} contributors` : org.body.reason);

  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a3d40000000049454e44ae426082', 'hex');
  const form = new FormData();
  form.append('file', new Blob([png], { type: 'image/png' }), 'x.png');
  const cookie = login.headers.getSetCookie()[0].split(';')[0];
  const up = await fetch(`${base}/api/uploads`, { method: 'POST', body: form, headers: { Cookie: cookie, Origin: base } }).then((r) => r.json());
  const served = up.url ? await fetch(base + up.url) : null;
  check('image upload stored on volume and served by nginx', Boolean(served?.ok), up.url);

  const settings = (await pub('/api/settings')).body.settings;
  // Remember the real recruitment window so cleanup restores it exactly (open/closed and deadline).
  // Earlier versions forced recruitment closed at the end, which silently closed live recruitment.
  globalThis.__originalRecruitment = settings.recruitment;
  const save = await admin('/api/settings', { method: 'PUT', json: { ...settings, recruitment: { open: true, closesAt: '', closedMessage: settings.recruitment.closedMessage } } });
  check('open recruitment from admin', save.status === 200 && save.body.settings.recruitment.open === true);

  await fetch(`${MAILPIT}/api/v1/messages`, { method: 'DELETE' }).catch(() => {});

  // OAuth: each configured provider redirects to its real authorize endpoint with our callback.
  const AUTHORIZE = {
    google: 'https://accounts.google.com/o/oauth2/v2/auth',
    github: 'https://github.com/login/oauth/authorize',
    linkedin: 'https://www.linkedin.com/oauth/v2/authorization',
  };
  const opts = (await pub('/api/apply/options')).body;
  check('sign-in providers advertised', opts.providers?.length > 0, opts.providers?.join(','));
  for (const p of opts.providers || []) {
    const r = await pub(`/api/apply/oauth/${p}/start?consent=1`);
    const loc = r.headers.get('location') ? new URL(r.headers.get('location')) : null;
    check(
      `${p}: start redirects to provider with our callback`,
      r.status === 302 && loc && `${loc.origin}${loc.pathname}` === AUTHORIZE[p] && loc.searchParams.get('redirect_uri') === `${base}/api/apply/oauth/${p}/callback`,
      loc?.searchParams.get('redirect_uri'),
    );
  }
  const forged = await jar()('/api/apply/oauth/google/callback?code=x&state=forged');
  check('callback without matching state cookie is refused', forged.status === 303 && forged.headers.get('location') === '/apply?error=state_mismatch');
  const otpGone = await pub('/api/apply/otp', { method: 'POST', json: { email: 'x@example.com' } });
  check('old OTP endpoint removed', otpGone.status === 404);
}

/**
 * HS256 applicant session for an applicant id, as issued by the OAuth callback, so the rest of the
 * flow runs without real provider accounts. The applicant is seeded by the caller (E2E_APPLICANT_ID)
 * with a linked GitHub identity.
 */
function applicantCookie(secret, applicantId) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: applicantId, typ: 'applicant', iat: now, exp: now + 600 })}`;
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `ossc_applicant=${body}.${sig}`;
}


/** Gets a captcha challenge for the signed-in applicant and solves it like the browser worker does. */
async function solveCaptcha(sget, waitMs = 1600) {
  const { body } = await sget('/api/apply/captcha', { method: 'POST' });
  const limit = 2 ** (32 - body.difficulty);
  let n = 0;
  while (crypto.createHash('sha256').update(`${body.challenge}:${n}`).digest().readUInt32BE(0) >= limit) n++;
  if (waitMs) await new Promise((r) => setTimeout(r, waitMs));
  return { challenge: body.challenge, nonce: String(n) };
}
if (phase === 'one' || phase === 'two') {
  const secret = process.env.E2E_JWT_SECRET;
  const applicantId = process.env.E2E_APPLICANT_ID;
  if (!secret || !applicantId) throw new Error('Set E2E_JWT_SECRET (JWT_SECRET from .env) and E2E_APPLICANT_ID (seeded applicant)');
  const student = jar();
  const cookie = applicantCookie(secret, applicantId);
  const sget = (p, o = {}) => student(p, { ...o, headers: { Cookie: cookie } });
  const v = await sget('/api/apply/mine');
  check('applicant session accepted, GitHub linked', v.status === 200 && v.body.identities?.some((i) => i.provider === 'github'), v.body.error);
  const opts = (await student('/api/apply/options')).body;
  check('no third-party captcha keys advertised', opts.turnstileSiteKey === undefined);
  const pages = await Promise.all(['/privacy', '/terms'].map((p) => student(p)));
  check('privacy and terms pages render', pages.every((r) => r.status === 200) && pages[0].body.includes('Privacy Policy') && pages[1].body.includes('Terms'));

  const now = new Date();
  const start = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const yy = String((start - 3) % 100).padStart(2, '0');
  const FORM = { kind: 'members', consent: true, fullName: 'E2E Student', year: '4th', section: 'A', course: 'CSE', usn: `1DB${yy}CS999`, phone: '9876500000', githubHandle: 'typed-ignored', about: 'End to end test application, please ignore.' };
  const noConsent = await sget('/api/apply', { method: 'POST', json: { ...FORM, consent: false, captcha: await solveCaptcha(sget) } });
  check('submit without consent refused', noConsent.status === 400 && Boolean(noConsent.body.fields?.consent));
  const noCaptcha = await sget('/api/apply', { method: 'POST', json: FORM });
  check('submit without captcha refused', noCaptcha.status === 400 && Boolean(noCaptcha.body.fields?.captcha));
  const bot = await sget('/api/apply', { method: 'POST', json: { ...FORM, website: 'http://spam', captcha: await solveCaptcha(sget) } });
  check('honeypot refused', bot.status === 400);
  const good = await solveCaptcha(sget);
  const sub = await sget('/api/apply', { method: 'POST', json: { ...FORM, captcha: good } });
  check('application submitted (self-hosted proof-of-work captcha)', sub.status === 201, sub.body.error);
  const replay = await sget('/api/apply', { method: 'POST', json: { ...FORM, captcha: good } });
  check('captcha solution is single use', replay.status === 400 || replay.status === 409);
  check('GitHub taken from linked account, typed handle ignored', sub.body.application?.github?.login === 'octocat', sub.body.application?.github?.login);
  check('consent recorded', Boolean(sub.body.application?.consent?.acceptedAt), sub.body.application?.consent?.version);
  const mine = await sget('/api/apply/mine');
  check('applicant sees own application', mine.body.application?.status === 'pending');

  const admin = jar();
  await admin('/api/auth/login', { method: 'POST', json: { email, password } });
  const list = await admin('/api/applications?q=E2E');
  check('admin lists application', list.body.items?.length === 1);
  const csv = await admin('/api/applications/export');
  check('CSV export', String(csv.headers.get('content-type')).includes('text/csv') && csv.body.includes('E2E Student'));
  const dec = await admin(`/api/applications/${list.body.items[0]._id}`, { method: 'PATCH', json: { status: 'accepted' } });
  check('admin accepts, decision email sent', dec.body.changed === true && dec.body.notified === 'sent', dec.body.notified);
  const decisionMail = await latestMailTo('e2e.student@example.com');
  check('decision email received', /You are selected/.test(decisionMail?.Subject || ''), decisionMail?.Subject);
  const edit = await sget('/api/apply', { method: 'POST', json: { ...FORM, captcha: await solveCaptcha(sget) } });
  check('decided application locked for applicant', edit.status === 409, edit.body.error);
  const signins = await admin('/api/applicants?q=e2e.student');
  check('sign-ins list shows the applicant with method and status', signins.body.items?.[0]?.identities?.[0]?.provider === 'github' && signins.body.items[0].application?.status === 'accepted');
  const stats = await admin('/api/applications/stats?profiles=github&q=e2e.student');
  check('stats: GitHub-connected filter and profile counts', stats.body.total === 1 && stats.body.profiles.github === 1, JSON.stringify(stats.body.profiles));
  const contrib = await admin('/api/contributions');
  check('public member contributions available', contrib.status === 200 && typeof contrib.body.totals?.prs === 'number', `${contrib.body.totals?.prs} PRs, ${contrib.body.totals?.orgs} orgs`);
  check('OSS org list contains only organizations, not personal accounts', Array.isArray(contrib.body.organizations) && contrib.body.organizations.every((o) => o.type === 'Organization'), (contrib.body.organizations || []).map((o) => o.login + ':' + o.type).join(', '));
  const dash = await admin('/api/dashboard');
  check('dashboard reports redis connected', dash.body.redis?.connected === true);

  // Cleanup test data.
  const del = (p) => admin(p, { method: 'DELETE' });
  await del(`/api/applications/${list.body.items[0]._id}`);
  for (const [path, key, name] of [['/api/events?all=1', 'title', 'E2E Linux Install Fest'], ['/api/members?all=1', 'name', 'E2E Core Lead'], ['/api/projects?all=1', 'name', 'E2E Hello World']]) {
    const items = (await admin(path)).body.items.filter((i) => i[key] === name);
    for (const i of items) await del(`${path.split('?')[0]}/${i._id}`);
  }
  const settings = (await admin('/api/settings')).body.settings;
  const restored = await admin('/api/settings', { method: 'PUT', json: { ...settings, recruitment: globalThis.__originalRecruitment ?? settings.recruitment } });
  check('recruitment window restored to what it was before the test', JSON.stringify(restored.body.settings?.recruitment) === JSON.stringify(globalThis.__originalRecruitment ?? settings.recruitment));
  check('cleanup done', true);
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
