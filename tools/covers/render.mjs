#!/usr/bin/env node
// Render the cover concepts (tools/covers/index.html) to PNG with headless Chrome, plus a
// contact sheet. Starts its own Vite server for the page and stops it when done.
//
//   node tools/covers/render.mjs [--out DIR] [--only A,B] [--chrome PATH]
//   node tools/covers/render.mjs --only F      the chosen cover (C, refined): cover-final-<w>x<h>.png
//
// Default output: ../submission/stack-and-sort/covers/ (beside the repo). Headless Chrome runs
// muted with a throwaway profile; the cover page has no sound anyway.
import { createServer } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const OUT = path.resolve(arg('out', path.join(ROOT, '../submission/stack-and-sort/covers')));
const ONLY = arg('only', 'A,B,C').split(',');
const CHROME = arg('chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
const SIZES = [
  { name: 'landscape', w: 1920, h: 1080 },
  { name: 'portrait', w: 800, h: 1200 },
  { name: 'square', w: 800, h: 800 },
];

fs.mkdirSync(OUT, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'covers-chrome-'));
const server = await createServer({ configFile: path.join(ROOT, 'vite.config.js'), server: { port: 8106, strictPort: false }, logLevel: 'warn' });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');

// headless Chrome over the DevTools protocol (Node's own WebSocket): load, wait for the page's
// ready flag, screenshot at exactly w x h
const PORT = 9337;
const chrome = spawn(CHROME, [
  '--headless=new', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check',
  `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--remote-debugging-port=${PORT}`, 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let k = 0; k < 100 && !wsUrl; k++) {
  await sleep(200);
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    wsUrl = list.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
  } catch {}
}
if (!wsUrl) throw new Error('headless Chrome did not start');
const ws = new WebSocket(wsUrl);
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
const send = (method, params = {}) => new Promise((r) => {
  const id = ++seq;
  pending.set(id, r);
  ws.send(JSON.stringify({ id, method, params }));
});

async function shoot(url, w, h, file, ready = true) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  for (let k = 0; k < 150; k++) {
    await sleep(200);
    const r = await send('Runtime.evaluate', { expression: ready ? "document.body && document.body.dataset.ready === '1'" : "document.readyState === 'complete'", returnByValue: true });
    if (r.result?.result?.value) break;
    if (k === 149) throw new Error(`timed out: ${url}`);
  }
  await sleep(300);
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
  fs.writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
  console.log(path.relative(process.cwd(), file));
}

try {
  const made = [];
  for (const c of ONLY) {
    for (const s of SIZES) {
      const file = path.join(OUT, c === 'F' ? `cover-final-${s.w}x${s.h}.png` : `cover-${c}-${s.name}-${s.w}x${s.h}.png`);
      await shoot(`${base}/tools/covers/index.html?c=${c}`, s.w, s.h, file);
      made.push({ c, s, file });
    }
  }
  // contact sheet: each cover in a row at all three sizes, plus the landscape at ~200 px wide (thumbnail check)
  const row = (lab, img) => `<div class="row"><div class="lab">${lab}</div>
      <img src="${img('landscape')}" style="height:300px"><img src="${img('portrait')}" style="height:300px"><img src="${img('square')}" style="height:300px">
      <div class="small"><img src="${img('landscape')}" style="width:200px"><img src="${img('square')}" style="width:120px"></div></div>`;
  const sheet = async (rows, png) => {
    const html = path.join(OUT, 'contact-sheet.html');
    fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:24px;background:#222;font:600 28px system-ui;color:#eee}
    .row{display:flex;gap:18px;align-items:center;margin-bottom:22px}.lab{width:36px}
    .small{display:flex;flex-direction:column;gap:10px;align-items:flex-start}
    img{display:block;border-radius:6px}</style>${rows.join('')}`);
    await shoot(`file://${html}`, 1940, 24 * 2 + rows.length * 322, path.join(OUT, png), false);
    fs.rmSync(html);
  };
  if (ONLY.some((c) => c !== 'F')) {
    const all = fs.readdirSync(OUT).filter((f) => /^cover-[A-E]-/.test(f));
    const concepts = [...new Set(all.map((f) => f.split('-')[1]))].sort();
    await sheet(concepts.map((c) => row(c, (n) => all.find((f) => f.startsWith(`cover-${c}-${n}`)))), 'contact-sheet.png');
  }
  if (ONLY.includes('F')) {
    const size = { landscape: '1920x1080', portrait: '800x1200', square: '800x800' };
    await sheet([row('', (n) => `cover-final-${size[n]}.png`)], 'cover-final-contact-sheet.png');
  }
} finally {
  ws.close();
  chrome.kill();
  await sleep(300);
  await server.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
