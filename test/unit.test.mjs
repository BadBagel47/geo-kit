// Unit tests for the pure parts. Run with: npm test (builds first, then node --test).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { GeoKit, aimOffset, aimableDirection, AimMonitor, adaptiveSmoothingMs, CalibrationSuspicion, HeadingAccuracyEstimator, accuracyCone, OrientationTracker, ZoneMonitor, SessionTrace, StreamComparison, FrozenWindows, continuousAngle, distanceMeters, bearingDegrees, relativeBearing, angleDelta, getGuidance, en, sv, getTexts, languages, fill } from '../dist/index.js';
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
  assert.equal(fill(t.introBody, { app: t.app }), 'Spökjakten används utomhus och behöver det här från telefonen:');
  assert.equal(getTexts('xx').introTitle, en.introTitle);
  // F-026: {App} starts a sentence with a capital letter; numbers and units stay together.
  assert.equal(fill(sv.locationDeniedBody, { app: sv.app }).slice(0, 6), 'Appen ');
  assert.equal(fill(en.desktopBody, { app: en.app }).slice(0, 9), 'This app ');
  assert.equal(fill('{App}', { app: 'x', App: 'Y' }), 'Y', 'an explicit {App} wins');
  assert.equal(fill('{App}', {}), '{App}');
  assert.equal(fill('{App} is used outdoors', { app: 'eBird' }), 'eBird is used outdoors', 'a project name keeps its case');
  // An older custom language without the keys added in 0.11.0 still gets every key.
  const { barAligned, introAsk, stepsCompassIosRetry, lamp, ...old } = sv;
  languages.zz = { ...old, lamp: { off: 'a', busy: 'b', ok: 'c', warn: 'd', error: 'e' } };
  try {
    const z = getTexts('zz');
    assert.equal(z.barAligned, en.barAligned); assert.deepEqual(z.stepsCompassIosRetry, en.stepsCompassIosRetry);
    assert.equal(z.lamp.searching, 'b', 'falls back to the same language\'s busy word');
  } finally { delete languages.zz; }
  for (const lang of [en, sv]) for (const [key, value] of Object.entries(lang))
    if (typeof value === 'string' && value.includes('{accuracy}')) assert.ok(value.includes('{accuracy}\u00a0m'), key);
});

