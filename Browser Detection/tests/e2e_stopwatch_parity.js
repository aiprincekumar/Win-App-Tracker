/**
 * @file e2e_stopwatch_parity.js
 * Live-browser MV3 E2E parity suite comparing wall-clock stopwatch (Date.now())
 * against chrome.storage.local (activityData) and rendered popup/dashboard UI.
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

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function buildSilentWavBase64(durationSec = 2, sampleRate = 8000) {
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
  // Write low-amplitude tone so browser treats audio as non-silent audible stream
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 400);
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf.toString('base64');
}

function startLocalTestServer() {
  const wavB64 = buildSilentWavBase64(2, 8000);
  const routes = {
    '/active.html': `<!doctype html><html><head><title>E2E Active</title></head><body>
      <h1>Active Browsing</h1><a id="nextLink" href="/page2.html">Next</a></body></html>`,
    '/page2.html': `<!doctype html><html><head><title>E2E Page 2</title></head><body>
      <h1>Page 2 BFCache</h1></body></html>`,
    '/media.html': `<!doctype html><html><head><title>E2E Media</title></head><body>
      <h1>Foreground Media</h1>
      <audio id="player" controls loop autoplay src="data:audio/wav;base64,${wavB64}"></audio>
      <script>window.addEventListener('DOMContentLoaded', () => {
        const a = document.getElementById('player');
        if (a) a.play().catch(() => {});
      });</script></body></html>`,
    '/bg-media.html': `<!doctype html><html><head><title>E2E BG Media</title></head><body>
      <h1>Background Media</h1>
      <audio id="bgPlayer" controls loop autoplay src="data:audio/wav;base64,${wavB64}"></audio>
      <script>window.addEventListener('DOMContentLoaded', () => {
        const a = document.getElementById('bgPlayer');
        if (a) a.play().catch(() => {});
      });</script></body></html>`,
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const html = routes[urlPath] || routes['/active.html'];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function setupDomainProxy(context, port) {
  await context.route('http://e2e-*.example/**', async (route) => {
    const reqUrl = new URL(route.request().url());
    const localUrl = `http://127.0.0.1:${port}${reqUrl.pathname}${reqUrl.search}`;
    const res = await fetch(localUrl);
    const body = await res.text();
    await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
  });
}

async function getExtensionServiceWorker(context) {
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const m = sw.url().match(/chrome-extension:\/\/([a-z0-9]+)\//);
  assert(m && m[1], `Could not parse extension ID from SW URL: ${sw.url()}`);
  return { sw, extId: m[1] };
}

async function readStorageSnapshot(sw) {
  return sw.evaluate(async () => {
    const data = await chrome.storage.local.get([
      'media_sentinel_activity_data',
      'media_sentinel_media_history',
    ]);
    return {
      activityData: data.media_sentinel_activity_data || { domains: {} },
      mediaHistory: data.media_sentinel_media_history || [],
    };
  });
}

function getDomainSeconds(snapshot, domain, field = 'totalSeconds') {
  const domains = snapshot?.activityData?.domains || {};
  return Number(domains[domain]?.[field] || 0);
}

function getTodayTotalSeconds(snapshot) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayKey = `${y}-${m}-${d}`;
  const daily = snapshot?.activityData?.daily?.[todayKey];
  if (daily && typeof daily.totalSeconds === 'number') return daily.totalSeconds;
  const domains = snapshot?.activityData?.domains || {};
  return Object.values(domains).reduce(
    (sum, e) => sum + Number(e?.days?.[todayKey]?.seconds || e?.dateBreakdown?.[todayKey] || 0),
    0
  );
}

function parseUiDurationSeconds(text) {
  const s = String(text || '').trim();
  const hMatch = s.match(/(\d+)\s*h/);
  const mMatch = s.match(/(\d+)\s*m/);
  const sMatch = s.match(/(\d+)\s*s/);
  const hrs = hMatch ? parseInt(hMatch[1], 10) : 0;
  const mins = mMatch ? parseInt(mMatch[1], 10) : 0;
  const secs = sMatch ? parseInt(sMatch[1], 10) : 0;
  return hrs * 3600 + mins * 60 + secs;
}

async function flushViaPopupOpen(context, extId) {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
  await sleep(800);
  await p.close();
}

async function runScenarioActiveBrowsing(context, extId, page, sw, errors) {
  const domain = 'e2e-site-a.example';
  const before = getDomainSeconds(await readStorageSnapshot(sw), domain);
  const t0 = Date.now();
  await page.goto(`http://${domain}/active.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();

  for (let i = 0; i < 8; i++) {
    await page.mouse.move(100 + i * 15, 120 + i * 10);
    await page.mouse.click(110 + i * 5, 130);
    await sleep(1000);
  }
  const stopwatchSec = (Date.now() - t0) / 1000;
  await flushViaPopupOpen(context, extId);
  await sleep(600);
  const afterSnap = await readStorageSnapshot(sw);
  const after = getDomainSeconds(afterSnap, domain);
  const deltaSec = after - before;
  return { domain, stopwatchSec, extensionSec: deltaSec, diffSec: stopwatchSec - deltaSec, errors: errors.length };
}

async function runScenarioForegroundMedia(context, extId, page, sw) {
  const domain = 'e2e-media.example';
  const before = getDomainSeconds(await readStorageSnapshot(sw), domain);
  const t0 = Date.now();
  await page.goto(`http://${domain}/media.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  await page.evaluate(() => {
    const a = document.getElementById('player');
    if (a && a.paused) return a.play().catch(() => {});
  });
  await sleep(7000);
  const playing = await page.evaluate(() => {
    const a = document.getElementById('player');
    return Boolean(a && !a.paused && a.currentTime > 0);
  });
  const stopwatchSec = (Date.now() - t0) / 1000;
  await flushViaPopupOpen(context, extId);
  await sleep(600);
  const afterSnap = await readStorageSnapshot(sw);
  const after = getDomainSeconds(afterSnap, domain);
  const deltaSec = after - before;
  return { domain, playing, stopwatchSec, extensionSec: deltaSec, diffSec: stopwatchSec - deltaSec };
}

async function runScenarioTabSwitchAndBfcache(context, extId, page, sw, lastErrorHits) {
  const domain = 'e2e-site-b.example';
  const before = getDomainSeconds(await readStorageSnapshot(sw), domain);
  const t0 = Date.now();
  await page.goto(`http://${domain}/active.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  await sleep(2000);
  await page.click('#nextLink');
  await page.waitForURL(`http://${domain}/page2.html`);
  await sleep(2000);
  await page.goBack({ waitUntil: 'domcontentloaded' });
  await sleep(2000);

  const tab2 = await context.newPage();
  await tab2.goto(`http://e2e-site-a.example/active.html`, { waitUntil: 'domcontentloaded' });
  await tab2.bringToFront();
  await sleep(1500);
  await page.bringToFront();
  await sleep(1500);
  await tab2.close();

  const stopwatchSec = (Date.now() - t0) / 1000;
  await flushViaPopupOpen(context, extId);
  await sleep(600);
  const afterSnap = await readStorageSnapshot(sw);
  const after = getDomainSeconds(afterSnap, domain);
  const deltaSec = after - before;
  return { domain, stopwatchSec, extensionSec: deltaSec, lastErrorCount: lastErrorHits.length };
}

async function runScenarioIdleAndMultiWindow(context, extId, page, sw) {
  const domain = 'e2e-site-a.example';
  const before = getDomainSeconds(await readStorageSnapshot(sw), domain);
  await page.goto(`http://${domain}/active.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  await sleep(3000);
  const swCheck = await sw.evaluate(() => ({
    hasActiveDomain: typeof activeDomain !== 'undefined' ? activeDomain : null,
    isBrowserFocused: typeof isBrowserFocused !== 'undefined' ? isBrowserFocused : null,
  }));
  await flushViaPopupOpen(context, extId);
  await sleep(600);
  const after = getDomainSeconds(await readStorageSnapshot(sw), domain);
  return { domain, accruedSec: after - before, swState: swCheck };
}

async function runScenarioBackgroundMedia(context, extId, page, sw) {
  const bgDomain = 'e2e-bg-media.example';
  const fgDomain = 'e2e-site-a.example';
  const bgTab = await context.newPage();
  await bgTab.goto(`http://${bgDomain}/bg-media.html`, { waitUntil: 'domcontentloaded' });
  await bgTab.evaluate(() => {
    const a = document.getElementById('bgPlayer');
    if (a && a.paused) return a.play().catch(() => {});
  });
  await sleep(500);

  const snapBefore = await readStorageSnapshot(sw);
  const bgFgBefore = getDomainSeconds(snapBefore, bgDomain, 'foregroundSeconds');
  const bgMediaBefore = getDomainSeconds(snapBefore, bgDomain, 'backgroundMediaSeconds');
  const fgDomainBefore = getDomainSeconds(snapBefore, fgDomain, 'foregroundSeconds');

  await page.goto(`http://${fgDomain}/active.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();
  const t0 = Date.now();
  for (let i = 0; i < 5; i++) {
    await page.mouse.move(150 + i * 10, 150);
    await sleep(1000);
  }
  const stopwatchSec = (Date.now() - t0) / 1000;
  await flushViaPopupOpen(context, extId);
  await sleep(600);

  const snapAfter = await readStorageSnapshot(sw);
  const bgFgAfter = getDomainSeconds(snapAfter, bgDomain, 'foregroundSeconds');
  const bgMediaAfter = getDomainSeconds(snapAfter, bgDomain, 'backgroundMediaSeconds');
  const fgDomainAfter = getDomainSeconds(snapAfter, fgDomain, 'foregroundSeconds');
  const mediaSessionsInfo = await sw.evaluate(() => ({
    activeMediaCount: typeof activeMediaSessions !== 'undefined' ? activeMediaSessions.size : -1,
    mediaHistoryCount: Array.isArray(mediaHistory) ? mediaHistory.length : -1,
  }));
  await bgTab.close();
  return {
    stopwatchSec,
    fgDeltaSec: fgDomainAfter - fgDomainBefore,
    bgFgDeltaSec: bgFgAfter - bgFgBefore,
    bgMediaDeltaSec: bgMediaAfter - bgMediaBefore,
    mediaSessionsInfo,
  };
}

async function verifyRenderedUiParity(context, extId, sw) {
  const snap = await readStorageSnapshot(sw);
  const storageTodaySec = getTodayTotalSeconds(snap);

  const popupPage = await context.newPage();
  await popupPage.goto(`chrome-extension://${extId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  const popupText = await popupPage.evaluate(() => ({
    pillTodayTime: document.getElementById('pillTodayTime')?.textContent?.trim() || '',
    todayHeaderTimeText: document.getElementById('todayHeaderTimeText')?.textContent?.trim() || '',
  }));
  await popupPage.close();

  const dashPage = await context.newPage();
  await dashPage.goto(`chrome-extension://${extId}/dashboard/dashboard.html`, { waitUntil: 'domcontentloaded' });
  await sleep(1800);
  const dashText = await dashPage.evaluate(() => {
    const elToday = document.getElementById('trackMetricTodayTime');
    const elTotal = document.getElementById('trackMetricTotalTime');
    return {
      todayText: elToday?.textContent?.trim() || '',
      todayRawSec: Number(elToday?.dataset?.rawSec || 0),
      totalText: elTotal?.textContent?.trim() || '',
      totalRawSec: Number(elTotal?.dataset?.rawSec || 0),
      dataHubConnected: typeof dataHubConnected !== 'undefined' ? Boolean(dataHubConnected) : false,
    };
  });
  await dashPage.close();

  const popupParsedSec = parseUiDurationSeconds(popupText.pillTodayTime);
  return { storageTodaySec, popupText, popupParsedSec, dashText };
}

async function main() {
  const { server, port } = await startLocalTestServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e_sw_parity_'));
  const consoleErrors = [];
  const lastErrorHits = [];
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

    const { sw, extId } = await getExtensionServiceWorker(context);
    sw.on('console', (msg) => {
      const txt = msg.text();
      if (txt.includes('runtime.lastError')) lastErrorHits.push(txt);
      if (msg.type() === 'error') consoleErrors.push(`[SW] ${txt}`);
    });
    context.on('page', (p) => {
      p.on('pageerror', (err) => consoleErrors.push(`[PageErr] ${err.message}`));
      p.on('console', (msg) => {
        const txt = msg.text();
        if (txt.includes('runtime.lastError')) lastErrorHits.push(txt);
      });
    });

    const page = context.pages()[0] || (await context.newPage());
    const r1 = await runScenarioActiveBrowsing(context, extId, page, sw, consoleErrors);
    const r2 = await runScenarioForegroundMedia(context, extId, page, sw);
    const r3 = await runScenarioTabSwitchAndBfcache(context, extId, page, sw, lastErrorHits);
    const r4 = await runScenarioIdleAndMultiWindow(context, extId, page, sw);
    const r5 = await runScenarioBackgroundMedia(context, extId, page, sw);
    const ui = await verifyRenderedUiParity(context, extId, sw);

    console.log('=== E2E STOPWATCH PARITY REPORT ===');
    console.log('1. Active Browsing:', JSON.stringify(r1));
    console.log('2. Foreground Media:', JSON.stringify(r2));
    console.log('3. Tab Switch + BFCache:', JSON.stringify(r3));
    console.log('4. Multi-Window / Idle Boundary:', JSON.stringify(r4));
    console.log('5. Background Media Separation:', JSON.stringify(r5));
    console.log('6. Rendered UI Parity:', JSON.stringify(ui));
    console.log('Console Errors:', consoleErrors.length, 'lastError Hits:', lastErrorHits.length);

    assert(r1.extensionSec >= r1.stopwatchSec - 3, `Active browsing undercounted: ext=${r1.extensionSec}s vs sw=${r1.stopwatchSec.toFixed(2)}s`);
    assert(r2.playing, 'Foreground audio must be actively playing');
    assert(r2.extensionSec >= r2.stopwatchSec - 3, `Foreground media undercounted: ext=${r2.extensionSec}s vs sw=${r2.stopwatchSec.toFixed(2)}s`);
    assert(r3.extensionSec >= r3.stopwatchSec - 4, `Tab switch/BFCache undercounted: ext=${r3.extensionSec}s vs sw=${r3.stopwatchSec.toFixed(2)}s`);
    assert.strictEqual(lastErrorHits.length, 0, `Expected 0 Unchecked runtime.lastError, got: ${lastErrorHits.join('; ')}`);
    assert(r4.accruedSec >= 2, `Idle/focus boundary failed to accrue: ${r4.accruedSec}s`);
    assert(r5.fgDeltaSec >= r5.stopwatchSec - 3, `Foreground tab undercounted during bg media: ${r5.fgDeltaSec}s`);
    assert.strictEqual(r5.bgFgDeltaSec, 0, `Background media tab leaked into foregroundSeconds: ${r5.bgFgDeltaSec}s`);
    assert(r5.bgMediaDeltaSec >= 3, `Background media tracking did not accrue backgroundMediaSeconds: ${r5.bgMediaDeltaSec}s`);
    assert(ui.storageTodaySec > 0, 'Storage todayTotalSeconds must be > 0');
    if (ui.dashText.dataHubConnected) {
      assert(ui.popupParsedSec >= ui.storageTodaySec, `Popup UI < storage: popup=${ui.popupParsedSec}s vs storage=${ui.storageTodaySec}s`);
      assert(ui.dashText.todayRawSec >= ui.storageTodaySec, `Dashboard UI < storage: dash=${ui.dashText.todayRawSec}s vs storage=${ui.storageTodaySec}s`);
    } else {
      assert(Math.abs(ui.popupParsedSec - ui.storageTodaySec) <= 10, `Popup UI mismatch: popup=${ui.popupParsedSec}s vs storage=${ui.storageTodaySec}s`);
      assert(Math.abs(ui.dashText.todayRawSec - ui.storageTodaySec) <= 10, `Dashboard UI mismatch: dash=${ui.dashText.todayRawSec}s vs storage=${ui.storageTodaySec}s`);
    }

    console.log('ALL E2E STOPWATCH PARITY ASSERTIONS PASSED!');
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
