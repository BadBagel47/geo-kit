// Unit tests for the pure parts. Run with: npm test (builds first, then node --test).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { GeoKit, HeadingAccuracyEstimator, accuracyCone, OrientationTracker, ZoneMonitor, SessionTrace, StreamComparison, FrozenWindows, continuousAngle, distanceMeters, bearingDegrees, relativeBearing, angleDelta, getGuidance, en, sv, getTexts, fill } from '../dist/index.js';
import { matrixFromEuler } from '../dist/math.js';
import { magneticDeclination, decimalYear } from '../dist/wmm.js';

const close = (actual, expected, tolerance = 0.5, message = '') =>
  assert.ok(Math.abs(angleDelta(expected, actual)) <= tolerance, `${message} expected ${expected}, got ${actual}`);

// Rotation about the device's own z axis (screen normal), e.g. tilting a held-up phone like a steering wheel.
function withScreenRoll(m, rollDeg) {
  const r = rollDeg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const rz = [c, -s, 0, s, c, 0, 0, 0, 1];
  const out = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out.push(m[i * 3] * rz[j] + m[i * 3 + 1] * rz[3 + j] + m[i * 3 + 2] * rz[6 + j]);
  return out;
}
const euler = (alpha, beta, gamma, extra = {}) => ({ alpha, beta, gamma, absolute: true, ...extra });

test('map mode: flat phone follows the top edge', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 0 });
  close(t.pushEuler(euler(0, 0, 0), 0).heading, 0);
  close(t.pushEuler(euler(90, 0, 0), 10).heading, 270, 0.5, 'alpha increases counter-clockwise');
  close(t.pushEuler(euler(-45, 0, 0), 20).heading, 45);
});

test('map mode: tilting and rolling keep the heading until the phone is nearly upright', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 0 });
  for (let beta = 0; beta <= 70; beta += 5) for (const gamma of [-30, 0, 30]) {
    const out = t.pushEuler(euler(0, beta, gamma), beta * 10);
    assert.equal(out.valid, true, `beta ${beta} gamma ${gamma}`);
    close(out.heading, 0, 0.5, `beta ${beta} gamma ${gamma}`);
  }
  const upright = t.pushEuler(euler(0, 88, 0), 2000);
  assert.equal(upright.valid, false);
  assert.equal(upright.hint, 'hold-flatter');
  close(upright.heading, 0, 0.5, 'last heading is held');
  const faceDown = t.pushEuler(euler(0, 180, 0), 2100);
  assert.equal(faceDown.valid, false, 'screen facing down is not a map pose');
});

test('map mode: landscape uses the visible top edge', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 0 });
  close(t.pushEuler(euler(0, 0, 0), 0, 90).heading, 90);
  close(t.pushEuler(euler(0, 0, 0), 10, 270).heading, 270);
});

test('aim mode: the back of the phone gives the heading, with no flips past upright', () => {
  const t = new OrientationTracker({ mode: 'aim', pitch: true, smoothingMs: 0 });
  for (let beta = 30; beta <= 150; beta += 1) {
    const out = t.pushEuler(euler(0, beta, 0), beta * 10);
    close(out.heading, 0, 0.5, `beta ${beta}`);
    assert.ok(Math.abs(out.pitch - (beta - 90)) < 0.5, `pitch at beta ${beta} was ${out.pitch}`);
  }
});

test('aim mode: steering-wheel tilt does not change the heading', () => {
  const t = new OrientationTracker({ mode: 'aim', smoothingMs: 0 });
  for (const roll of [-40, -20, 0, 20, 40]) {
    const out = t.pushMatrix(withScreenRoll(matrixFromEuler(30, 80, 0), roll), roll + 100);
    close(out.heading, 330, 0.5, `roll ${roll}`);
  }
});

