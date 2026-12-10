/**
 * @file e2e_5min_continuous_parity.js
 * Genuine 5-minute (300+ seconds) continuous live-browser MV3 E2E parity suite:
 * Phase 1 (60s): Continuous active browsing (mouse, clicks, keys) on e2e-5min-p1.example
 * Phase 2 (60s): Intermittent bursts (10s active -> 20s idle -> 10s active -> 20s idle) on e2e-5min-p2.example
 * Phase 3 (120s): Continuous active scrolling (mouse.wheel + move) on e2e-5min-p3.example
 * Phase 4 (60s): Foreground audio + zero input + CDP SW kill/restart on e2e-5min-p4.example
 * Strictly < 500 lines, UTF-8 BOM.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const EXT_PATH = path.resolve(__dirname, '..');
const DOMAINS = [
  'e2e-5min-p1.example',
  'e2e-5min-p2.example',
  'e2e-5min-p3.example',
  'e2e-5min-p4.example',
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function buildToneWavBase64(durationSec = 2, sampleRate = 8000) {
  const numSamples = durationSec * sampleRate;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 400);
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf.toString('base64');
}

function startTestServer() {
  const wavB64 = buildToneWavBase64(2, 8000);
  const routes = {
    '/active.html': `<!doctype html><html><head><title>5m Active</title></head><body><h1>Continuous Active</h1></body></html>`,
    '/scroll.html': `<!doctype html><html><head><title>5m Scroll</title></head><body>
      <div style="height:20000px;background:linear-gradient(#112,#336)"><h1>Scrollable 2-Min Page</h1></div></body></html>`,
    '/media.html': `<!doctype html><html><head><title>5m Media</title></head><body>
      <audio id="player" controls loop autoplay src="data:audio/wav;base64,${wavB64}"></audio>
      <script>window.addEventListener('DOMContentLoaded', () => {
        const a = document.getElementById('player'); if (a) a.play().catch(() => {});
      });</script></body></html>`,
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const p = (req.url || '/').split('?')[0];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(routes[p] || routes['/active.html']);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function setupDomainProxy(context, port) {
  await context.route('http://e2e-5min-*.example/**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const localUrl = `http://127.0.0.1:${port}${reqUrl.pathname}${reqUrl.search}`;
    const res = await fetch(localUrl);
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: await res.text() });
  });
}

async function getSw(context) {
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const m = sw.url().match(/chrome-extension:\/\/([a-z0-9]+)\//);
  assert(m && m[1], `Invalid SW URL: ${sw.url()}`);
  return { sw, extId: m[1] };
}

async function readStorage(sw) {
  return sw.evaluate(async () => {
    const d = await chrome.storage.local.get(['media_sentinel_activity_data']);
    return d.media_sentinel_activity_data || { domains: {} };
  });
}

function getDomainFg(act, domain) {
  return Number(act?.domains?.[domain]?.foregroundSeconds || 0);
}

function sumAllFg(act) {
  return DOMAINS.reduce((s, d) => s + getDomainFg(act, d), 0);
}

async function killSwViaCdp(context, page, swUrl) {
  const browser = context.browser();
  const cdp = browser ? await browser.newBrowserCDPSession() : await context.newCDPSession(page);
  const { targetInfos } = await cdp.send('Target.getTargets');
  const target = targetInfos.find((t) => t.type === 'service_worker' && t.url === swUrl);
  assert(target, `SW target not found: ${swUrl}`);
  await cdp.send('Target.closeTarget', { targetId: target.targetId });
  await cdp.detach().catch(() => {});
  return target.targetId;
}

async function flushViaPopup(context, extId) {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
  await sleep(900);
  await p.close();
}

async function runPhase1ContinuousActive(page, tStart) {
  const p0 = Date.now();
  await page.goto(`http://${DOMAINS[0]}/active.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  for (let i = 0; i < 30; i++) {
    await page.mouse.move(100 + (i % 8) * 15, 120 + (i % 5) * 12);
    if (i % 3 === 0) await page.mouse.click(120, 120);
    if (i % 4 === 0) await page.keyboard.press('Shift');
    await sleep(2000);
  }
  return { phaseSec: (Date.now() - p0) / 1000, totalSwSec: (Date.now() - tStart) / 1000 };
}

async function runPhase2IntermittentBursts(page, tStart) {
  const p0 = Date.now();
  await page.goto(`http://${DOMAINS[1]}/active.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  for (let burst = 0; burst < 2; burst++) {
    for (let i = 0; i < 5; i++) {
      await page.mouse.move(120 + i * 16, 130);
      await page.mouse.click(140, 130);
      await sleep(2000);
    }
    await sleep(20000); // 20s NO input (< 60s idle threshold)
  }
  return { phaseSec: (Date.now() - p0) / 1000, totalSwSec: (Date.now() - tStart) / 1000 };
}

async function runPhase3Scrolling120s(page, tStart) {
  const p0 = Date.now();
  await page.goto(`http://${DOMAINS[2]}/scroll.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  for (let i = 0; i < 60; i++) {
    await page.mouse.wheel(0, i % 2 === 0 ? 120 : -60);
    await page.mouse.move(140 + (i % 6) * 15, 160 + (i % 4) * 10);
    await sleep(2000);
  }
  return { phaseSec: (Date.now() - p0) / 1000, totalSwSec: (Date.now() - tStart) / 1000 };
}

async function runPhase4MediaAndSwKill(context, page, sw, tStart) {
  const p0 = Date.now();
  await page.goto(`http://${DOMAINS[3]}/media.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  await page.evaluate(() => {
    const a = document.getElementById('player');
    if (a && a.paused) return a.play().catch(() => {});
  });
  await sleep(18000); // zero input while foreground audio plays

  await sw.evaluate(() => { self.__e2e5mTag = 'before_kill'; });
  const killedTargetId = await killSwViaCdp(context, page, sw.url());

  await sleep(42000); // zero input for remaining 42s while audio keeps playing & keepalive wakes SW
  const playing = await page.evaluate(() => {
    const a = document.getElementById('player');
    return Boolean(a && !a.paused && a.currentTime > 0);
  });
  assert(playing, 'Phase 4 audio must stay playing');
  const newSw = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker', { timeout: 10000 }));
  const tagAfter = await newSw.evaluate(() => self.__e2e5mTag || null);
  assert.strictEqual(tagAfter, null, 'SW must have restarted with fresh V8 isolate');
  return { phaseSec: (Date.now() - p0) / 1000, totalSwSec: (Date.now() - tStart) / 1000, newSw, killedTargetId };
}

async function main() {
  const { server, port } = await startTestServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e_5min_'));
  const consoleErrors = [];
  const lastErrors = [];
  let context;

  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      args: [
        '--headless=new',
        `--disable-extensions-except=${EXT_PATH}`,
        `--load-extension=${EXT_PATH}`,
        '--autoplay-policy=no-user-gesture-required',
        '--mute-audio',
        '--no-first-run',
        '--no-default-browser-check',
      ],
    });
    await setupDomainProxy(context, port);

    const attachSwLogs = (w) => {
      w.on('console', (m) => {
        if (m.text().includes('runtime.lastError')) lastErrors.push(m.text());
        if (m.type() === 'error') consoleErrors.push(`[SW] ${m.text()}`);
      });
    };
    const { sw, extId } = await getSw(context);
    attachSwLogs(sw);
    context.on('serviceworker', attachSwLogs);
    context.on('page', (p) => {
      p.on('pageerror', (e) => consoleErrors.push(`[PageErr] ${e.message}`));
      p.on('console', (m) => { if (m.text().includes('runtime.lastError')) lastErrors.push(m.text()); });
    });

    const page = context.pages()[0] || (await context.newPage());
    const tStart = Date.now();
    const phases = [];

    const r1 = await runPhase1ContinuousActive(page, tStart);
    await page.goto(`http://${DOMAINS[1]}/active.html`, { waitUntil: 'domcontentloaded' });
    await sleep(300);
    let snap = await readStorage(sw);
    phases.push({ phase: 'P1_60s_active', domain: DOMAINS[0], stopwatchSec: r1.phaseSec, extSec: getDomainFg(snap, DOMAINS[0]), totalSwSec: r1.totalSwSec, totalExtSec: sumAllFg(snap) });

    const r2 = await runPhase2IntermittentBursts(page, tStart);
    await page.goto(`http://${DOMAINS[2]}/scroll.html`, { waitUntil: 'domcontentloaded' });
    await sleep(300);
    snap = await readStorage(sw);
    phases.push({ phase: 'P2_60s_intermittent', domain: DOMAINS[1], stopwatchSec: r2.phaseSec, extSec: getDomainFg(snap, DOMAINS[1]), totalSwSec: r2.totalSwSec, totalExtSec: sumAllFg(snap) });

    const r3 = await runPhase3Scrolling120s(page, tStart);
    await page.goto(`http://${DOMAINS[3]}/media.html`, { waitUntil: 'domcontentloaded' });
    await sleep(300);
    snap = await readStorage(sw);
    phases.push({ phase: 'P3_120s_scroll', domain: DOMAINS[2], stopwatchSec: r3.phaseSec, extSec: getDomainFg(snap, DOMAINS[2]), totalSwSec: r3.totalSwSec, totalExtSec: sumAllFg(snap) });

    const r4 = await runPhase4MediaAndSwKill(context, page, sw, tStart);
    await flushViaPopup(context, extId);
    await sleep(700);
    snap = await readStorage(r4.newSw);
    const totalStopwatchSec = (Date.now() - tStart) / 1000;
    const totalExtFgSec = sumAllFg(snap);
    phases.push({ phase: 'P4_60s_media_sw_kill', domain: DOMAINS[3], stopwatchSec: r4.phaseSec, extSec: getDomainFg(snap, DOMAINS[3]), totalSwSec: totalStopwatchSec, totalExtSec: totalExtFgSec, killedTargetId: r4.killedTargetId });

    console.log('=== 5-MINUTE CONTINUOUS E2E STOPWATCH PARITY REPORT ===');
    for (const p of phases) console.log(p.phase, JSON.stringify(p));
    console.log('TOTAL:', JSON.stringify({ totalStopwatchSec, totalExtFgSec, diffSec: totalStopwatchSec - totalExtFgSec, consoleErrors: consoleErrors.length, lastErrorHits: lastErrors.length }));

    assert(totalStopwatchSec >= 300, `Total duration must be >= 300s, got ${totalStopwatchSec.toFixed(2)}s`);
    for (const p of phases) {
      assert(p.extSec >= p.stopwatchSec - 5, `${p.phase} undercounted: ext=${p.extSec}s vs sw=${p.stopwatchSec.toFixed(2)}s`);
    }
    assert(totalExtFgSec >= totalStopwatchSec - 12, `Total 5-min parity undercounted: ext=${totalExtFgSec}s vs sw=${totalStopwatchSec.toFixed(2)}s`);
    assert.strictEqual(lastErrors.length, 0, `Expected 0 runtime.lastError, got: ${lastErrors.join('; ')}`);
    console.log('ALL 5-MINUTE CONTINUOUS E2E ASSERTIONS PASSED!');
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('5-MIN E2E FAILED:', err);
  process.exit(1);
});
