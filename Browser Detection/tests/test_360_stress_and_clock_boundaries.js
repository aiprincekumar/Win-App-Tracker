/**
 * 360-Degree Stress & Clock Boundary Test Suite (4 Batteries)
 * Covers clock jumps/NTP drift, multi-hour midnight soak & sub-second preservation,
 * concurrent saveStorageData() stress, and multi-window/DevTools/60s idle boundaries.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const bgCode = fs.readFileSync(path.join(rootDir, 'background.js'), 'utf8');
const guardCode = fs.readFileSync(path.join(rootDir, 'src', 'background', 'telemetry', 'foreground_tracking_guard.js'), 'utf8');
const reconcileCode = fs.readFileSync(path.join(rootDir, 'src', 'background', 'telemetry', 'timestamp_reconciliation.js'), 'utf8');

function extractFn(source, fnName) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${fnName}\\s*\\(`);
  const match = re.exec(source);
  assert(match, `Missing function ${fnName}`);
  const braceStart = source.indexOf('{', match.index);
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(match.index, i + 1);
  }
  throw new Error(`Unbalanced braces for ${fnName}`);
}

function loadTelemetryModules(nowRef) {
  const MockDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : [nowRef.value])); }
    static now() { return nowRef.value; }
  };
  const sandbox = { self: {}, globalThis: {}, Date: MockDate, Math, console: { warn: () => {}, log: () => {} } };
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(guardCode, sandbox);
  vm.runInContext(reconcileCode, sandbox);
  return { Guard: sandbox.ForegroundTrackingGuard, Rec: sandbox.TimestampReconciliation };
}

async function testClockJumpsAndNtpDrift() {
  const nowRef = { value: new Date(2026, 11, 6, 12, 0, 0, 0).getTime() };
  const { Guard, Rec } = loadTelemetryModules(nowRef);

  // Backward NTP clock jump (-30s): must never produce negative delta or corrupt anchor
  const futureAnchor = nowRef.value + 30000;
  const mono = Guard.resolveMonotonicLastCommitted(
    null,
    { activeDomain: 'github.com', getIntervalStartTime: () => futureAnchor },
    'github.com',
    nowRef.value
  );
  assert.strictEqual(mono, nowRef.value, 'Backward clock jump must clamp future intervalStartTime to now');

  const backDelta = Rec.calculateReconciledDelta({ lastCommittedTime: futureAnchor }, nowRef.value);
  assert.strictEqual(backDelta.deltaSeconds, 0, 'Backward clock jump must yield 0 deltaSeconds');
  assert.strictEqual(Number.isNaN(backDelta.deltaSeconds), false, 'Delta must never be NaN');

  // Forward jump: < 300s credits full elapsed, >= 300s triggers 15s sleep cap
  const normalJump = Rec.calculateReconciledDelta({ lastCommittedTime: nowRef.value - 120000 }, nowRef.value);
  assert.strictEqual(normalJump.isSleepGap, false);
  assert.strictEqual(normalJump.deltaSeconds, 120);

  const sleepJump = Rec.calculateReconciledDelta({ lastCommittedTime: nowRef.value - 400000 }, nowRef.value);
  assert.strictEqual(sleepJump.isSleepGap, true);
  assert.strictEqual(sleepJump.deltaSeconds, 15);
  console.log('Battery 1 PASS: Clock jumps (forward/backward) and NTP drift resilience');
}

async function testMultiHourSoakAndRollover() {
  const startMs = new Date(2026, 11, 6, 22, 30, 0, 0).getTime();
  const endMs = new Date(2026, 11, 7, 1, 30, 0, 0).getTime();
  const nowRef = { value: endMs };
  const { Rec } = loadTelemetryModules(nowRef);

  const activityData = { domains: {} };
  Rec.creditDomainTime(
    { activityData, scheduleStorageSave: () => {} },
    'developer.mozilla.org',
    10800,
    endMs,
    { startMs, endMs }
  );

  const entry = activityData.domains['developer.mozilla.org'];
  assert.strictEqual(entry.totalSeconds, 10800, '3-hour soak must total 10800s');
  assert.strictEqual(entry.days['2026-12-06'].seconds, 5400, 'Day 1 (22:30-00:00) must equal 5400s');
  assert.strictEqual(entry.days['2026-12-07'].seconds, 5400, 'Day 2 (00:00-01:30) must equal 5400s');
  assert.strictEqual(entry.days['2026-12-06'].hourlyBuckets[22].activeSeconds, 1800, 'Hour 22 must have 1800s');
  assert.strictEqual(entry.days['2026-12-06'].hourlyBuckets[23].activeSeconds, 3600, 'Hour 23 must have 3600s');
  assert.strictEqual(entry.days['2026-12-07'].hourlyBuckets[0].activeSeconds, 3600, 'Hour 0 must have 3600s');
  assert.strictEqual(entry.days['2026-12-07'].hourlyBuckets[1].activeSeconds, 1800, 'Hour 1 must have 1800s');

  // Sub-second remainder soak: 50 ticks of 250ms = 12.5s -> 12s credited + 0.5s preserved -> +500ms = 13s
  const commitSrc = extractFn(bgCode, 'commitActiveInterval');
  let tickMs = 1732400000000;
  let credited = 0;
  const subSandbox = {
    activeDomain: 'github.com',
    intervalStartTime: tickMs,
    isBrowserFocused: true,
    isUserActive: true,
    isTrackingPaused: false,
    isSystemLocked: false,
    isUserActivelyWatchingMedia: () => false,
    isActivelyWatchingMedia: () => false,
    matchesTrackingBlacklist: () => false,
    recordForegroundSeconds: (_d, sec) => { credited += sec; },
    scheduleStorageSave: () => {},
    _TimestampReconciliation: null,
    browserAPI: null,
    Date: class extends Date { static now() { return tickMs; } },
    Math
  };
  vm.createContext(subSandbox);
  vm.runInContext(commitSrc, subSandbox);
  for (let i = 0; i < 50; i++) { tickMs += 250; subSandbox.commitActiveInterval(); }
  assert.strictEqual(credited, 12, '50 x 250ms must credit 12s without losing sub-second remainders');
  tickMs += 500;
  subSandbox.commitActiveInterval();
  assert.strictEqual(credited, 13, 'Remaining 500ms + 500ms must complete the 13th second');
  console.log('Battery 2 PASS: 3-hour midnight/hour rollover soak & sub-second remainder preservation');
}

async function testConcurrentStorageFlushStress() {
  const saveSrc = extractFn(bgCode, 'saveStorageData');
  let inFlight = 0;
  let maxConcurrent = 0;
  let setCalls = 0;
  let lastWrittenSeconds = 0;

  const sandbox = {
    isStorageLoaded: true,
    isSaving: false,
    pendingStorageSave: false,
    mediaHistory: [],
    CONFIG: { STORAGE_KEY: 'activityData', MEDIA_HISTORY_STORAGE_KEY: 'mediaHistory', MAX_MEDIA_HISTORY: 500 },
    isInternalDomain: () => false,
    isInternalUrl: () => false,
    activityData: { domains: { 'stress.test': { totalSeconds: 0 } }, lastUpdated: 0 },
    browserAPI: {
      storage: {
        local: {
          set: async (payload) => {
            setCalls++;
            inFlight++;
            maxConcurrent = Math.max(maxConcurrent, inFlight);
            const snapshot = payload.activityData.domains['stress.test'].totalSeconds;
            await new Promise((r) => setTimeout(r, 8));
            lastWrittenSeconds = snapshot;
            inFlight--;
          }
        }
      }
    },
    scheduleStorageSave: (immediate) => { if (immediate) sandbox.saveStorageData(); },
    Date,
    console: { error: () => {} }
  };
  vm.createContext(sandbox);
  vm.runInContext(saveSrc, sandbox);

  const calls = [];
  for (let i = 1; i <= 25; i++) {
    sandbox.activityData.domains['stress.test'].totalSeconds = i;
    calls.push(sandbox.saveStorageData());
    if (i % 5 === 0) await new Promise((r) => setTimeout(r, 3));
  }
  await Promise.all(calls);
  await new Promise((r) => setTimeout(r, 40));

  assert.strictEqual(maxConcurrent, 1, 'Storage writes must be strictly serialized');
  assert(setCalls >= 2, 'Overlapping flushes must coalesce without dropping trailing write');
  assert.strictEqual(lastWrittenSeconds, 25, 'Final persisted totalSeconds must equal final in-memory value (25)');
  console.log(`Battery 3 PASS: 25 concurrent saveStorageData() calls serialized (${setCalls} writes, final=${lastWrittenSeconds}s)`);
}

async function testMultiWindowDevToolsAndIdleBoundaries() {
  const nowRef = { value: 1732400200000 };
  const { Guard } = loadTelemetryModules(nowRef);

  assert.strictEqual(Guard.isNonClobberWindow({ type: 'devtools', tabs: [] }), true, 'DevTools window must be non-clobber');
  assert.strictEqual(Guard.isNonClobberWindow({ id: 9, type: 'popup', tabs: [{ url: 'devtools://devtools/bundled/inspector.html' }] }), true);
  assert.strictEqual(Guard.isNonClobberWindow({ id: 10, type: 'popup', tabs: [{ url: 'https://youtube.com' }] }), false);
  assert.strictEqual(Guard.isNonClobberWindow({ type: 'normal', tabs: [{ url: 'https://github.com' }] }), false);

  // 60s idle boundary vs 59.999s active reading boundary
  const baseCtx = { isUserActive: false, isSystemLocked: false, isBrowserFocused: true, idleThresholdMs: 60000 };
  assert.strictEqual(Guard.shouldWakeOnRecentActivity({ timeSinceLastActivity: 59999 }, baseCtx), true, '59.999s should wake idle');
  assert.strictEqual(Guard.shouldWakeOnRecentActivity({ timeSinceLastActivity: 60000 }, baseCtx), false, '60.000s must not wake idle');

  assert.strictEqual(
    Guard.isMediaExemptionActive({ isSystemLocked: false, isActivelyWatchingMedia: () => true }),
    true,
    'Active foreground media must exempt from idle pause when unlocked'
  );
  assert.strictEqual(
    Guard.isMediaExemptionActive({ isSystemLocked: true, isActivelyWatchingMedia: () => true }),
    false,
    'System lock must block media exemption'
  );

  // Focus restore guard: redundant focus on same domain when not blurred must not reset intervalStartTime
  const focusSrc = extractFn(bgCode, 'handleWindowFocusRestore');
  assert(focusSrc.includes('wasBlurred || prevDomain !== domain'), 'Redundant focus guard must be present');
  console.log('Battery 4 PASS: Multi-window, DevTools non-clobber, and 60s idle/media boundaries');
}

async function run() {
  await testClockJumpsAndNtpDrift();
  await testMultiHourSoakAndRollover();
  await testConcurrentStorageFlushStress();
  await testMultiWindowDevToolsAndIdleBoundaries();
  console.log('\nALL 4/4 360-DEGREE STRESS & CLOCK BOUNDARY BATTERIES PASSED!');
}

run().catch((err) => {
  console.error('STRESS TEST FAILURE:', err);
  process.exit(1);
});