test('aim mode: no jumps while tilting with the phone rolled sideways (blaster regression)', () => {
  const t = new OrientationTracker({ mode: 'aim', smoothingMs: 0 });
  let previous = null;
  for (let beta = 30; beta <= 120; beta += 1) {
    const { heading } = t.pushEuler(euler(0, beta, 25), beta * 10);
    if (previous !== null) assert.ok(Math.abs(angleDelta(previous, heading)) < 1, `step at beta ${beta}: ${previous} -> ${heading}`);
    previous = heading;
  }
});

test('aim mode without pitch asks to hold the phone up or lower it', () => {
  const t = new OrientationTracker({ mode: 'aim', smoothingMs: 0 });
  const flat = t.pushEuler(euler(0, 5, 0), 0);
  assert.equal(flat.valid, false); assert.equal(flat.hint, 'hold-up'); assert.equal(flat.pitch, null);
  const up = t.pushEuler(euler(0, 90, 0), 100);
  assert.equal(up.valid, true); assert.equal(up.hint, null);
  const sky = t.pushEuler(euler(0, 170, 0), 200);
  assert.equal(sky.valid, false); assert.equal(sky.hint, 'hold-lower');
});

test('aim mode with pitch keeps pitch near the zenith and holds the heading', () => {
  const t = new OrientationTracker({ mode: 'aim', pitch: true, smoothingMs: 0 });
  close(t.pushEuler(euler(90, 120, 0), 0).heading, 270);
  const zenith = t.pushEuler(euler(0, 179, 0), 50);
  assert.equal(zenith.valid, false);
  assert.equal(zenith.hint, null);
  close(zenith.heading, 270, 0.5, 'heading held at the zenith');
  assert.ok(zenith.pitch > 85);
});

test('iOS: arbitrary alpha zero is corrected with webkitCompassHeading, flat and upright', () => {
  for (const mode of ['map', 'aim']) {
    const t = new OrientationTracker({ mode, smoothingMs: 0 });
    const zero = 123; // iOS relative alpha starts at an arbitrary angle
    for (const [trueAlpha, beta] of mode === 'map' ? [[0, 10], [300, 20], [200, 60]] : [[0, 60], [300, 90], [200, 110]]) {
      const out = t.pushEuler({ alpha: trueAlpha + zero, beta, gamma: 0, absolute: false, compassHeading: (360 - trueAlpha) % 360, compassAccuracy: 10 }, beta * 1000);
      close(out.heading, (360 - trueAlpha) % 360, 1, `${mode} alpha ${trueAlpha}`);
    }
  }
});

test('iOS: poor accuracy is flagged for calibration', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 0 });
  const out = t.pushEuler({ alpha: 0, beta: 0, gamma: 0, absolute: false, compassHeading: 0, compassAccuracy: 40 }, 0);
  assert.equal(out.needsCalibration, true);
});

test('relative-only samples are ignored (no north reference)', () => {
  const t = new OrientationTracker({ mode: 'map' });
  assert.equal(t.pushEuler({ alpha: 10, beta: 0, gamma: 0, absolute: false }, 0), null);
});

test('smoothing averages across north without swinging through south', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 200 });
  let out;
  for (let i = 0; i < 40; i++) out = t.pushEuler(euler(i % 2 ? 2 : -2, 0, 0), i * 16);
  close(out.heading, 0, 2);
});

test('manual north alignment offsets the heading', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 0 });
  t.pushEuler(euler(-40, 0, 0), 0);
  t.setUserOffset(-t.rawHeading());
  close(t.pushEuler(euler(-40, 0, 0), 10).heading, 0);
  close(t.pushEuler(euler(-130, 0, 0), 20).heading, 90);
});

test('geo helpers', () => {
  const a = { lat: 59.8586, lon: 17.6389 };
  assert.ok(Math.abs(distanceMeters(a, { lat: 59.8586 + 0.001, lon: 17.6389 }) - 111.2) < 0.5);
  close(bearingDegrees(a, { lat: 59.87, lon: 17.6389 }), 0);
  close(bearingDegrees(a, { lat: 59.8586, lon: 17.66 }), 90, 0.1);
  assert.equal(relativeBearing(350, 10), 20);
  assert.equal(relativeBearing(10, 350), -20);
});

