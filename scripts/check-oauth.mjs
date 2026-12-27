// Checks each provider accepts the configured client ID + redirect_uri, without logging in.
// Follows our /start redirect to the provider and inspects where the provider sends the browser.
const base = process.argv[2];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';

async function hop(url, n = 6) {
  const trail = [];
  for (let i = 0; i < n; i++) {
    const r = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': UA, 'ngrok-skip-browser-warning': '1' } });
    const loc = r.headers.get('location');
    trail.push({ status: r.status, url, loc });
    if (!loc || r.status < 300 || r.status > 399) return { trail, final: r, body: await r.text() };
    url = new URL(loc, url).toString();
  }
  return { trail };
}

for (const p of ['google', 'github', 'linkedin']) {
  const start = await fetch(`${base}/api/apply/oauth/${p}/start?consent=1`, { redirect: 'manual', headers: { 'ngrok-skip-browser-warning': '1' } });
  const auth = start.headers.get('location');
  if (!auth?.startsWith('https://') || new URL(auth).host === new URL(base).host) {
    console.log(`${p.padEnd(9)} ${'NOT CONFIGURED'.padEnd(32)} ${start.status} ${auth ?? ''}`);
    continue;
  }
  const { trail, final, body = '' } = await hop(auth);
  const last = trail.at(-1);
  const lastUrl = new URL(last.url);
  const text = body.replace(/\s+/g, ' ');
  let verdict = 'UNKNOWN';
  let detail = `${last.status} ${lastUrl.host}${lastUrl.pathname}`;

  if (p === 'google') {
    if (/redirect_uri_mismatch/i.test(text) || /redirect_uri_mismatch/.test(last.url)) verdict = 'FAIL redirect_uri_mismatch';
    else if (/invalid_client|OAuth client was not found|deleted_client/i.test(text + last.url)) verdict = 'FAIL invalid_client';
    else if (/accounts\.google\.com\/(v3\/signin|signin|ServiceLogin|o\/oauth2\/v2\/auth\/oauthchooseaccount)/.test(last.url) || /Sign in|Choose an account/i.test(text)) verdict = 'OK (Google sign-in page)';
  } else if (p === 'github') {
    const cb = trail.find((t) => t.loc && t.loc.includes('/api/apply/oauth/github/callback'));
    if (cb && /error=redirect_uri_mismatch/.test(cb.loc)) verdict = 'FAIL redirect_uri_mismatch';
    else if (final?.status === 404) verdict = 'FAIL unknown client_id (404)';
    else if (/github\.com\/login/.test(last.url) || /Sign in to GitHub/i.test(text)) verdict = 'OK (GitHub sign-in page)';
  } else {
    if (/redirect_uri.{0,40}(does not match|not match)|invalid_redirect_uri/i.test(text + last.url)) verdict = 'FAIL redirect_uri mismatch';
    else if (/invalid_client|client_id.{0,30}(invalid|not found)|unauthorized_scope|invalid_scope/i.test(text + last.url)) {
      verdict = `FAIL ${(text + last.url).match(/invalid_client|unauthorized_scope_error|unauthorized_scope|invalid_scope/i)?.[0]}`;
    } else if (/linkedin\.com\/(uas\/login|login|checkpoint|oauth\/v2\/login-success)/.test(last.url) || /Sign in/i.test(text)) verdict = 'OK (LinkedIn sign-in page)';
  }
  console.log(`${p.padEnd(9)} ${verdict.padEnd(32)} ${detail}`);
}
