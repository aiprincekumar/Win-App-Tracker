/**
 * @file e2e_deep_realworld_parity.js
 * Deep real-browser E2E parity suite for MV3 extension:
 * 1. MV3 Service Worker kill (Target.closeTarget) & keepalive wake mid-session
 * 2. Cross-origin iframe + canvas editor + live public site (https://example.com)
 * 3. Data Hub live sync parity (Math.max(hub, local) in popup.html & dashboard.html)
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

function startTestServer() {
  const routes = {
    '/sw-parity.html': `<!doctype html><html><head><title>SW Kill Parity</title></head><body>
      <h1>SW Kill & Wake Test</h1><div id="log">ready</div></body></html>`,
    '/parent.html': `<!doctype html><html><head><title>Parent + Canvas + Iframe</title></head><body>
      <canvas id="ed" width="240" height="100" style="border:1px solid #333"></canvas>
      <iframe id="xframe" src="http://e2e-iframe.example/frame.html" width="320" height="140"></iframe>
      <script>
        const ctx = document.getElementById('ed').getContext('2d');
        ctx.fillStyle = '#0af'; ctx.fillRect(10, 10, 80, 40);
      </script></body></html>`,
    '/frame.html': `<!doctype html><html><head><title>Cross-Origin Frame</title></head><body>
      <input id="box" type="text" value="" placeholder="type here" />
      <button id="btn">Click</button></body></html>`,
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const p = (req.url || '/').split('?')[0];
      const html = routes[p] || routes['/sw-parity.html'];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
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

async function getActiveSw(context) {
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent('serviceworker', { timeout: 15000 });
  const m = sw.url().match(/chrome-extension:\/\/([a-z0-9]+)\//);
  assert(m && m[1], `Cannot parse extension ID from ${sw.url()}`);
  return { sw, extId: m[1] };
}

async function readActivityStorage(sw) {
  return sw.evaluate(async () => {
    const d = await chrome.storage.local.get(['media_sentinel_activity_data']);
    return d.media_sentinel_activity_data || { domains: {} };
  });
}

function getDomainFgSec(activityData, domain) {
  return Number(activityData?.domains?.[domain]?.foregroundSeconds || 0);
}

function getTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getStorageTodaySec(activityData) {
  const key = getTodayKey();
  const domains = activityData?.domains || {};
  return Object.values(domains).reduce((s, e) => s + Number(e?.days?.[key]?.seconds || 0), 0);
}

async function flushViaPopup(context, extId) {
  const p = await context.newPage();
  await p.goto(`chrome-extension://${extId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
  await sleep(800);
  await p.close();
}

async function killServiceWorkerViaCdp(context, page, swUrl) {
  const browser = context.browser();
  const cdp = browser ? await browser.newBrowserCDPSession() : await context.newCDPSession(page);
  const { targetInfos } = await cdp.send('Target.getTargets');
  const swTarget = targetInfos.find((t) => t.type === 'service_worker' && t.url === swUrl);
  assert(swTarget, `Service worker target not found for ${swUrl}`);
  await cdp.send('Target.closeTarget', { targetId: swTarget.targetId });
  await cdp.detach().catch(() => {});
  return swTarget.targetId;
}

async function runScenario1SwKillAndWake(context, page, sw, extId) {
  const domain = 'e2e-sw-parity.example';
  const before = getDomainFgSec(await readActivityStorage(sw), domain);
  const t0 = Date.now();
  await page.goto(`http://${domain}/sw-parity.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();

  // Phase 1: ~18s active browsing before SW kill
  for (let i = 0; i < 18; i++) {
    await page.mouse.move(80 + (i % 6) * 20, 100 + (i % 4) * 15);
    if (i % 4 === 0) await page.mouse.click(120, 120);
    await sleep(1000);
  }

  // Tag current SW isolate so we can prove V8 restart after Target.closeTarget
  await sw.evaluate(() => { self.__e2eSwInstanceTag = 'before_kill'; });

  // Force-close SW via CDP Target.closeTarget and wait for new SW on keepalive/heartbeat
  let newSwFromEvent = null;
  context.once('serviceworker', (w) => { newSwFromEvent = w; });
  const killedTargetId = await killServiceWorkerViaCdp(context, page, sw.url());

  // Phase 2: ~22s continued activity so content_media.js keepalive wakes SW back up
  for (let i = 0; i < 22; i++) {
    await page.mouse.move(140 + (i % 5) * 18, 130 + (i % 5) * 12);
    if (i % 3 === 0) await page.keyboard.press('Shift');
    await sleep(1000);
  }

  const swList = context.serviceWorkers();
  const newSw = newSwFromEvent || swList[0] || (await context.waitForEvent('serviceworker', { timeout: 10000 }));
  const tagAfter = await newSw.evaluate(() => self.__e2eSwInstanceTag || null);
  const stopwatchSec = (Date.now() - t0) / 1000;
  await flushViaPopup(context, extId);
  await sleep(700);
  const after = getDomainFgSec(await readActivityStorage(newSw), domain);
  const deltaSec = after - before;
  return {
    domain,
    killedTargetId,
    swRestarted: tagAfter === null,
    stopwatchSec,
    extensionSec: deltaSec,
    diffSec: stopwatchSec - deltaSec,
    newSw,
  };
}

async function runScenario2IframeAndPublicSite(context, page, sw, extId) {
  const parentDomain = 'e2e-parent.example';
  const beforeParent = getDomainFgSec(await readActivityStorage(sw), parentDomain);
  const t0 = Date.now();
  await page.goto(`http://${parentDomain}/parent.html`, { waitUntil: 'domcontentloaded' });
  await page.bringToFront();

  // Click canvas once, then type & click inside cross-origin iframe for ~12s
  await page.click('#ed');
  const frame = page.frameLocator('#xframe');
  for (let i = 0; i < 12; i++) {
    await frame.locator('#box').click();
    await frame.locator('#box').type('a');
    if (i % 3 === 0) await frame.locator('#btn').click();
    await sleep(1000);
  }
  const iframeStopwatchSec = (Date.now() - t0) / 1000;
  await flushViaPopup(context, extId);
  await sleep(600);
  const afterParent = getDomainFgSec(await readActivityStorage(sw), parentDomain);
  const iframeExtSec = afterParent - beforeParent;

  // Live public site check (gracefully skip only if offline)
  let publicResult = { skipped: false, domain: 'example.com', stopwatchSec: 0, extensionSec: 0 };
  const beforePub = getDomainFgSec(await readActivityStorage(sw), 'example.com');
  try {
    const pubT0 = Date.now();
    await page.goto('https://example.com', { waitUntil: 'domcontentloaded', timeout: 10000 });
    await page.bringToFront();
    for (let i = 0; i < 10; i++) {
      await page.mouse.move(100 + i * 10, 120);
      await sleep(1000);
    }
    publicResult.stopwatchSec = (Date.now() - pubT0) / 1000;
    await flushViaPopup(context, extId);
    await sleep(600);
    publicResult.extensionSec = getDomainFgSec(await readActivityStorage(sw), 'example.com') - beforePub;
  } catch (err) {
    publicResult.skipped = true;
    publicResult.reason = err.message;
  }

  return {
    parentDomain,
    iframeStopwatchSec,
    iframeExtSec,
    iframeDiffSec: iframeStopwatchSec - iframeExtSec,
    publicResult,
  };
}

function parseDurationTextSec(txt) {
  const s = String(txt || '').trim();
  const h = s.match(/(\d+)\s*h/);
  const m = s.match(/(\d+)\s*m/);
  const sec = s.match(/(\d+)\s*s/);
  return (h ? +h[1] * 3600 : 0) + (m ? +m[1] * 60 : 0) + (sec ? +sec[1] : 0);
}

function makeHubLagInitScript(hubSec) {
  const origSend = chrome.runtime.sendMessage.bind(chrome.runtime);
  const lagData = {
    today_seconds: hubSec,
    total_seconds: hubSec,
    daily_avg_seconds: hubSec,
    today_domains: [{ domain: 'e2e-sw-parity.example', total_seconds: hubSec, sessions: 1 }],
    all_time_domains: [{ domain: 'e2e-sw-parity.example', total_seconds: hubSec, sessions: 1 }],
  };
  chrome.runtime.sendMessage = (msg, ...rest) => {
    const cb = typeof rest[rest.length - 1] === 'function' ? rest[rest.length - 1] : null;
    if (msg && msg.type === 'GET_DASHBOARD_DATA') {
      const patch = (res) => { if (res && typeof res === 'object') res.dataHubConnected = true; return res; };
      if (cb) return origSend(msg, (res) => cb(patch(res)));
      return Promise.resolve(origSend(msg)).then(patch);
    }
    if (msg && msg.type === 'QUERY_DATA_HUB' && msg.query === 'ANALYTICS') {
      const mockRes = { success: true, data: lagData };
      if (cb) { setTimeout(() => cb(mockRes), 0); return undefined; }
      return Promise.resolve(mockRes);
    }
    return origSend(msg, ...rest);
  };
}

async function runScenario3DataHubLagParity(context, extId, sw) {
  const actData = await readActivityStorage(sw);
  const localTodaySec = getStorageTodaySec(actData);
  const laggingHubSec = 5;

  const popupPage = await context.newPage();
  await popupPage.addInitScript(makeHubLagInitScript, laggingHubSec);
  await popupPage.goto(`chrome-extension://${extId}/popup/popup.html`, { waitUntil: 'domcontentloaded' });
  await sleep(1400);
  const popupText = await popupPage.evaluate(() => ({
    pillTodayTime: document.getElementById('pillTodayTime')?.textContent?.trim() || '',
    todayHeaderTimeText: document.getElementById('todayHeaderTimeText')?.textContent?.trim() || '',
  }));
  await popupPage.close();

  const dashPage = await context.newPage();
  await dashPage.addInitScript(makeHubLagInitScript, laggingHubSec);
  await dashPage.goto(`chrome-extension://${extId}/dashboard/dashboard.html`, { waitUntil: 'domcontentloaded' });
  await sleep(1600);
  const dashText = await dashPage.evaluate(() => {
    const elToday = document.getElementById('trackMetricTodayTime');
    return {
      todayText: elToday?.textContent?.trim() || '',
      todayRawSec: Number(elToday?.dataset?.rawSec || 0),
    };
  });
  await dashPage.close();

  return {
    localTodaySec,
    laggingHubSec,
    popupText,
    popupParsedSec: parseDurationTextSec(popupText.pillTodayTime),
    dashText,
  };
}

async function main() {
  const { server, port } = await startTestServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e_deep_parity_'));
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
        const t = m.text();
        if (t.includes('runtime.lastError')) lastErrors.push(t);
        if (m.type() === 'error') consoleErrors.push(`[SW] ${t}`);
      });
    };
    const { sw, extId } = await getActiveSw(context);
    attachSwLogs(sw);
    context.on('serviceworker', attachSwLogs);
    context.on('page', (p) => {
      p.on('pageerror', (e) => consoleErrors.push(`[PageErr] ${e.message}`));
      p.on('console', (m) => {
        if (m.text().includes('runtime.lastError')) lastErrors.push(m.text());
      });
    });

    const page = context.pages()[0] || (await context.newPage());
    const s1 = await runScenario1SwKillAndWake(context, page, sw, extId);
    const activeSw = s1.newSw;
    const s2 = await runScenario2IframeAndPublicSite(context, page, activeSw, extId);
    const s3 = await runScenario3DataHubLagParity(context, extId, activeSw);

    console.log('=== E2E DEEP REAL-WORLD PARITY REPORT ===');
    console.log('1. SW Kill & Restart:', JSON.stringify({ ...s1, newSw: undefined }));
    console.log('2. Cross-Origin Iframe + Public Site:', JSON.stringify(s2));
    console.log('3. Data Hub Lagging Parity:', JSON.stringify(s3));
    console.log('Console Errors:', consoleErrors.length, 'lastError Hits:', lastErrors.length);

    assert(s1.swRestarted, 'Service worker must restart after CDP Target.closeTarget');
    assert(s1.extensionSec >= s1.stopwatchSec - 5, `SW kill/restart undercounted: ext=${s1.extensionSec}s vs sw=${s1.stopwatchSec.toFixed(2)}s`);
    assert(s2.iframeExtSec >= s2.iframeStopwatchSec - 3, `Cross-origin iframe undercounted: ext=${s2.iframeExtSec}s vs sw=${s2.iframeStopwatchSec.toFixed(2)}s`);
    if (!s2.publicResult.skipped) {
      assert(s2.publicResult.extensionSec >= s2.publicResult.stopwatchSec - 4, `Public site undercounted: ext=${s2.publicResult.extensionSec}s vs sw=${s2.publicResult.stopwatchSec.toFixed(2)}s`);
    }
    assert.strictEqual(lastErrors.length, 0, `Expected 0 runtime.lastError, got: ${lastErrors.join('; ')}`);
    assert(s3.popupParsedSec >= s3.localTodaySec - 2 && s3.popupParsedSec < 1000, `Popup showed wrong total (${s3.popupParsedSec}s vs local=${s3.localTodaySec}s)`);
    assert(s3.dashText.todayRawSec >= s3.localTodaySec - 2 && s3.dashText.todayRawSec < 1000, `Dashboard showed wrong total (${s3.dashText.todayRawSec}s vs local=${s3.localTodaySec}s)`);
    console.log('ALL DEEP REAL-WORLD E2E PARITY ASSERTIONS PASSED!');
  } finally {
    if (context) await context.close().catch(() => {});
    server.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('DEEP E2E FAILED:', err);
  process.exit(1);
});