const fix = (metresNorth, t, accuracy = 5) => ({ lat: 59.8586 + metresNorth / 111195, lon: 17.6389, accuracy, timestamp: t, speed: null, course: null, altitude: null });

test('zone: needs several fresh fixes to enter, and grace to leave', () => {
  const z = new ZoneMonitor({ center: { lat: 59.8586, lon: 17.6389 }, radius: 15, exitRadius: 35 });
  assert.equal(z.update(fix(10, 1000), 1000).inside, false);
  assert.equal(z.update(fix(40, 1500), 1500).inside, false, 'a jump outside resets the count');
  z.update(fix(10, 2000), 2000); z.update(fix(12, 3000), 3000);
  const entered = z.update(fix(8, 4000), 4000);
  assert.equal(entered.entered, true);
  assert.equal(z.update(fix(30, 5000), 5000).inside, true, 'still inside below exitRadius');
  assert.equal(z.update(fix(50, 6000), 6000).inside, true, 'grace period');
  const left = z.update(fix(50, 8100), 8100);
  assert.equal(left.exited, true);
});

test('zone: inaccurate and old fixes are ignored', () => {
  const z = new ZoneMonitor({ center: { lat: 59.8586, lon: 17.6389 }, requiredFixes: 1 });
  assert.equal(z.update(fix(0, 1000, 80), 1000).inside, false);
  assert.equal(z.update(fix(0, 1000), 20000).inside, false);
  assert.equal(z.update(fix(0, 21000), 21000).entered, true);
});

const baseState = (patch = {}) => ({
  started: true, mode: 'map', pitchEnabled: false,
  device: { ios: false, android: true, mobile: true, secure: true, motionNeedsTap: false },
  location: { status: 'ok', fix: fix(0, Date.now()), permission: 'granted' },
  compass: { status: 'ok', heading: 10, pitch: null, hint: null, accuracy: null, needsCalibration: false, source: 'orientation', aligned: false, needsGesture: false },
  direction: { heading: 10, pitch: null, source: 'compass' },
  ...patch,
});

test('guidance: screens follow the state', () => {
  assert.equal(getGuidance(baseState({ started: false })).screen, 'intro');
  assert.equal(getGuidance(baseState({ started: false, device: { ...baseState().device, mobile: false } })).screen, 'desktop');
  assert.equal(getGuidance(baseState()).screen, null);
  assert.equal(getGuidance(baseState({ location: { status: 'denied', fix: null, permission: 'denied' } })).screen, 'location-denied');
  assert.equal(getGuidance(baseState({ location: { status: 'searching', fix: null, permission: 'granted' } })).screen, 'waiting');
  assert.equal(getGuidance(baseState({ location: { status: 'searching', fix: null, permission: 'granted' } }), { waitForFix: false }).bar, 'searching');
});

test('guidance: optional compass problems can be dismissed, required ones cannot', () => {
  const state = baseState({ compass: { ...baseState().compass, status: 'denied', heading: null } });
  assert.equal(getGuidance(state).screen, 'compass-denied');
  assert.equal(getGuidance(state, { dismissed: new Set(['compass-denied']) }).screen, null);
  assert.equal(getGuidance(state, { dismissed: new Set(['compass-denied']) }).bar, 'no-compass');
  assert.equal(getGuidance(state, { requireCompass: true, dismissed: new Set(['compass-denied']) }).screen, 'compass-denied');
});

test('guidance: pose hints and weak GPS appear in the bar', () => {
  const pose = baseState({ compass: { ...baseState().compass, status: 'pose', hint: 'hold-flatter' } });
  assert.equal(getGuidance(pose).bar, 'flatter');
  const weak = baseState({ location: { status: 'weak', fix: fix(0, Date.now(), 40), permission: 'granted' } });
  const g = getGuidance(weak);
  assert.equal(g.bar, 'weak'); assert.equal(g.values.accuracy, 40);
});