test('guidance: the "without compass" bar leads back to the compass screen (F-031)', () => {
  const denied = baseState({ compass: { ...baseState().compass, status: 'denied', heading: null } });
  const g = getGuidance(denied, { dismissed: new Set(['compass-denied']) });
  assert.equal(g.bar, 'no-compass'); assert.equal(g.barAction, 'compass');
  const unsupported = baseState({ compass: { ...baseState().compass, status: 'unsupported', heading: null } });
  assert.equal(getGuidance(unsupported).barAction, null, 'no screen to go back to');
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

test('aim offset: left/right, up/down and the angle between two directions (F-024)', () => {
  assert.deepEqual(aimOffset({ heading: 350, pitch: null }, { heading: 10 }), { right: 20, up: null, angle: 20 });
  assert.deepEqual(aimOffset({ heading: 1 }, { heading: 359 }), { right: -2, up: null, angle: 2 }, 'the short way across north');
  assert.equal(aimOffset({ heading: null, pitch: 10 }, { heading: 10, pitch: 10 }), null, 'no heading, no answer');
  const level = aimOffset({ heading: 100, pitch: 0 }, { heading: 110, pitch: 0 });
  assert.ok(Math.abs(level.angle - 10) < 1e-9 && level.right === 10 && level.up === 0);
  const higher = aimOffset({ heading: 100, pitch: 10 }, { heading: 100, pitch: 35 });
  assert.ok(Math.abs(higher.angle - 25) < 1e-9 && higher.right === 0 && higher.up === 25, 'aim higher');
  assert.equal(aimOffset({ heading: 100, pitch: 10 }, { heading: 100, pitch: -20 }).up, -30, 'aim lower');
  // Near straight up a large compass difference is a small angle.
  const zenith = aimOffset({ heading: 0, pitch: 88 }, { heading: 90, pitch: 88 });
  assert.equal(zenith.right, 90);
  assert.ok(zenith.angle > 2.7 && zenith.angle < 2.9, `angle near the zenith was ${zenith.angle}`);
  assert.ok(Math.abs(aimOffset({ heading: 0, pitch: 80 }, { heading: 180, pitch: 80 }).angle - 20) < 1e-9, 'over the top');
  assert.ok(aimOffset({ heading: 42, pitch: 17 }, { heading: 42, pitch: 17 }).angle < 1e-6);
  // A target with a height cannot be judged without pitch (a mode without pitch, or the GPS
  // course): no answer, so it is never "on target" (review of F-024).
  assert.equal(aimOffset({ heading: 80, pitch: null }, { heading: 80, pitch: 40 }), null);
  assert.equal(aimOffset({ heading: 80 }, { heading: 80, pitch: 40 }), null);
});

test('aim monitor: on target after a held second, with hysteresis at the edge (F-024)', () => {
  const m = new AimMonitor({ target: { heading: 0, pitch: 30 } });
  const at = (heading, pitch, t) => m.update({ heading, pitch }, t);
  assert.equal(at(40, 30, 0).onTarget, false);
  let r = at(2, 31, 100);
  assert.equal(r.onTarget, false, 'within 5° but not yet for a second');
  assert.ok(r.right < 0 && r.up < 0 && r.angle < 5);
  assert.equal(at(1, 30, 600).onTarget, false);
  r = at(359, 30, 1100);
  assert.deepEqual([r.onTarget, r.entered], [true, true], 'held for 1 s');
  assert.equal(at(359, 30, 1200).entered, false, 'entered only once');
  // Noise at the edge: 6° and 7.5° are inside tolerance + exit margin (8°).
  for (const [h, t] of [[6, 1300], [354, 1400], [7.5, 1500]]) assert.equal(at(h, 30, t).onTarget, true, `still on target at ${h}°`);
  r = at(10, 30, 1600); // 8.7° on the sphere at this height
  assert.deepEqual([r.onTarget, r.exited], [false, true]);
  // Passing through the target without stopping is not enough, and leaving restarts the second.
  assert.equal(at(3, 30, 1700).onTarget, false);
  assert.equal(at(6, 30, 2400).onTarget, false);
  assert.equal(at(3, 30, 2500).onTarget, false);
  assert.equal(at(3, 30, 3400).onTarget, false, '0.9 s since it came back');
  assert.equal(at(3, 30, 3500).onTarget, true);
  r = m.update({ heading: null, pitch: null }, 3600);
  assert.deepEqual([r.onTarget, r.exited, r.angle], [false, true, null], 'a lost heading is off target');
  assert.equal(m.isOnTarget, false);
});

test('aim monitor: own tolerance and hold time, and heading-only targets (F-024)', () => {
  const m = new AimMonitor({ target: { heading: 200 }, tolerance: 10, holdMs: 0, exitMargin: 0 });
  const r = m.update({ heading: 191, pitch: 50 }, 0);
  assert.deepEqual([r.onTarget, r.entered, r.up, r.right], [true, true, null, 9], 'pitch is ignored without a target height');
  assert.equal(m.update({ heading: 189 }, 10).onTarget, false);
});

test('adaptive smoothing: 900 ms at rest, 110 ms when turning, no step in between (F-024)', () => {
  assert.equal(adaptiveSmoothingMs(0), 900);
  assert.equal(adaptiveSmoothingMs(0.6), 900);
  assert.ok(Math.abs(adaptiveSmoothingMs(5) - 110) < 1e-9 && Math.abs(adaptiveSmoothingMs(90) - 110) < 1e-9);
  let previous = 900;
  for (let d = 0.6; d <= 5; d += 0.01) { const ms = adaptiveSmoothingMs(d); assert.ok(ms <= previous && previous - ms < 20, `at ${d}°`); previous = ms; }
});

test('adaptive smoothing: steadier than fixed on small noise, still quick on a 90° turn (F-024)', () => {
  const run = (options) => {
    const t = new OrientationTracker({ mode: 'aim', pitch: true, ...options });
    // Held still at heading 0°, 20° up, with ±1° sensor noise, 20 readings a second.
    for (let time = 0; time < 2000; time += 50) t.pushEuler(euler(0, 110, 0), time);
    let min = Infinity, max = -Infinity, pMin = Infinity, pMax = -Infinity;
    for (let time = 2000; time < 8000; time += 50) {
      const out = t.pushEuler(euler(noise(), 110 + noise(), 0), time);
      const h = angleDelta(0, out.heading);
      min = Math.min(min, h); max = Math.max(max, h); pMin = Math.min(pMin, out.pitch); pMax = Math.max(pMax, out.pitch);
    }
    // A quick quarter turn to the right (alpha falls), then still.
    let after300 = null, out = null;
    for (let time = 8000; time <= 10000; time += 50) {
      out = t.pushEuler(euler(-90, 110, 0), time);
      if (time === 8300) after300 = out.heading;
    }
    return { spread: max - min, pitchSpread: pMax - pMin, after300, final: out.heading };
  };
  const fixed = run({}), adaptive = run({ smoothing: 'adaptive' });
  assert.ok(adaptive.spread < fixed.spread * 0.6, `heading wavers ${adaptive.spread}° adaptive, ${fixed.spread}° fixed`);
  assert.ok(adaptive.pitchSpread < fixed.pitchSpread * 0.6, `pitch wavers ${adaptive.pitchSpread}° adaptive, ${fixed.pitchSpread}° fixed`);
  assert.ok(adaptive.spread < 0.8, `adaptive spread ${adaptive.spread}°`);
  assert.ok(Math.abs(angleDelta(90, adaptive.after300)) < 10, `0.3 s into the turn: ${adaptive.after300}°`);
  close(adaptive.final, 90, 0.5, 'settled on the new direction');
  close(fixed.final, 90, 0.5, 'fixed mode unchanged');
});

test('fixed smoothing is the default and unchanged by the new option (F-024, D-017)', () => {
  const a = new OrientationTracker({ mode: 'map' }), b = new OrientationTracker({ mode: 'map', smoothing: 'fixed', smoothingMs: 150 });
  for (let time = 0; time < 1000; time += 50) {
    const alpha = time < 500 ? 0 : 40;
    assert.equal(a.pushEuler(euler(alpha, 10, 0), time).heading, b.pushEuler(euler(alpha, 10, 0), time).heading);
  }
});

const reading = (offset, relativeHeading, accuracyEstimate = 10, relativePitch = 0) => ({ offset, relativeHeading, relativePitch, accuracyEstimate });

test('calibration suspicion: the compass moving under a steady gyro (F-023)', () => {
  const c = new CalibrationSuspicion();
  let out = null;
  for (let t = 0; t <= 6000; t += 50) out = c.update(reading(50, 200), t);
  assert.equal(out, null, 'still and steady: nothing');
  // The offset moves 25° in two seconds while the relative stream stays put.
  for (let t = 6050; t <= 9000; t += 50) out = c.update(reading(50 + Math.min(25, (t - 6000) / 80), 200), t);
  assert.equal(out.reason, 'offset-drift');
  assert.ok(out.since > 6500 && out.since < 9000, `began at ${out.since}`);
  const since = out.since;
  // A lasting step stays suspected while the phone is still (the anchor is the start of the
  // still period), as one suspicion.
  for (let t = 9050; t <= 20000; t += 50) out = c.update(reading(75, 200), t);
  assert.equal(out?.since, since, 'one suspicion, not several');
  // Once the phone has moved, the new still period starts from the new offset: it ends.
  for (let t = 20050; t <= 21000; t += 50) out = c.update(reading(75, 200 + (t - 20000) / 10), t);
  for (let t = 21050; t <= 32000; t += 50) out = c.update(reading(75, 300), t);
  assert.equal(out, null, 'moved, then steady again: it ends');
});

test('calibration suspicion: a slow drift is caught, a pause in the readings restarts the window (F-023, review)', () => {
  // 2°/s for 20 s while still: too slow for the oldest-vs-newest second test, caught by the anchor.
  const slow = new CalibrationSuspicion();
  let out = null;
  for (let t = 0; t <= 6000; t += 50) out = slow.update(reading(50, 200), t);
  for (let t = 6050; t <= 26000; t += 50) out = slow.update(reading(50 + (t - 6000) / 500, 200), t);
  assert.equal(out?.reason, 'offset-drift');
  // A pause: one reading after silence must not complete a window.
  const gap = new CalibrationSuspicion();
  for (let t = 0; t <= 3000; t += 50) out = gap.update(reading(50, 200, 60), t);
  out = gap.update(reading(50, 200, 60), 5500);
  assert.equal(out, null, '3 s of readings and a 2.5 s pause are not a 5 s window');
  out = gap.update(reading(90, 120, 60, 30), 15500);
  assert.equal(out, null, 'nor is one reading after a long pause');
});

test('calibration suspicion: turning the phone or a wrapping offset is no signal (F-023)', () => {
  const c = new CalibrationSuspicion();
  // A turn: both streams follow, and the offset wobbles 15° from their different lag.
  for (let t = 0; t <= 12000; t += 50) {
    const turning = t > 6000 && t < 9000;
    assert.equal(c.update(reading(50 + (turning ? 15 * Math.sin(t / 200) : 0), turning ? 200 + (t - 6000) / 20 : t <= 6000 ? 200 : 350), t), null, `at ${t}`);
  }
  // Tilting counts as moving too.
  const tilt = new CalibrationSuspicion();
  for (let t = 0; t <= 12000; t += 50) assert.equal(tilt.update(reading(50 + (t > 6000 ? 20 : 0), 200, 10, t > 5500 && t < 7000 ? (t - 5500) / 50 : t >= 7000 ? 30 : 0), t), null);
  // An offset around 0°/360° is the same offset.
  const wrap = new CalibrationSuspicion();
  for (let t = 0; t <= 12000; t += 50) assert.equal(wrap.update(reading(t % 100 ? 359.6 : 0.4, 200), t), null);
  // No relative stream (or too close to straight up): nothing can be judged.
  const none = new CalibrationSuspicion();
  for (let t = 0; t <= 12000; t += 50) assert.equal(none.update(reading(t > 6000 ? 90 : 50, null, 60), t), null);
});

test('calibration suspicion: a wide accuracy estimate for the whole window while still (F-023)', () => {
  const c = new CalibrationSuspicion();
  let out = null;
  // A wavering compass: the offset jumps around (±20°) but does not move away.
  for (let t = 0; t <= 4000; t += 50) out = c.update(reading(50 + 20 * noise(), 200, 35), t);
  assert.equal(out, null, 'not yet a full window');
  for (let t = 4050; t <= 8000; t += 50) out = c.update(reading(50 + 20 * noise(), 200, 35), t);
  assert.equal(out?.reason, 'wide-accuracy', 'wavering alone is the weaker signal');
  for (let t = 8050; t <= 14000; t += 50) out = c.update(reading(50, 200, 12), t);
  assert.equal(out, null, 'narrow again: it ends');
  // A short burst is not enough.
  const burst = new CalibrationSuspicion();
  for (let t = 0; t <= 12000; t += 50) assert.equal(burst.update(reading(50, 200, t > 6000 && t < 9000 ? 40 : 10), t), null);
});

test('calibration suspicion in GeoKit: recorded, never shown, never changes the heading (F-023)', () => {
  const b = fakeBrowser();
  try {
    const kit = new GeoKit({ heading: 'map', location: false });
    const plain = new GeoKit({ heading: 'map', location: false, diagnostics: false });
    kit.start(); plain.start();
    const same = () => assert.deepEqual(plain.getState().direction, kit.getState().direction, 'diagnostics never change the direction');
    for (let i = 0; i < 140; i++) { b.relative(80, 10); b.absolute(30, 10); b.advance(50); same(); }
    assert.equal(kit.getDiagnostics().calibrationSuspect, null);
    // A magnet: the compass swings 30° while the gyro says the phone is still.
    for (let i = 0; i < 60; i++) { b.relative(80, 10); b.absolute(30 + Math.min(30, i), 10); b.advance(50); same(); }
    const suspect = kit.getDiagnostics().calibrationSuspect;
    assert.equal(suspect?.reason, 'offset-drift');
    assert.equal(plain.getDiagnostics().calibrationSuspect, null, 'inactive with diagnostics off');
    assert.equal(kit.getState().compass.needsCalibration, false, 'phase 1: players see nothing');
    assert.equal(getGuidance(kit.getState(), {}).bar, null);
    assert.equal(kit.getState().compass.status, 'ok');
    let report = kit.exportReport();
    assert.equal(report.diagnostics.calibrationSuspect.since, suspect.since);
    assert.ok(report.transitions.some(t => t.what === 'calibrationSuspect' && t.from === null && t.to === 'offset-drift'));
    assert.ok(report.windows.some(w => w.reason === 'calibration-suspect:offset-drift'), 'a frozen window at its start');
    assert.equal(report.trace.rows.at(-1)[report.trace.columns.indexOf('calSuspect')], 'offset-drift');
    for (let i = 0; i < 100; i++) { b.relative(80, 10); b.absolute(60, 10); b.advance(50); same(); }
    assert.equal(kit.getDiagnostics().calibrationSuspect?.reason, 'offset-drift', 'a lasting step stays while still');
    // The player turns, then holds still: the streams agree again from there.
    for (let i = 0; i < 20; i++) { b.relative(80 + 3 * i, 10); b.absolute(60 + 3 * i, 10); b.advance(50); same(); }
    for (let i = 0; i < 240; i++) { b.relative(140, 10); b.absolute(120, 10); b.advance(50); same(); }
    assert.equal(kit.getDiagnostics().calibrationSuspect, null, 'it ends when the streams agree again');
    report = kit.exportReport();
    assert.ok(report.transitions.some(t => t.what === 'calibrationSuspect' && t.to === null));
    assert.equal(report.trace.rows.at(-1)[report.trace.columns.indexOf('calSuspect')], null);
    // A wavering compass while still: the weaker signal.
    for (let i = 0; i < 200; i++) { b.relative(140, 10); b.absolute(120 + 35 * noise(), 10); b.advance(50); same(); }
    assert.equal(kit.getDiagnostics().calibrationSuspect?.reason, 'wide-accuracy');
    assert.equal(kit.getState().compass.needsCalibration, false);
    // A silent compass ends it.
    b.advance(4000);
    assert.equal(kit.getState().compass.status, 'stale');
    assert.equal(kit.getDiagnostics().calibrationSuspect, null);
    kit.destroy(); plain.destroy();
  } finally { b.restore(); }
});

test('iPhone: no calibration suspicion, its own calibration flag is unchanged (F-023)', () => {
  const b = fakeBrowser();
  try {
    const kit = new GeoKit({ heading: 'map', location: false });
    kit.start();
    const ios = (heading, accuracy) => globalThis.window.dispatchEvent(Object.assign(new Event('deviceorientation'),
      { alpha: 70, beta: 10, gamma: 0, absolute: false, webkitCompassHeading: heading, webkitCompassAccuracy: accuracy }));
    for (let i = 0; i < 300; i++) { ios(40 + 30 * noise(), 40); b.advance(50); }
    assert.equal(kit.getDiagnostics().calibrationSuspect, null);
    assert.equal(kit.getState().compass.needsCalibration, true);
    kit.destroy();
  } finally { b.restore(); }
});

test('GeoKit: adaptive smoothing is an option, off by default (F-024, D-017)', () => {
  const b = fakeBrowser();
  try {
    const fixed = new GeoKit({ heading: 'aim', pitch: true, location: false });
    const adaptive = new GeoKit({ heading: 'aim', pitch: true, location: false, smoothing: 'adaptive' });
    fixed.start(); adaptive.start();
    for (let i = 0; i < 40; i++) { b.absolute(0, 110); b.advance(50); }
    const spread = { fixed: [Infinity, -Infinity], adaptive: [Infinity, -Infinity] };
    for (let i = 0; i < 100; i++) {
      b.absolute((360 + noise()) % 360, 110); b.advance(50);
      for (const [name, kit] of [['fixed', fixed], ['adaptive', adaptive]]) {
        const h = angleDelta(0, kit.getState().direction.heading);
        spread[name] = [Math.min(spread[name][0], h), Math.max(spread[name][1], h)];
      }
    }
    assert.ok(spread.adaptive[1] - spread.adaptive[0] <= (spread.fixed[1] - spread.fixed[0]) * 0.6, JSON.stringify(spread));
    assert.equal(adaptive.exportReport().options.smoothing, 'adaptive');
    fixed.destroy(); adaptive.destroy();
  } finally { b.restore(); }
});

test('test page field stats: calibration suspicion counted with its longest time (F-023)', async () => {
  const { FieldStats } = await import('../demo/field-stats.js');
  const stats = new FieldStats(0);
  const state = { compass: { status: 'ok', hint: null }, direction: { heading: 10, source: 'compass', north: 'magnetic', accuracy: 10 }, location: null };
  const diag = (reason, since = 0) => ({ offset: 50, calibrationSuspect: reason && { since, reason } });
  stats.update(0, state, diag(null));
  stats.update(1000, state, diag('offset-drift', 1000));
  stats.update(4000, state, diag('offset-drift', 1000));
  stats.update(5000, state, diag(null));
  stats.update(8000, state, diag('wide-accuracy', 8000));
  const { measured, changes } = stats.summary(9500);
  assert.deepEqual([measured.calSuspectCount, measured.calSuspectS, measured.calSuspectLongestS], [2, 5.5, 4], 'two times, one still going on');
  assert.equal(measured.calSuspectReasons, 'offset-drift 1, wide-accuracy 1');
  assert.ok(changes.includes('1 s calSuspect — → offset-drift') && changes.includes('5 s calSuspect offset-drift → —'), JSON.stringify(changes));
});

test('aim monitor: only live compass readings count, gaps restart the hold (F-024, review)', () => {
  const state = (status, source = 'compass', pitch = 30) => ({ compass: { status }, direction: { heading: 10, pitch, source } });
  assert.deepEqual(aimableDirection(state('ok')), { heading: 10, pitch: 30 });
  assert.equal(aimableDirection(state('stale')), null, 'a frozen heading');
  assert.equal(aimableDirection(state('pose')), null, 'a held heading');
  assert.equal(aimableDirection(state('ok', 'course')), null, 'the GPS course');
  const m = new AimMonitor({ target: { heading: 10, pitch: 30 } });
  m.update({ heading: 10, pitch: 30 }, 0);
  assert.equal(m.update({ heading: 10, pitch: 30 }, 60000).onTarget, false, 'a minute of silence is not a held aim');
  assert.equal(m.update({ heading: 10, pitch: 30 }, 61000).onTarget, true, 'then a real second of aiming');
  const back = new AimMonitor({ target: { heading: 10 } });
  back.update({ heading: 10 }, 5000);
  assert.equal(back.update({ heading: 10 }, 100).onTarget, false, 'a clock going back restarts the hold');
  assert.equal(back.update({ heading: 10 }, NaN).onTarget, false);
  assert.equal(new AimMonitor({ target: { heading: 10 }, tolerance: NaN }).update({ heading: 12 }, 0).angle, 2, 'NaN options fall back to the defaults');
});

test('frozen windows: a marked moment is kept over automatic ones (F-019, review)', () => {
  const w = new FrozenWindows(3, 3, 2, 100);
  const recent = [{ t: 0 }];
  w.freeze(0, 'compass:stale', recent);
  w.freeze(1000, 'marked', recent, true);
  for (let t = 2000; t <= 6000; t += 1000) w.freeze(t, `calibration-suspect:${t}`, recent);
  assert.deepEqual(w.export().windows.map(x => x.reason), ['compass:stale', 'marked', 'calibration-suspect:6000']);
});

test('calibration suspicion ends while the page is hidden (F-023, review)', () => {
  const b = fakeBrowser();
  try {
    const kit = new GeoKit({ heading: 'map', location: false });
    kit.start();
    for (let i = 0; i < 140; i++) { b.relative(80, 10); b.absolute(30, 10); b.advance(50); }
    for (let i = 0; i < 60; i++) { b.relative(80, 10); b.absolute(30 + Math.min(30, i), 10); b.advance(50); }
    assert.equal(kit.getDiagnostics().calibrationSuspect?.reason, 'offset-drift');
    globalThis.document.hidden = true;
    globalThis.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(kit.getDiagnostics().calibrationSuspect, null, 'a pocketed phone is not a long suspicion');
    globalThis.document.hidden = false;
    kit.destroy();
  } finally { b.restore(); }
});

test('known direction: the error against a saved object or a typed direction, constant part and spread (F-025)', async () => {
  const { compassProblem, knownDirection, knownRecord, KnownDirectionLog } = await import('../demo/known-direction.js');
  const now = 1_000_000;
  const at = { lat: 59.8586, lon: 17.6389, accuracy: 3, timestamp: now - 1000 };
  const state = (heading, extra = {}) => ({
    compass: { status: 'ok', aligned: false, ...extra.compass }, location: { status: 'ok', fix: at, ...extra.location },
    direction: { heading, pitch: 0, source: 'compass', north: 'true', accuracy: 12, accuracySource: 'estimated', ...extra.direction },
  });
  const object = { lat: 59.8586 + 300 / 111195, lon: 17.6389, accuracy: 3 };
  const dir = knownDirection({ state: state(8), object, now });
  assert.equal(dir.source, 'gps'); assert.ok(Math.abs(dir.known) < 1e-6 || Math.abs(dir.known - 360) < 1e-6); assert.ok(Math.abs(dir.distance - 300) < 1);
  const r = knownRecord({ n: 1, known: dir, headings: [7, 8, 9, 8], state: state(8), diagnostics: null });
  assert.equal(r.known, 0); assert.equal(r.heading, 8); assert.equal(r.error, 8); assert.equal(r.waverDeg, 1); assert.equal(r.distanceM, 300);
  assert.equal(r.usable, true); assert.ok(r.gpsUncertaintyDeg > 1 && r.gpsUncertaintyDeg < 1.3, `${r.gpsUncertaintyDeg}`);
  assert.ok(!JSON.stringify(r).includes('59.8') && !JSON.stringify(r).includes('17.6'), 'no positions in the record');
  // Refusals (review of F-025): not ready, magnetic north, an alignment, an old or stale fix, nothing chosen.
  assert.match(compassProblem(state(8, { compass: { status: 'pose' } })), /not ready/);
  assert.match(compassProblem(state(8, { direction: { north: 'magnetic' } })), /true north/);
  assert.match(compassProblem(state(8, { compass: { aligned: true } })), /alignment/);
  assert.equal(compassProblem(state(8)), null);
  assert.match(knownDirection({ state: state(8, { location: { status: 'stale' } }), object, now }).error, /fresh GPS/);
  assert.match(knownDirection({ state: state(8), object, now: now + 60000 }).error, /fresh GPS/, 'a position from before the phone was locked');
  assert.match(knownDirection({ state: state(8), object: null, typed: null, now }).error, /Choose/);
  // Typed, across north; too close; GPS too unsure.
  const typed = knownDirection({ state: state(355), object: null, typed: 5, now });
  assert.equal(knownRecord({ n: 2, known: typed, headings: [355], state: state(355) }).error, -10);
  const close = knownDirection({ state: state(0), object: { lat: 59.8586 + 50 / 111195, lon: 17.6389, accuracy: 1 }, now });
  assert.equal(knownRecord({ n: 3, known: close, headings: [0], state: state(0) }).why, 'too close');
  const unsure = knownDirection({ state: state(0, { location: { fix: { ...at, accuracy: 20 } } }), object: { ...object, accuracy: 15 }, now });
  assert.equal(knownRecord({ n: 4, known: unsure, headings: [0], state: state(0) }).why, 'GPS too unsure');
  // Around north: a mean of 359 and 1 is 0, shown as 0, never 360.
  assert.equal(knownRecord({ n: 5, known: { known: 359.97, source: 'typed', distance: null, gpsUncertainty: null }, headings: [359, 1], state: state(0) }).known, 0);

  const log = new KnownDirectionLog([{ n: 7, source: 'typed', known: 0, heading: 6, error: 6, waverDeg: 1, usable: true, accuracy: 10, distanceM: null, gpsUncertaintyDeg: null }]);
  assert.equal(log.nextNumber, 8, 'kept measurements continue the numbering after a reload');
  for (const [known, error] of [[90, 8], [180, 7], [270, 9]]) log.add({ n: 0, source: 'typed', known, heading: known + error, error, waverDeg: 1, usable: true, accuracy: known === 270 ? null : 10, distanceM: null, gpsUncertaintyDeg: null });
  log.add({ n: 0, source: 'gps', known: 45, heading: 85, error: 40, waverDeg: 1, usable: false, why: 'too close', accuracy: 10, distanceM: 50, gpsUncertaintyDeg: 4 });
  const k = log.summary();
  assert.equal(k.meanErrorDeg, 7.5, 'the constant part, without the unusable one');
  assert.ok(k.spreadDeg > 1 && k.spreadDeg < 1.5, `the rest: ${k.spreadDeg}`);
  assert.deepEqual([k.withCone, k.insideCone], [3, 3]);
  assert.equal(k.directionsSpanDeg, 270);
  assert.match(log.lines().at(-1), /not used: too close/);
});

test('coming back to the page: how fast direction and GPS work again (D-018)', async () => {
  const { ResumeStats } = await import('../demo/resume-stats.js');
  const st = (compass, gps, fixTime) => ({ compass: { status: compass }, location: { status: gps, fix: { timestamp: fixTime } } });
  const r = new ResumeStats();
  r.update(0, 1000, st('ok', 'ok', 900), false);
  r.update(100, 1100, st('ok', 'ok', 900), true);
  // The steady clock stopped while the phone slept; the wall clock says 120 s.
  r.update(200, 121100, st('ok', 'ok', 900), false);
  r.update(300, 121200, st('waiting', 'ok', 900), false);
  r.update(600, 121500, st('ok', 'ok', 900), false);
  assert.equal(r.summary().returns, 0, 'waiting for a newer GPS fix');
  r.update(2200, 123100, st('ok', 'ok', 950), false);
  assert.deepEqual(r.summary().list, ['hidden 120 s: compass after 0.4 s, GPS after 2 s']);
  // Hidden again before it was back: interrupted, not a failure, and still expected next time.
  r.update(3000, 124000, st('ok', 'ok', 950), true);
  r.update(4000, 125000, st('waiting', 'ok', 950), false);
  r.update(5000, 126000, st('waiting', 'ok', 950), true);
  r.update(9000, 130000, st('waiting', 'ok', 950), false);
  r.noteTap(9500);
  r.update(9600, 130600, st('missing', 'ok', 950), false);
  r.update(12000, 133000, st('ok', 'ok', 960), false);
  const s = r.summary();
  assert.equal(s.interrupted, 1); assert.equal(s.notBack, 0); assert.equal(s.tapped, 1); assert.equal(s.problems, 1);
  assert.match(s.list[1], /hidden again after 1 s/);
  assert.match(r.latest(), /compass after 3 s, GPS after 3 s \(compass was missing\) \(tester tapped\)/);
  // A page reloaded while hidden is recorded from the saved mark.
  r.update(13000, 134000, st('ok', 'ok', 960), true);
  const saved = JSON.parse(JSON.stringify(r.save()));
  const after = new ResumeStats(saved, 200000, 50);
  after.update(60, 200010, st('waiting', 'waiting', 960), false);
  after.update(1050, 201000, st('ok', 'ok', 199500), false);
  assert.match(after.latest(), /^page reloaded, hidden 66 s: compass after 1 s, GPS after 1 s/);
  assert.equal(after.summary().returns, 4, 'the three earlier returns are kept');
});

/** A fake GPS for LocationController in Node: permission state, watch/clear counts, manual fixes. */
function fakeGps(permission = 'granted') {
  const calls = { watch: 0, clear: 0, current: 0 };
  let onFix = null;
  const permissionStatus = Object.assign(new EventTarget(), { state: permission });
  const geolocation = {
    getCurrentPosition(ok) { calls.current++; onFix = ok; },
    watchPosition(ok) { calls.watch++; onFix = ok; return calls.watch; },
    clearWatch() { calls.clear++; },
  };
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', maxTouchPoints: 0, geolocation, permissions: { query: async () => permissionStatus } } });
  return {
    calls, permissionStatus,
    fix(accuracy = 5) { onFix?.({ coords: { latitude: 59.85, longitude: 17.63, accuracy, speed: null, heading: null, altitude: null }, timestamp: Date.now() }); },
    restore() { Object.defineProperty(globalThis, 'navigator', saved); },
  };
}

test('location already allowed: no "requesting" state at start (B-010)', async () => {
  const b = fakeBrowser(); const gps = fakeGps('granted');
  try {
    const { LocationController } = await import('../dist/location.js');
    const statuses = [];
    const loc = new LocationController({}, () => statuses.push(loc.state.status));
    assert.equal(await loc.checkPermission(), 'granted');
    loc.start();
    assert.ok(!statuses.includes('requesting'), `statuses: ${statuses.join(', ')}`);
    assert.equal(loc.state.status, 'searching');
    // Not yet known when started: "requesting" until the answer, then "searching".
    const gps2 = fakeGps('granted');
    const late = new LocationController({}, () => {});
    late.start();
    assert.equal(late.state.status, 'requesting');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(late.state.status, 'searching');
    gps2.restore();
    loc.destroy(); late.destroy();
  } finally { gps.restore(); b.restore(); }
});

test('GPS standby keeps the last fix, wake searches again; idle and hidden options (F-034)', async () => {
  const b = fakeBrowser(); const gps = fakeGps('granted');
  try {
    const { LocationController } = await import('../dist/location.js');
    const loc = new LocationController({}, () => {});
    await loc.checkPermission();
    loc.start(); gps.fix(4);
    assert.equal(loc.state.status, 'ok');
    const fix = loc.state.fix;
    loc.standby();
    assert.equal(loc.state.status, 'standby');
    assert.equal(loc.state.fix, fix, 'the last fix is kept, with its own time');
    assert.ok(gps.calls.clear >= 1, 'the watch stopped');
    b.advance(60000);
    assert.equal(loc.state.status, 'standby', 'no "stale" while resting');
    loc.wake();
    assert.equal(loc.state.status, 'searching');
    assert.equal(loc.state.fix, fix);
    gps.fix(6);
    assert.equal(loc.state.status, 'ok');
    loc.destroy();

    // Idle standby: off by default, on with idleStandbyMs.
    mock.timers.reset(); mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
    const idle = new LocationController({ idleStandbyMs: 120000 }, () => {});
    await idle.checkPermission();
    idle.start(); gps.fix();
    for (let i = 0; i < 119; i++) { mock.timers.tick(1000); gps.fix(); }
    assert.equal(idle.state.status, 'ok');
    for (let i = 0; i < 3; i++) { mock.timers.tick(1000); }
    assert.equal(idle.state.status, 'standby', 'rested after two minutes without wake()');
    idle.destroy();
    const plain = new LocationController({}, () => {});
    await plain.checkPermission();
    plain.start(); gps.fix();
    for (let i = 0; i < 600; i++) { mock.timers.tick(1000); gps.fix(); }
    assert.equal(plain.state.status, 'ok', 'never rests by itself without the option');
    plain.destroy();

    // Standby while the page is hidden, awake again when shown.
    const hidden = new LocationController({ standbyWhenHidden: true }, () => {});
    await hidden.checkPermission();
    hidden.start(); gps.fix();
    globalThis.document.hidden = true; globalThis.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(hidden.state.status, 'standby');
    globalThis.document.hidden = false; globalThis.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(hidden.state.status, 'searching');
    hidden.standby();
    globalThis.document.hidden = true; globalThis.document.dispatchEvent(new Event('visibilitychange'));
    globalThis.document.hidden = false; globalThis.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(hidden.state.status, 'standby', 'a GPS the project rested stays resting');
    hidden.destroy();
  } finally { gps.restore(); b.restore(); }
});

test('guidance: a quiet compass shows nothing; a resting GPS is not waited for (F-033, F-034)', () => {
  const base = {
    started: true, mode: 'map', pitchEnabled: false,
    device: { ios: true, android: false, mobile: true, secure: true, motionNeedsTap: true },
    location: { status: 'ok', fix: { lat: 0, lon: 0, accuracy: 5, timestamp: Date.now() }, permission: 'granted', coarseSince: null },
    direction: { heading: null, pitch: null, source: null, north: null, declination: null, accuracy: null, accuracySource: null },
  };
  const compass = status => ({ status, heading: 10, pitch: null, hint: status === 'pose' ? 'hold-flatter' : null, accuracy: 40, accuracyEstimate: null, needsCalibration: status === 'ok', source: 'orientation', aligned: false, needsGesture: status === 'off' });
  for (const status of ['off', 'denied', 'missing', 'no-north', 'pose', 'stale', 'ok', 'requesting']) {
    const loud = getGuidance({ ...base, compass: compass(status) });
    assert.ok(loud.screen !== null || loud.bar !== null, `${status} is shown normally`);
    const quiet = getGuidance({ ...base, compass: compass(status) }, { quietCompass: true });
    assert.deepEqual([quiet.screen, quiet.bar, quiet.lamps.compass], [null, null, null], `quiet compass, ${status}`);
  }
  const weak = getGuidance({ ...base, location: { ...base.location, status: 'weak', fix: { ...base.location.fix, accuracy: 60 } }, compass: compass('pose') }, { quietCompass: true });
  assert.equal(weak.bar, 'weak', 'the GPS bar is not pushed aside by the compass');
  const resting = getGuidance({ ...base, location: { ...base.location, status: 'standby', fix: null }, compass: null });
  assert.deepEqual([resting.screen, resting.bar, resting.lamps.location], [null, null, 'off']);
});

test('GPS standby, review fixes: no "stale" right after wake, idle never during a question, early standby, hidden start (F-034)', async () => {
  const b = fakeBrowser(); const gps = fakeGps('granted');
  try {
    mock.timers.reset(); mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 5_000_000 });
    const { LocationController } = await import('../dist/location.js');
    const loc = new LocationController({}, () => {});
    await loc.checkPermission();
    loc.start(); gps.fix();
    loc.standby();
    mock.timers.tick(60000);
    loc.wake();
    for (let i = 0; i < 5; i++) mock.timers.tick(1000);
    assert.equal(loc.state.status, 'searching', 'an old fix kept through standby is not "stale" at once');
    mock.timers.tick(20000);
    assert.equal(loc.state.status, 'stale', 'but it is when no new fix comes for the usual time');
    loc.destroy();

    // Idle: never while the browser may be asking, never before the first fix.
    const asking = fakeGps('prompt');
    const idle = new LocationController({ idleStandbyMs: 5000 }, () => {});
    await idle.checkPermission();
    idle.start();
    for (let i = 0; i < 30; i++) mock.timers.tick(1000);
    assert.equal(idle.state.status, 'requesting', 'the question stays open');
    asking.permissionStatus.state = 'granted'; asking.permissionStatus.dispatchEvent(new Event('change'));
    for (let i = 0; i < 30; i++) mock.timers.tick(1000);
    assert.equal(idle.state.status, 'searching', 'no rest before the first position');
    asking.fix();
    for (let i = 0; i < 6; i++) mock.timers.tick(1000);
    assert.equal(idle.state.status, 'standby');
    idle.destroy(); asking.restore();

    // standby() before the GPS started: it begins resting and asks nothing.
    const early = new LocationController({}, () => {});
    early.standby();
    const before = gps.calls.current;
    early.start();
    assert.equal(early.state.status, 'standby');
    assert.equal(gps.calls.current, before, 'no position asked for');
    early.wake();
    assert.equal(gps.calls.current, before + 1);
    early.destroy();

    // Started while the page is hidden, with standbyWhenHidden: rests until shown.
    globalThis.document.hidden = true;
    const hidden = new LocationController({ standbyWhenHidden: true }, () => {});
    await hidden.checkPermission();
    hidden.start();
    assert.equal(hidden.state.status, 'standby');
    globalThis.document.hidden = false; globalThis.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(hidden.state.status, 'searching');
    hidden.destroy();
  } finally { globalThis.document.hidden = false; gps.restore(); b.restore(); }
});

