// Dev helper: full-page screenshots + JS evaluation through the Chrome DevTools Protocol.
// Usage: node scripts/shot.mjs <url> <out.png> [width=1440] [--eval "js expression"]
// Scrolls through the page first so scroll-triggered effects run, then captures the full height.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [url, out, widthArg] = process.argv.slice(2);
const evalIdx = process.argv.indexOf('--eval');
const expr = evalIdx > 0 ? process.argv[evalIdx + 1] : null;
const width = Number(widthArg) || 1440;
const mobile = width < 600;
const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), 'shot-'));
const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  } catch {
    /* not up yet */
  }
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const logs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXCEPTION ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300));
  else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push(`${m.params.type} ` + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
// Skip ngrok's free-tier interstitial when shooting the public URL.
await send('Network.setExtraHTTPHeaders', { headers: { 'ngrok-skip-browser-warning': '1' } });
await send('Emulation.setDeviceMetricsOverride', { width, height: mobile ? 844 : 900, deviceScaleFactor: 1, mobile });
if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
// Optional admin session: SHOT_LOGIN="email:password" logs in on the same origin first.
if (process.env.SHOT_LOGIN) {
  const [email, ...rest] = process.env.SHOT_LOGIN.split(':');
  await send('Page.navigate', { url: new URL('/admin/login', url).toString() });
  await sleep(3000);
  const login = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:${JSON.stringify(email)},password:${JSON.stringify(rest.join(':'))}})}).then(r=>r.status)`,
    awaitPromise: true,
  });
  console.log('LOGIN', login.result.result?.value);
}
await send('Page.navigate', { url });
await sleep(6000);
// Scroll to the bottom in steps so every reveal fires.
const h = (await send('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true })).result.result.value;
for (let y = 0; y < h; y += 500) {
  await send('Runtime.evaluate', { expression: `window.scrollTo(0, ${y})` });
  await sleep(120);
}
await send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
await sleep(1500);
if (expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  console.log('EVAL', JSON.stringify(r.result.result?.value ?? r.result.exceptionDetails?.text));
}
// SHOT_AT="0,1800,3600": instead of one full-page capture, save viewport captures at these scroll
// offsets (out-0.png, out-1.png, ...). Full-page capture resizes the page and restarts animations.
if (out && process.env.SHOT_AT) {
  const vh = (await send('Runtime.evaluate', { expression: 'innerHeight', returnByValue: true })).result.result.value;
  const spots = process.env.SHOT_AT.split(',').map(Number);
  for (const [i, y] of spots.entries()) {
    await send('Runtime.evaluate', { expression: `window.scrollTo(0, ${y})` });
    await sleep(1800);
    const sy = (await send('Runtime.evaluate', { expression: 'scrollY', returnByValue: true })).result.result.value;
    const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: sy, width, height: vh, scale: 1 } });
    const file = out.replace(/\.png$/, `-${i}.png`);
    writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
    console.log('saved', file);
  }
  process.exit(0);
}
if (out) {
  const full = (await send('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true })).result.result.value;
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(full, 16000), scale: 1 } });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log('saved', out, `${width}x${Math.min(full, 16000)}`);
}
for (const l of logs) console.log(l);
ws.close();
proc.kill();
process.exit(0);