test('texts: every language has every key, and overrides work', () => {
  assert.deepEqual(Object.keys(sv).sort(), Object.keys(en).sort());
  const t = getTexts('sv', { app: 'Spökjakten' });
  assert.equal(fill(t.introBody, { app: t.app }), 'Spökjakten använder telefonens sensorer när du spelar utomhus.');
  assert.equal(getTexts('xx').introTitle, en.introTitle);
});

const desktop = { ios: false, android: false, mobile: false, secure: true, motionNeedsTap: false };
const coarse = (since) => ({ status: 'weak', fix: fix(0, Date.now(), 900), permission: 'granted', coarseSince: since });

test('no-GPS policy: computers before start', () => {
  const s = baseState({ started: false, device: desktop });
  assert.equal(getGuidance(s).screen, 'desktop');
  assert.equal(getGuidance(s, { noGps: 'block', dismissed: new Set(['desktop']) }).screen, 'desktop', 'block cannot be dismissed');
  assert.equal(getGuidance(s, { noGps: 'allow' }).screen, 'intro');
});

test('no-GPS policy: coarse position on a computer', () => {
  const now = Date.now();
  const s = baseState({ device: desktop, location: coarse(now), compass: null });
  assert.equal(getGuidance(s, { now }).screen, 'no-gps');
  const dismissed = getGuidance(s, { now, dismissed: new Set(['no-gps']) });
  assert.equal(dismissed.screen, null); assert.equal(dismissed.bar, 'coarse'); assert.equal(dismissed.values.accuracy, 900);
  assert.equal(getGuidance(s, { now, noGps: 'block', dismissed: new Set(['no-gps']) }).screen, 'no-gps');
  assert.equal(getGuidance(s, { now, noGps: 'allow' }).bar, 'coarse');
});

test('no-GPS policy: phones get a grace period for slow GPS starts', () => {
  const now = Date.now();
  assert.equal(getGuidance(baseState({ location: coarse(now - 5000) }), { now }).screen, null);
  assert.equal(getGuidance(baseState({ location: coarse(now - 31000) }), { now }).screen, 'no-gps');
});

test('no-GPS policy: computers without compass get no phone troubleshooting', () => {
  const s = baseState({ device: desktop, compass: { ...baseState().compass, status: 'missing', heading: null } });
  const warn = getGuidance(s);
  assert.equal(warn.screen, null); assert.equal(warn.bar, 'no-compass-device');
  assert.equal(getGuidance(s, { noGps: 'block' }).screen, 'no-compass-device');
  assert.equal(getGuidance(s, { requireCompass: true }).screen, 'no-compass-device');
});

test('continuousAngle turns the short way across north', () => {
  assert.equal(continuousAngle(null, 10), 10);
  assert.equal(continuousAngle(359, 1), 361);
  assert.equal(continuousAngle(-359, -1), -361);
  assert.equal(continuousAngle(720, 10), 730);
});

test('WMM2025 declination matches NOAA test values', () => {
  // A sample of NOAA's official WMM2025 test values: [year, altitude km, lat, lon, declination].
  const rows = [
    [2025, 94, -29, -110, 15.74],
    [2025.5, 8, -66, 17, -33.14],
    [2026, 33, -3, -147, 9.71],
    [2026.5, 12, -82, -68, 29.79],
    [2026.5, 86, -11, 167, 10.24],
    [2027, 38, 27, -169, 8.48],
    [2027.5, 73, -72, 95, -102.64],
    [2028, 86, -85, -79, 41.09],
    [2028.5, 68, -58, 156, 41.57],
    [2028.5, 95, 30, 28, 4.56],
    [2029, 90, -55, -171, 38.65],
    [2029.5, 66, -21, 32, -14.63],
  ];
  for (const [year, alt, lat, lon, expected] of rows) {
    const actual = magneticDeclination(lat, lon, year, alt);
    assert.ok(Math.abs(actual - expected) < 0.01, `${year} ${lat},${lon}: expected ${expected}, got ${actual}`);
  }
  assert.ok(Math.abs(decimalYear(new Date(Date.UTC(2026, 6, 2, 12))) - 2026.5) < 0.01);
});