test('quiet compass with no GPS: the start tap still leaves the intro (F-033, review)', () => {
  const b = fakeBrowser();
  try {
    const kit = new GeoKit({ heading: 'map', location: false });
    kit.retryLocation();
    assert.equal(kit.getState().started, true);
    assert.notEqual(getGuidance(kit.getState(), { quietCompass: true }).screen, 'intro');
    kit.destroy();
  } finally { b.restore(); }
});

test('map gestures: double tap, one-handed zoom, two-finger tap and a delayed single tap (F-035)', async () => {
  const { MapGestureRecognizer, PX_PER_ZOOM_LEVEL } = await import('../dist/map-gestures.js');
  const types = list => list.map(a => a.type);
  const g = new MapGestureRecognizer();
  const P = { x: 100, y: 200 };
  // A single tap is reported only after the double-tap window.
  assert.deepEqual(g.down(P, 0, 10), []);
  assert.deepEqual(g.up(P, 80), []);
  assert.deepEqual(g.poll(200), [], 'not yet: it may become a double tap');
  assert.deepEqual(g.poll(340), [{ type: 'tap', at: P }]);
  // Double tap: zoom in one step, and no tap.
  g.down(P, 1000, 10); g.up(P, 1060);
  assert.deepEqual(types(g.down({ x: 104, y: 203 }, 1200, 10)), ['hold']);
  const dt = g.up({ x: 104, y: 203 }, 1260);
  assert.deepEqual(dt.map(a => [a.type, a.delta]), [['zoomBy', 1], ['release', undefined]]);
  assert.deepEqual(g.poll(5000), [], 'the first tap of a double tap is never reported');
  // Double tap, hold and swipe down: stepless zoom in around the second tap; snapped at the end.
  g.down(P, 6000, 12); g.up(P, 6050);
  g.down(P, 6150, 12);
  const z = g.move({ x: 100, y: 200 + PX_PER_ZOOM_LEVEL * 1.5 });
  assert.deepEqual(z, [{ type: 'zoomTo', zoom: 13.5, around: P }]);
  assert.equal(g.move({ x: 100, y: 200 - PX_PER_ZOOM_LEVEL })[0].zoom, 11, 'swiping up zooms out');
  assert.deepEqual(types(g.up({ x: 100, y: 80 }, 6600)), ['snap', 'release']);
  assert.deepEqual(g.poll(9000), []);
  // A tap right after a gesture is the finger lifting, not a tap.
  g.down(P, 6700, 11); g.up(P, 6750);
  assert.deepEqual(g.poll(7500), [], 'ignored just after a gesture');
  // Two taps far apart are two taps.
  g.down(P, 10000, 11); g.up(P, 10050);
  const early = g.down({ x: 300, y: 500 }, 10150, 11); g.up({ x: 300, y: 500 }, 10200);
  assert.deepEqual(types([...early, ...g.poll(10500)]), ['tap', 'tap']);
  // A drag is no tap.
  g.down(P, 20000, 11); g.move({ x: 160, y: 200 }); g.up({ x: 160, y: 200 }, 20300);
  assert.deepEqual(g.poll(21000), []);
  // Two-finger tap zooms out; a pinch does not.
  g.twoFingersDown(30000);
  assert.deepEqual(g.twoFingersUp(30120, P), [{ type: 'zoomBy', delta: -1, around: P }]);
  g.twoFingersDown(31000); g.twoFingersMoved();
  assert.deepEqual(g.twoFingersUp(31400, P), []);
  // A longer wait than the window can be asked for, never a shorter one.
  const slow = new MapGestureRecognizer({ tapWaitMs: 100 });
  slow.down(P, 0, 1); slow.up(P, 50);
  assert.deepEqual(slow.poll(200), [], 'never shorter than the double-tap window');
});

