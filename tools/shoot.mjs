// Visual QA tool: headless Chromium screenshots via Chrome DevTools Protocol.
// Usage: node tools/shoot.mjs <spec.json>
// spec: [{ "url": "...", "out": "file.png", "w": 1440, "h": 900, "eval": "js before shot", "wait": 1500, "fullPage": false }]
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME_BIN || '/data/data/com.termux/files/usr/bin/chromium-browser';
const PORT = Number(process.env.CDP_PORT || 9333);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const specs = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const profile = mkdtempSync(join(tmpdir(), 'avante-shot-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--mute-audio',
  '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'
], { stdio: 'ignore' });

async function getWsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* chrome booting */ }
    await sleep(250);
  }
  throw new Error('Chromium CDP did not start');
}

const ws = new WebSocket(await getWsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
const listeners = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method) {
    listeners.forEach((fn) => fn(msg));
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const consoleErrors = [];
listeners.push((m) => {
  if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});

await send('Page.enable');
await send('Runtime.enable');

for (const s of specs) {
  const w = s.w || 1440;
  const h = s.h || 900;
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  if (s.init) {
    // Runs before any page script on every new document (e.g. sessionStorage flags)
    await send('Page.addScriptToEvaluateOnNewDocument', { source: s.init });
  }
  if (s.url) {
    const loaded = new Promise((r) => {
      const fn = (m) => { if (m.method === 'Page.loadEventFired') { listeners.splice(listeners.indexOf(fn), 1); r(); } };
      listeners.push(fn);
    });
    await send('Page.navigate', { url: s.url });
    await Promise.race([loaded, sleep(15000)]);
  }
  if (s.eval) {
    try {
      await send('Runtime.evaluate', { expression: `(async () => { ${s.eval} })()`, awaitPromise: true });
    } catch (err) {
      console.log(`eval warning on ${s.out}: ${err.message}`);
    }
  }
  await sleep(s.wait ?? 1500);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!s.fullPage });
  writeFileSync(s.out, Buffer.from(shot.data, 'base64'));
  console.log(`shot ${s.out} (${w}x${h})`);
}

if (consoleErrors.length) console.log('CONSOLE_ERRORS:\n' + consoleErrors.join('\n'));
else console.log('CONSOLE_ERRORS: none');
ws.close();
chrome.kill('SIGKILL');
process.exit(0);