// iOS-style sample: relative alpha with an arbitrary zero plus the compass heading.
const iosSample = (trueAlpha, zero, beta = 10) =>
  ({ alpha: trueAlpha + zero, beta, gamma: 0, absolute: false, compassHeading: (360 - trueAlpha) % 360, compassAccuracy: 10 });

test('iOS: a large offset change glides instead of stepping (D-015)', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 0 });
  let time = 0, out;
  for (; time < 500; time += 16) out = t.pushEuler(iosSample(0, 123), time);
  close(out.heading, 0, 0.5);
  // The compass reading moves 116° while the phone is still (as when a disturbed compass
  // recovers; noxari's report had corrections of 55° and 116°).
  let previous = out.heading, largest = 0, movedAt = null;
  const start = time;
  for (; time < start + 4000; time += 16) {
    out = t.pushEuler({ ...iosSample(0, 123), compassHeading: 116 }, time);
    const step = Math.abs(angleDelta(previous, out.heading));
    if (step > largest) largest = step;
    if (movedAt === null && step > 0) movedAt = time - start;
    previous = out.heading;
  }
  assert.ok(movedAt >= 1000, `the change must persist for a second first, moved after ${movedAt} ms`);
  assert.ok(largest < 4, `largest single step was ${largest}°`);
  close(out.heading, 116, 1, 'converged after the glide');
});

test('iOS: a short burst of bad compass readings is still ignored', () => {
  const t = new OrientationTracker({ mode: 'map', smoothingMs: 0 });
  let time = 0, out;
  for (; time < 500; time += 16) out = t.pushEuler(iosSample(0, 50), time);
  for (let i = 0; i < 20; i++, time += 16) out = t.pushEuler({ ...iosSample(0, 50), compassHeading: 90 }, time);
  close(out.heading, 0, 0.5, 'bad readings for 0.3 s do not move the heading');
  for (let i = 0; i < 20; i++, time += 16) out = t.pushEuler(iosSample(0, 50), time);
  close(out.heading, 0, 0.5);
});

test('session trace: about one row per interval, capped, with the largest step (F-012)', () => {
  const trace = new SessionTrace(1000, 5, 3);
  let calls = 0;
  const snap = heading => () => { calls++; return { heading, compass: 'ok' }; };
  assert.equal(trace.sample(0, snap(10)), true);
  assert.equal(trace.sample(400, snap(11)), false, 'too soon');
  assert.equal(calls, 1, 'snapshot only built when a row is stored');
  trace.noteHeading(10); trace.noteHeading(12); trace.noteHeading(350); trace.noteHeading(350);
  assert.equal(trace.sample(1000, snap(350)), true);
  let { trace: exported } = trace.export();
  assert.deepEqual(exported.columns, ['t', 'heading', 'compass', 'updates', 'step']);
  assert.deepEqual(exported.rows[1], [1000, 350, 'ok', 3, 22]);
  for (let t = 2000; t <= 9000; t += 1000) trace.sample(t, snap(1));
  exported = trace.export().trace;
  assert.equal(exported.rows.length, 5);
  assert.equal(exported.rows[0][0], 5000, 'oldest rows are dropped first');
  assert.equal(exported.rows[4][3], 0, 'counters reset for each row');
});

test('session trace: transitions are kept with their time', () => {
  const trace = new SessionTrace(1000, 5, 3);
  trace.transition(100, 'compass', 'waiting', 'ok');
  trace.transition(200, 'compass', 'ok', 'ok');
  trace.transition(61000, 'compass', 'ok', 'stale');
  assert.deepEqual(trace.export().transitions, [
    { t: 100, what: 'compass', from: 'waiting', to: 'ok' },
    { t: 61000, what: 'compass', from: 'ok', to: 'stale' },
  ]);
  for (let i = 0; i < 5; i++) trace.transition(70000 + i, 'hint', i, i + 1);
  assert.equal(trace.export().transitions.length, 3);
});

