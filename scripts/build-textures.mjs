// Renders the procedural SVG textures in assets-src/textures to WebP files in public/assets/textures.
//
// Why: SVG filters (feTurbulence, feDiffuseLighting) used directly as CSS backgrounds are re-run
// on every repaint, which stalls animations. A WebP is decoded once and uploaded to the GPU.
//
// Usage:  npm run textures            (finds Chrome/Edge in the usual places)
//         CHROME_PATH=/path/to/chrome npm run textures
//
// Uses only Node built-ins and a locally installed Chromium-based browser (DevTools protocol).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets-src', 'textures');
const OUT = join(root, 'public', 'assets', 'textures');
const QUALITY = 90;

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const chrome = CANDIDATES.find((p) => existsSync(p));
if (!chrome) {
  console.error('No Chrome/Edge/Chromium found. Set CHROME_PATH to a Chromium-based browser.');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const findSvgs = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? findSvgs(full) : name.endsWith('.svg') ? [full] : [];
  });

const port = 9700 + Math.floor(Math.random() * 200);
const profile = mkdtempSync(join(tmpdir(), 'memoirium-textures-'));
const browser = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

try {
  let wsUrl;
  for (let i = 0; i < 75 && !wsUrl; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      wsUrl = targets.find((t) => t.type === 'page')?.webSocketDebuggerUrl;
    } catch {
      /* browser still starting */
    }
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) throw new Error('Could not connect to the browser.');

  const ws = new WebSocket(wsUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res) => {
      const n = ++id;
      pending.set(n, res);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await send('Page.enable');

  for (const svg of findSvgs(SRC)) {
    const source = readFileSync(svg, 'utf8');
    const width = Number(/<svg[^>]*\swidth="(\d+)"/.exec(source)?.[1]);
    const height = Number(/<svg[^>]*\sheight="(\d+)"/.exec(source)?.[1]);
    if (!width || !height) throw new Error(`${svg}: root <svg> needs integer width and height.`);

    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: pathToFileURL(svg).href });
    await sleep(800);
    const shot = await send('Page.captureScreenshot', {
      format: 'webp',
      quality: QUALITY,
      clip: { x: 0, y: 0, width, height, scale: 1 },
    });

    const target = join(OUT, relative(SRC, dirname(svg)), `${basename(svg, '.svg')}.webp`);
    mkdirSync(dirname(target), { recursive: true });
    const bytes = Buffer.from(shot.result.data, 'base64');
    writeFileSync(target, bytes);
    console.log(`${relative(root, target)}  ${width}×${height}  ${(bytes.length / 1024).toFixed(0)} KB`);
  }
  await send('Browser.close').catch(() => {});
} finally {
  browser.kill();
  await sleep(300);
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