test('map gestures, review fixes: cancel snaps, two-finger slop, no tap on own-click targets, held second tap (F-035)', async () => {
  const { MapGestureRecognizer, PX_PER_ZOOM_LEVEL } = await import('../dist/map-gestures.js');
  const types = list => list.map(a => a.type);
  const P = { x: 100, y: 200 };
  const g = new MapGestureRecognizer();
  // A cancelled one-handed zoom snaps and gives panning back.
  g.down(P, 0, 10); g.up(P, 50); g.down(P, 150, 10); g.move({ x: 100, y: 200 + PX_PER_ZOOM_LEVEL / 2 });
  assert.deepEqual(types(g.cancel()), ['snap', 'release']);
  // A second finger mid-swipe does the same.
  g.down(P, 1000, 10); g.up(P, 1050); g.down(P, 1150, 10); g.move({ x: 100, y: 260 });
  assert.deepEqual(types(g.twoFingersDown(1300, [P, { x: 200, y: 200 }])), ['snap', 'release']);
  g.twoFingersUp(1900, P);
  // Two-finger tap: a jitter of a pixel or two is still a tap; a real pinch is not.
  g.twoFingersDown(3000, [P, { x: 200, y: 200 }]); g.twoFingersMoved([{ x: 101, y: 201 }, { x: 199, y: 202 }]);
  assert.deepEqual(types(g.twoFingersUp(3120, P)), ['zoomBy']);
  g.twoFingersDown(4000, [P, { x: 200, y: 200 }]); g.twoFingersMoved([{ x: 80, y: 200 }, { x: 230, y: 200 }]);
  assert.deepEqual(g.twoFingersUp(4120, P), []);
  // Three fingers are no two-finger tap.
  g.twoFingersDown(5000, [P, { x: 200, y: 200 }]); g.twoFingersDown(5020, [P, { x: 200, y: 200 }, { x: 300, y: 300 }]);
  assert.deepEqual(g.twoFingersUp(5100, P), []);
  // A tap on something with its own click (a marker) is not reported, but double tap still zooms.
  g.down(P, 6000, 10, false); g.up(P, 6050);
  assert.deepEqual(g.poll(7000), []);
  g.down(P, 8000, 10, false); g.up(P, 8050);
  assert.deepEqual(types(g.down(P, 8150, 10, false)), ['hold']);
  assert.deepEqual(types(g.up(P, 8200)), ['zoomBy', 'release']);
  // A second tap held still for long is no double tap.
  g.down(P, 9000, 10); g.up(P, 9050); g.down(P, 9150, 10);
  assert.deepEqual(types(g.up(P, 9900)), ['release']);
});