test('stream comparison: offset between the north-referenced and relative streams (F-013)', () => {
  for (const [mode, beta] of [['map', 20], ['aim', 80]]) {
    const c = new StreamComparison(mode);
    assert.deepEqual(c.get(), { offset: null, pitchDifference: null });
    c.pushAbsolute(0, beta, 5, 1000);
    c.pushRelative(50, beta, 5, 1020);
    assert.equal(c.get().offset, 50, mode);
    assert.equal(c.get().pitchDifference, 0, mode);
    // Turning the phone moves both streams together: the offset stays.
    c.pushAbsolute(200, beta, 5, 2000);
    c.pushRelative(250, beta, 5, 2010);
    assert.equal(c.get().offset, 50, mode);
    // A pair too far apart in time is not compared.
    c.pushAbsolute(200, beta, 5, 3000);
    assert.equal(c.get().offset, null, mode);
  }
  const up = new StreamComparison('aim');
  up.pushAbsolute(0, 179, 0, 0); up.pushRelative(50, 179, 0, 5);
  assert.equal(up.get().offset, null, 'no heading offset when pointing straight up');
  assert.equal(up.get().pitchDifference, 0);
});

test('relative samples never change the reported heading (F-013)', () => {
  const t = new OrientationTracker({ mode: 'aim', pitch: true, smoothingMs: 0 });
  const before = t.pushEuler(euler(30, 90, 0), 0);
  assert.equal(t.pushEuler({ alpha: 200, beta: 40, gamma: 10, absolute: false }, 10), null);
  const after = t.pushEuler(euler(30, 90, 0), 20);
  assert.equal(after.heading, before.heading);
  assert.equal(after.pitch, before.pitch);
});

test('frozen windows: before and after readings, bursts share a window, first and newest kept (F-019)', () => {
  const w = new FrozenWindows(3, 3, 2, 5000);
  const recent = [1, 2, 3, 4, 5].map(t => ({ t }));
  assert.equal(w.freeze(100, 'compass:stale', recent), true);
  assert.equal(w.freeze(150, 'compass:pose', recent), false, 'a trigger while collecting joins the open window');
  const own = new FrozenWindows();
  own.freeze(0, 'a', recent);
  assert.equal(own.freeze(10, 'marked', recent, true), true, 'a marked moment gets its own window');
  w.noteSample({ t: 200 }, 200); w.noteSample({ t: 210 }, 210); w.noteSample({ t: 220 }, 220);
  let { windows, windowTriggers } = w.export();
  assert.equal(windowTriggers, 2);
  assert.equal(windows.length, 1);
  assert.deepEqual(windows[0].before.map(s => s.t), [3, 4, 5], 'only the last readings before');
  assert.deepEqual(windows[0].after.map(s => s.t), [200, 210], 'after is capped');
  assert.deepEqual(windows[0].also, [{ t: 150, reason: 'compass:pose' }]);
  // A window stops collecting after afterMs even without readings (a silent compass).
  w.freeze(10000, 'b', recent);
  assert.equal(w.freeze(16000, 'c', recent), true, 'the silent window closed after 5 s');
  w.freeze(30000, 'd', recent);
  windows = w.export().windows;
  assert.deepEqual(windows.map(x => x.reason), ['compass:stale', 'c', 'd'], 'the first and the newest are kept');
});

/**
 * A minimal browser for GeoKit in Node: window and document as event targets, a controllable
 * clock (performance.now and timers) and orientation events. Restore it when done.
 */
function fakeBrowser() {
  let now = 1000;
  const win = Object.assign(new EventTarget(), { isSecureContext: true, DeviceOrientationEvent: function DeviceOrientationEvent() {}, screen: { orientation: { angle: 0 } } });
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const perf = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  globalThis.window = win; globalThis.document = doc;
  Object.defineProperty(globalThis, 'performance', { configurable: true, value: { now: () => now } });
  mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  return {
    absolute: (alpha, beta, gamma = 0) => win.dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { alpha, beta, gamma, absolute: true })),
    relative: (alpha, beta, gamma = 0) => win.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha, beta, gamma, absolute: false })),
    advance(ms) { now += ms; mock.timers.tick(ms); },
    restore() { mock.timers.reset(); delete globalThis.window; delete globalThis.document; Object.defineProperty(globalThis, 'performance', perf); },
  };
}

test('regression, noxari report case: a drifting relative stream never moves the heading (F-020, D-001)', () => {
  const b = fakeBrowser();
  try {
    const kit = new GeoKit({ heading: 'aim', location: false });
    kit.start();
    // The compass is steady at 311°; the relative stream drifts 116° away from it over 30 s
    // (noxari's report: offset 166° -> 282°). 20 readings a second from each stream.
    let previous = null, largest = 0, firstOffset = null, lastOffset = null;
    const statuses = new Set();
    for (let t = 0; t <= 30000; t += 50) {
      const drift = Math.min(116, t / 100);
      b.relative(49 + 166 + drift, 80);
      b.absolute(49, 80);
      b.advance(50);
      const s = kit.getState();
      statuses.add(s.compass.status);
      if (previous !== null) largest = Math.max(largest, Math.abs(angleDelta(previous, s.direction.heading)));
      previous = s.direction.heading;
      const offset = kit.getDiagnostics().offset;
      if (offset !== null) { firstOffset ??= offset; lastOffset = offset; }
    }
    assert.ok(largest < 0.5, `largest step between readings was ${largest}°`);
    close(previous, 311, 0.5, 'still the compass heading');
    assert.deepEqual([...statuses], ['ok'], 'no change of status');
    // The relative stream really was read (for diagnostics), and it drifted.
    close(Math.abs(angleDelta(firstOffset, lastOffset)), 116, 2, 'recorded drift');
    kit.destroy();
  } finally { b.restore(); }
});

test('report: frozen windows around a silent compass, a large step and a marked moment (F-019)', () => {
  const b = fakeBrowser();
  try {
    const kit = new GeoKit({ heading: 'aim', location: false });
    kit.start();
    for (let i = 0; i < 100; i++) { b.absolute(49, 80); b.advance(50); }
    // The compass falls silent for 4 s: stale after 3 s.
    b.advance(4000);
    assert.equal(kit.getState().compass.status, 'stale');
    for (let i = 0; i < 150; i++) { b.absolute(49, 80); b.advance(50); }
    // A sudden 90° change of the compass reading.
    for (let i = 0; i < 150; i++) { b.absolute(139, 80); b.advance(50); }
    kit.markProblem('needle looked wrong');
    for (let i = 0; i < 20; i++) { b.absolute(139, 80); b.advance(50); }
    const report = kit.exportReport();
    assert.equal(report.reportVersion, 3);
    assert.deepEqual(report.windows.map(w => w.reason.replace(/\d+°/, 'N°')), ['compass:stale', 'heading-step N°', 'marked: needle looked wrong']);
    const [stale, step, marked] = report.windows;
    assert.equal(stale.before.length, 100, 'the readings before the compass went silent');
    assert.equal(stale.after.length, 100, 'and the ones after it came back');
    assert.ok(stale.before.every(s => s.t <= stale.t) && stale.after.every(s => s.t >= stale.t));
    assert.deepEqual([step.before.length, step.after.length], [200, 100]);
    assert.equal(marked.after.length, 20, 'still collecting');
    assert.ok(report.windowTriggers >= 3);
    kit.destroy();
  } finally { b.restore(); }
});

// Deterministic noise in -1..1 (a fixed sequence, so the tests never flake).
const noise = (() => { let x = 12345; return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 1073741824 - 1; }; })();

test('accuracy estimate: steady heading gives the 10° floor, wavering widens it (F-022)', () => {
  const e = new HeadingAccuracyEstimator();
  let out = null;
  for (let t = 0; t <= 2000; t += 50) out = e.push(359.5 + (t % 100 ? 0.4 : -0.4), t);
  assert.equal(out, 10, 'still and steady across north: the floor');
  const shaky = new HeadingAccuracyEstimator();
  // Uniform noise of ±15° has a standard deviation of about 8.7°, so about ±17°.
  for (let t = 0; t <= 3000; t += 50) out = shaky.push(100 + 15 * noise(), t);
  assert.ok(out >= 13 && out <= 22, `wavering ±15°: estimate ${out}`);
});

test('accuracy estimate: a steady turn is not spread; it falls back slowly after a burst (F-022)', () => {
  const e = new HeadingAccuracyEstimator();
  let out = null;
  for (let t = 0; t <= 3000; t += 50) out = e.push((t / 1000) * 90 % 360, t);
  assert.equal(out, 10, 'turning at 90°/s without wavering');
  for (let t = 3050; t <= 4500; t += 50) out = e.push(270 + 40 * noise(), t);
  const wide = out;
  assert.ok(wide > 30, `burst: ${wide}`);
  for (let t = 4550; t <= 5000; t += 50) out = e.push(270, t);
  assert.ok(out > 10 && out < wide, `falls back gradually: ${out}`);
  for (let t = 5050; t <= 15000; t += 50) out = e.push(270, t);
  assert.equal(out, 10, 'back at the floor');
});

test('accuracy cone: clamped half angle around the heading (F-022)', () => {
  assert.deepEqual(accuracyCone({ heading: 350, accuracy: 20 }), { from: 330, to: 10, halfAngle: 20 });
  assert.equal(accuracyCone({ heading: 10, accuracy: 3 }).halfAngle, 10, 'never narrower than 10°');
  assert.equal(accuracyCone({ heading: 10, accuracy: 300 }).halfAngle, 90);
  assert.equal(accuracyCone({ heading: 10, accuracy: 3 }, { min: 5 }).halfAngle, 5);
  assert.equal(accuracyCone({ heading: null, accuracy: 20 }), null);
  assert.equal(accuracyCone({ heading: 10, accuracy: null }), null);
});

test('direction accuracy: estimated on Android, reported on iPhone, widest when stale (F-022)', () => {
  const b = fakeBrowser();
  try {
    const android = new GeoKit({ heading: 'map', location: false });
    android.start();
    for (let i = 0; i < 60; i++) { b.absolute(30, 10); b.advance(50); }
    assert.deepEqual([android.getState().direction.accuracy, android.getState().direction.accuracySource], [10, 'estimated']);
    for (let i = 0; i < 60; i++) { b.absolute(30 + 25 * noise(), 10); b.advance(50); }
    assert.ok(android.getState().direction.accuracy > 15, `a wavering compass widens it: ${android.getState().direction.accuracy}`);
    b.advance(4000);
    assert.equal(android.getState().compass.status, 'stale');
    assert.equal(android.getState().direction.accuracy, 90, 'stale: the widest cone');
    android.destroy();

    const iphone = new GeoKit({ heading: 'map', location: false });
    iphone.start();
    const ios = (accuracy) => globalThis.window.dispatchEvent(Object.assign(new Event('deviceorientation'),
      { alpha: 70, beta: 10, gamma: 0, absolute: false, webkitCompassHeading: 40, webkitCompassAccuracy: accuracy }));
    for (let i = 0; i < 30; i++) { ios(15); b.advance(50); }
    assert.deepEqual([iphone.getState().direction.accuracy, iphone.getState().direction.accuracySource], [15, 'reported']);
    for (let i = 0; i < 30; i++) { ios(-1); b.advance(50); }
    assert.deepEqual([iphone.getState().direction.accuracy, iphone.getState().direction.accuracySource], [45, 'estimated'], 'uncalibrated iPhone: at least 45°');
    iphone.destroy();
  } finally { b.restore(); }
});
