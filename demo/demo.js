// geo-kit test page. Plain JavaScript on top of the built library in ../dist.
import { GeoKit, mountGeoKitUI, themes, ZoneMonitor, AimMonitor, aimableDirection, distanceMeters, bearingDegrees, relativeBearing, continuousAngle, accuracyCone, VERSION } from '../dist/index.js';
import { startGeoKitPlaytest } from './playtest.js';
import { compassProblem, knownDirection, knownRecord, KnownDirectionLog, KNOWN_MEASURE_MS } from './known-direction.js';
import { ResumeStats } from './resume-stats.js';

const params = new URLSearchParams(location.search);
const setup = {
  mode: params.get('mode') ?? 'map',
  theme: params.get('theme') ?? 'light',
  lang: params.get('lang') ?? 'en',
  nogps: params.get('nogps') ?? 'warn',
  north: params.get('north') === 'magnetic' ? 'magnetic' : 'true',
  smooth: params.get('smooth') === 'adaptive' ? 'adaptive' : 'fixed',
  require: params.get('require') === '1',
  sim: params.get('sim') === '1',
};
document.getElementById('version').textContent = 'v' + VERSION;

// ---------- Setup form (changes reload the page for a clean start) ----------
const form = document.getElementById('setup');
form.mode.value = setup.mode; form.theme.value = setup.theme; form.lang.value = setup.lang;
form.nogps.value = setup.nogps; form.north.value = setup.north; form.smooth.value = setup.smooth; form.require.checked = setup.require; form.sim.checked = setup.sim;
form.addEventListener('change', () => {
  const next = new URLSearchParams({ mode: form.mode.value, theme: form.theme.value, lang: form.lang.value, nogps: form.nogps.value, north: form.north.value });
  if (form.smooth.value === 'adaptive') next.set('smooth', 'adaptive');
  if (form.require.checked) next.set('require', '1');
  if (form.sim.checked) next.set('sim', '1');
  location.search = next.toString();
});

// ---------- Optional simulated sensors (desktop testing and automated tests) ----------
const sim = { alpha: 0, beta: 20, gamma: 0, relOffset: 50, noise: 0, disturb: 0, accuracy: 6, north: 0, denyGps: false, compassOn: true };
const HOME = { lat: 59.8586, lon: 17.6389 };
window.geoKitSim = sim; // used by the automated browser test
if (setup.sim) installSimulation();

function installSimulation() {
  const panel = document.getElementById('sim-panel');
  panel.hidden = false;
  for (const input of panel.querySelectorAll('input[type=range]')) {
    sim[input.name] = Number(input.value);
    input.addEventListener('input', () => { sim[input.name] = Number(input.value); });
  }
  document.getElementById('sim-deny-gps').onclick = () => { sim.denyGps = true; };
  document.getElementById('sim-stop-compass').onclick = () => { sim.compassOn = false; };
  const position = () => ({
    coords: { latitude: HOME.lat + sim.north / 111195, longitude: HOME.lon, accuracy: sim.accuracy, speed: 0, heading: null, altitude: null },
    timestamp: Date.now(),
  });
  const denied = { code: 1, message: 'denied' };
  let nextId = 1;
  const watches = new Map();
  const fake = {
    getCurrentPosition(ok, fail) { setTimeout(() => sim.denyGps ? fail?.(denied) : ok(position()), 300); },
    watchPosition(ok, fail) {
      const id = nextId++;
      watches.set(id, setInterval(() => sim.denyGps ? fail?.(denied) : ok(position()), 1000));
      return id;
    },
    clearWatch(id) { clearInterval(watches.get(id)); watches.delete(id); },
  };
  Object.defineProperty(navigator, 'geolocation', { configurable: true, get: () => fake });
  setInterval(() => {
    if (!sim.compassOn) return;
    let event;
    // A wavering compass (F-022): the noise slider adds up to ± that many degrees.
    // A disturbed compass (F-023): the disturbance slider moves the compass reading only, as a
    // magnet would; the relative (gyro) stream below stays where it was.
    const alpha = (sim.alpha + sim.disturb + sim.noise * (Math.random() * 2 - 1) + 360) % 360;
    try { event = new DeviceOrientationEvent('deviceorientationabsolute', { alpha, beta: sim.beta, gamma: sim.gamma, absolute: true }); }
    catch { event = Object.assign(new Event('deviceorientationabsolute'), { alpha, beta: sim.beta, gamma: sim.gamma, absolute: true }); }
    window.dispatchEvent(event);
    // Phones also send a relative stream with an arbitrary zero. geo-kit records it for
    // diagnostics only; it must never change the heading.
    const relative = { alpha: (sim.alpha + sim.relOffset) % 360, beta: sim.beta, gamma: sim.gamma, absolute: false };
    let relativeEvent;
    try { relativeEvent = new DeviceOrientationEvent('deviceorientation', relative); }
    catch { relativeEvent = Object.assign(new Event('deviceorientation'), relative); }
    window.dispatchEvent(relativeEvent);
  }, 100);
}

// ---------- The library ----------
const heading = setup.mode === 'none' ? false : setup.mode === 'map' ? 'map' : 'aim';
const kit = new GeoKit({ heading, pitch: setup.mode === 'aim-pitch', trueNorth: setup.north === 'true', smoothing: setup.smooth });
const ui = mountGeoKitUI(kit, {
  lang: setup.lang,
  // Below network-kit's Playtest panel, so the panel stays usable while a screen shows.
  theme: { ...(themes[setup.theme] ?? {}), z: '2147481000' },
  requireCompass: setup.require,
  noGps: setup.nogps,
  texts: { app: setup.lang === 'sv' ? 'Testsidan' : 'This test page' },
});
document.body.dataset.theme = setup.theme;
window.geoKit = kit; // handy for debugging in the console

// ---------- Playtest (F-017): only with a tester link from network-kit's admin page ----------
let playtest = null;
startGeoKitPlaytest({ kit, setup, version: VERSION, sky: () => skySummary(), known: () => knownSummary(), resume: () => resume.summary() }).then(p => { playtest = p; window.geoKitPlaytest = p; }, () => {});

// ---------- Target test ----------
const TARGET_KEY = 'geo-kit-demo-target';
let target = JSON.parse(localStorage.getItem(TARGET_KEY) ?? 'null');
let zone = target ? new ZoneMonitor({ center: target }) : null;
let zoneInside = false;
function setTarget(point) {
  target = point; zone = point ? new ZoneMonitor({ center: point }) : null; zoneInside = false;
  if (point) localStorage.setItem(TARGET_KEY, JSON.stringify(point)); else localStorage.removeItem(TARGET_KEY);
  render();
}
function offset(from, bearing, metres) {
  const r = 6371008.8, d = metres / r, b = bearing * Math.PI / 180, p1 = from.lat * Math.PI / 180, l1 = from.lon * Math.PI / 180;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lat: p2 * 180 / Math.PI, lon: l2 * 180 / Math.PI };
}
document.getElementById('target-here').onclick = () => { const f = kit.getState().location?.fix; if (f) setTarget({ lat: f.lat, lon: f.lon }); };
document.getElementById('target-ahead').onclick = () => {
  const s = kit.getState(); const f = s.location?.fix;
  if (f) setTarget(offset(f, s.direction.heading ?? 0, 40));
};
document.getElementById('target-clear').onclick = () => setTarget(null);

// ---------- Known direction (F-025): the compass's real error ----------
// Saved objects are positions and stay in this browser; the measurements hold only directions
// and differences, and are kept so a reload during the long walk does not lose them.
const OBJECTS_KEY = 'geo-kit-demo-known-objects', RECORDS_KEY = 'geo-kit-demo-known-records';
const readJson = key => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
let objects = Array.isArray(readJson(OBJECTS_KEY)) ? readJson(OBJECTS_KEY) : [];
const known = new KnownDirectionLog(readJson(RECORDS_KEY) ?? []);
const knownStatus = document.getElementById('known-status');
const knownSummaryEl = document.getElementById('known-summary');
const knownList = document.getElementById('known-list');
const knownChoice = document.getElementById('known-choice');
let measuring = false;
function renderKnownChoice() {
  const keep = knownChoice.value;
  knownChoice.innerHTML = '';
  const add = (value, text) => { const o = document.createElement('option'); o.value = value; o.textContent = text; knownChoice.append(o); };
  objects.forEach((o, i) => add(`object-${i}`, `Object ${i + 1} (saved ${o.time}, ±${o.accuracy} m)`));
  if (skyTarget?.source === 'typed') add('typed', `Typed direction ${Math.round(skyTarget.heading) % 360}° (Sky target)`);
  if (!knownChoice.options.length) add('', '(save an object or type a direction)');
  if ([...knownChoice.options].some(o => o.value === keep)) knownChoice.value = keep;
}
function renderKnown() {
  knownList.innerHTML = '';
  for (const line of known.lines()) { const li = document.createElement('li'); li.textContent = line; knownList.append(li); }
  const k = known.summary();
  knownSummaryEl.textContent = k.usable >= 2
    ? `Average error ${k.meanErrorDeg >= 0 ? '+' : ''}${k.meanErrorDeg}° (the same in every direction), the rest varies ±${k.spreadDeg}° (with direction, plus noise); ${k.insideCone} of ${k.withCone} inside the cone.`
    : '';
  localStorage.setItem(RECORDS_KEY, JSON.stringify(known.records));
}
document.getElementById('known-save').onclick = () => {
  const s = kit.getState(); const fix = s.location?.fix;
  if (!fix || !['ok', 'weak'].includes(s.location.status)) { knownStatus.textContent = 'Waiting for GPS.'; return; }
  if (objects.length >= 6) { knownStatus.textContent = 'Six objects are saved; forget them to start over.'; return; }
  objects.push({ lat: fix.lat, lon: fix.lon, accuracy: Math.round(fix.accuracy), time: new Date().toTimeString().slice(0, 5) });
  localStorage.setItem(OBJECTS_KEY, JSON.stringify(objects));
  knownStatus.textContent = fix.accuracy > 10 ? `Object ${objects.length} saved, but GPS was ±${Math.round(fix.accuracy)} m: wait for under 10 m and save it again for a better result.` : `Object ${objects.length} saved.`;
  renderKnownChoice(); knownChoice.value = `object-${objects.length - 1}`;
};
document.getElementById('known-forget').onclick = () => { objects = []; localStorage.removeItem(OBJECTS_KEY); renderKnownChoice(); knownStatus.textContent = 'Objects forgotten.'; };
document.getElementById('known-measure').onclick = async () => {
  if (measuring) return;
  const choice = knownChoice.value;
  const object = choice.startsWith('object-') ? objects[Number(choice.slice(7))] : null;
  const typed = choice === 'typed' && skyTarget?.source === 'typed' ? skyTarget.heading : null;
  const problem = compassProblem(kit.getState());
  if (problem) { knownStatus.textContent = problem; return; }
  const before = knownDirection({ state: kit.getState(), object, typed });
  if (before.error) { knownStatus.textContent = before.error; return; }
  // Average the heading over a second, so the compass's waver is measured apart from its error.
  measuring = true;
  knownStatus.textContent = 'Measuring: hold still…';
  const headings = [];
  const started = performance.now();
  while (performance.now() - started < KNOWN_MEASURE_MS) {
    const problemNow = compassProblem(kit.getState());
    if (problemNow) { measuring = false; knownStatus.textContent = problemNow; return; }
    headings.push(kit.getState().direction.heading);
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  measuring = false;
  const state = kit.getState();
  const dir = knownDirection({ state, object, typed });
  if (dir.error) { knownStatus.textContent = dir.error; return; }
  const record = knownRecord({ n: known.nextNumber, known: dir, headings, state, diagnostics: kit.getDiagnostics() });
  known.add(record);
  kit.markProblem(`known direction #${record.n}`);
  playtest?.recorder?.record('known', record);
  knownStatus.textContent = `Measured #${record.n} against ${dir.source === 'gps' ? 'the saved object' : 'the typed direction'}`
    + (record.why === 'too close' ? ': closer than 150 m, so it is not used (the GPS error may be larger than the compass error).'
      : record.why === 'GPS too unsure' ? `: the GPS makes the known direction unsure by ±${record.gpsUncertaintyDeg}°, so it is not used. Stand further away or wait for better GPS.` : '.');
  renderKnown();
};
document.getElementById('known-clear').onclick = () => { known.clear(); knownStatus.textContent = ''; renderKnown(); };
/** For the Playtest summary: directions and differences only. */
function knownSummary() {
  return { ...known.summary(), list: known.lines().slice(-10) };
}

// ---------- Coming back to the page (D-018): how fast direction and GPS work again ----------
// Saved in this browser, so a page reloaded or thrown away while hidden is recorded too.
const RESUME_KEY = 'geo-kit-demo-resume';
const resume = new ResumeStats(readJson(RESUME_KEY), Date.now(), performance.now());
const saveResume = () => { try { localStorage.setItem(RESUME_KEY, JSON.stringify(resume.save())); } catch { /* storage full or blocked */ } };
const feedResume = () => resume.update(performance.now(), Date.now(), kit.getState(), document.hidden);
document.addEventListener('visibilitychange', () => { feedResume(); saveResume(); });
window.addEventListener('pagehide', saveResume);
document.addEventListener('pointerdown', () => resume.noteTap(performance.now()), { capture: true });
kit.subscribe(feedResume);
setInterval(() => { feedResume(); saveResume(); }, 500);

// ---------- Sky target (F-024): a direction to point at, not a position ----------
const SKY_KEY = 'geo-kit-demo-sky-target';
const skyPanel = document.getElementById('sky-panel');
const skyForm = document.getElementById('sky-form');
const withPitch = setup.mode === 'aim-pitch';
skyPanel.hidden = setup.mode === 'none';
skyForm.pitch.disabled = !withPitch;
let skyTarget = null, aim = null;
let skyResult = { onTarget: false, angle: null, right: null, up: null };
let skyFound = 0;
function setSkyTarget(next) {
  // `source`: "typed" (from a map, F-025 can measure against it) or "pointed" (from the compass).
  skyTarget = next && Number.isFinite(next.heading) ? { heading: next.heading, pitch: Number.isFinite(next.pitch) ? next.pitch : null, source: next.source === 'typed' ? 'typed' : 'pointed' } : null;
  // The library's defaults: within 5° for 1 s, left beyond 8°.
  aim = skyTarget ? new AimMonitor({ target: skyTarget }) : null;
  skyResult = { onTarget: false, angle: null, right: null, up: null };
  if (skyTarget) localStorage.setItem(SKY_KEY, JSON.stringify(skyTarget)); else localStorage.removeItem(SKY_KEY);
  skyForm.heading.value = skyTarget ? String(Math.round(skyTarget.heading) % 360) : '';
  delete skyForm.dataset.edited;
  renderKnownChoice();
  skyForm.pitch.value = skyTarget && skyTarget.pitch !== null ? String(Math.round(skyTarget.pitch)) : '';
}
try { setSkyTarget(JSON.parse(localStorage.getItem(SKY_KEY) ?? 'null')); } catch { setSkyTarget(null); }
renderKnownChoice();
renderKnown();
document.getElementById('sky-here').onclick = () => {
  const d = kit.getState().direction;
  if (d.heading === null) return;
  setSkyTarget({ heading: Math.round(d.heading * 10) / 10, pitch: withPitch ? d.pitch : null, source: 'pointed' });
  render();
};
document.getElementById('sky-clear').onclick = () => { setSkyTarget(null); render(); };
// A direction counts as typed only when the tester edited the field; "Target where I point"
// fills it from the compass, and measuring against that would compare the compass with itself.
skyForm.heading.addEventListener('input', () => { skyForm.dataset.edited = '1'; });
skyForm.addEventListener('submit', event => {
  event.preventDefault();
  const h = Number(skyForm.heading.value), p = skyForm.pitch.value === '' ? NaN : Number(skyForm.pitch.value);
  if (skyForm.heading.value === '' || !Number.isFinite(h)) return;
  const source = skyForm.dataset.edited === '1' ? 'typed' : (skyTarget?.source ?? 'pointed');
  setSkyTarget({ heading: ((h % 360) + 360) % 360, pitch: withPitch && Number.isFinite(p) ? Math.max(-90, Math.min(90, p)) : null, source });
  render();
});
const describeSky = t => `${Math.round(t.heading) % 360}°${t.pitch === null ? '' : `, ${Math.abs(Math.round(t.pitch))}° ${t.pitch >= 0 ? 'up' : 'down'}`}`;
/** For the Playtest summary: short values, no positions. */
function skySummary() {
  return {
    target: skyTarget ? describeSky(skyTarget) : null,
    onTarget: skyTarget ? skyResult.onTarget : null,
    angle: skyResult.angle === null ? null : Math.round(skyResult.angle * 10) / 10,
    found: skyFound,
  };
}

// ---------- Tools ----------
document.getElementById('calibrate').onclick = () => ui.showCalibration();
document.getElementById('reset-align').onclick = () => kit.resetAlignment();
document.getElementById('report').onclick = () => kit.downloadReport();
document.getElementById('mark').onclick = event => {
  kit.markProblem('test page button');
  playtest?.mark('test page button');
  const button = event.currentTarget;
  button.textContent = 'Marked';
  setTimeout(() => { button.textContent = 'Something looks wrong'; }, 2000);
};
const restart = document.getElementById('restart');
restart.onclick = () => {
  if (kit.getState().started) { kit.stop(); restart.textContent = 'Start'; }
  else { kit.start(); restart.textContent = 'Stop'; }
};
document.getElementById('preview').onchange = event => ui.show(event.target.value || null);

// ---------- Live view ----------
const rose = document.getElementById('rose');
const coneEl = document.getElementById('cone');
const arrow = document.getElementById('target-arrow');
const pitchBox = document.getElementById('pitch-box');
const pitchMark = document.getElementById('pitch-mark');
const readout = document.getElementById('readout');
const skyGuide = document.getElementById('sky-guide');
const skyDial = document.getElementById('sky-dial');
const skyArrow = document.getElementById('sky-arrow');
const skyHint = document.getElementById('sky-hint');
const skyDetail = document.getElementById('sky-detail');
let skyAngle = null;
pitchBox.hidden = setup.mode !== 'aim-pitch';
// Unwrapped angles so the CSS transition always turns the short way.
let roseAngle = null, arrowAngle = null;
const fmt = (v, unit = '°') => v === null || v === undefined ? '—' : `${unit === '°' && v >= 0 ? Math.round(v) % 360 : Math.round(v)}${unit}`;

function render() {
  const s = kit.getState();
  const h = s.direction.heading;
  roseAngle = continuousAngle(roseAngle, -(h ?? 0));
  rose.style.transform = `rotate(${roseAngle}deg)`;
  rose.dataset.angle = String(roseAngle);
  // The needle always points up, so the cone stays centred on it.
  const cone = accuracyCone(s.direction);
  coneEl.hidden = cone === null;
  if (cone) { coneEl.style.setProperty('--half', `${cone.halfAngle}deg`); coneEl.dataset.half = String(cone.halfAngle); }
  const fix = s.location?.fix ?? null;
  let distance = null, rel = null;
  if (target && fix) {
    distance = distanceMeters(fix, target);
    rel = h === null ? null : relativeBearing(h, bearingDegrees(fix, target));
    const result = zone.update(fix);
    zoneInside = result.inside;
  }
  arrow.hidden = rel === null;
  if (rel !== null) { arrowAngle = continuousAngle(arrowAngle, rel); arrow.style.transform = `rotate(${arrowAngle}deg)`; }
  if (s.direction.pitch !== null) pitchMark.style.top = `${50 - (s.direction.pitch / 90) * 50}%`;
  renderSky(s);
  const rows = [
    ['Location', s.location ? s.location.status : 'not used'],
    ['Accuracy', fix ? `±${Math.round(fix.accuracy)} m` : '—'],
    ['Compass', s.compass ? s.compass.status + (s.compass.hint ? ` (${s.compass.hint})` : '') : 'not used'],
    ['Heading', fmt(h) + (s.direction.source ? ` (${s.direction.source})` : '')],
  ];
  if (s.pitchEnabled) rows.push(['Up/down', fmt(s.direction.pitch)]);
  if (s.direction.accuracy !== null) rows.push(['Heading accuracy', `±${s.direction.accuracy}° (${s.direction.accuracySource})`]);
  if (s.direction.north) rows.push(['North', s.direction.north === 'true' && s.direction.declination !== null
    ? `true (declination ${s.direction.declination >= 0 ? '+' : ''}${s.direction.declination}°)` : s.direction.north]);
  if (s.compass?.aligned) rows.push(['Alignment', 'manual']);
  // Diagnostics: a value that changes while the phone is still means the sensors disagree.
  const diag = kit.getDiagnostics();
  if (diag?.offset != null) rows.push(['Stream offset', `${diag.offset}°`]);
  // D-018: the latest return to the page after it was hidden (phone locked, another app).
  const back = resume.latest();
  if (back) rows.push(['Back after hiding', back]);
  // F-023: measured only. Games show nothing for it yet; this page is for the developer.
  if (diag?.calibrationSuspect) rows.push(['Calibration suspect', `${diag.calibrationSuspect.reason}, ${Math.max(0, Math.round((performance.now() - diag.calibrationSuspect.since) / 1000))} s`]);
  if (skyTarget) rows.push(['Sky target', describeSky(skyTarget)], ['On target', skyResult.onTarget ? 'yes' : 'no']);
  if (target) rows.push(['Target', distance === null ? 'waiting for GPS' : `${Math.round(distance)} m, ${rel === null ? '—' : (rel >= 0 ? `${Math.round(rel)}° right` : `${Math.round(-rel)}° left`)}`], ['At target', zoneInside ? 'yes' : 'no']);
  readout.innerHTML = rows.map(([k, v]) => `<div><dt>${k}</dt><dd data-key="${k}">${v}</dd></div>`).join('');
  restart.textContent = s.started ? 'Stop' : 'Start';
}

/** The sky target's guidance: which way to turn and tilt, how far off, and "on target". */
function renderSky(s) {
  skyGuide.hidden = !aim;
  if (!aim) return;
  const was = skyResult.onTarget;
  // Only a live compass reading counts: never a held, stale or GPS-course heading.
  skyResult = aim.update(aimableDirection(s), performance.now());
  if (skyResult.onTarget && !was) skyFound++;
  skyDial.dataset.on = skyResult.onTarget ? 'yes' : 'no';
  if (skyResult.angle === null) { skyHint.textContent = 'Waiting for the compass'; skyDetail.textContent = ''; return; }
  const { right, up, angle } = skyResult;
  // The arrow points the way to move the phone: up on the dial = tilt up, right = turn right.
  // High up, a degree of turning moves the aim less, so the sideways part is scaled down.
  const sideways = right * Math.cos((s.direction.pitch ?? 0) * Math.PI / 180);
  skyAngle = continuousAngle(skyAngle, Math.atan2(sideways, up ?? 0) * 180 / Math.PI);
  skyArrow.style.transform = `rotate(${skyAngle}deg)`;
  skyArrow.dataset.angle = String(skyAngle);
  const parts = [];
  if (Math.abs(right) >= 1) parts.push(`Turn ${right > 0 ? 'right' : 'left'} ${Math.round(Math.abs(right))}°`);
  if (up !== null && Math.abs(up) >= 1) parts.push(`tilt ${up > 0 ? 'up' : 'down'} ${Math.round(Math.abs(up))}°`);
  const guide = parts.join(', ');
  skyHint.textContent = skyResult.onTarget ? 'On target' : guide ? guide[0].toUpperCase() + guide.slice(1) : 'Hold still';
  skyDetail.textContent = `${Math.round(angle * 10) / 10}° off · on target: ${skyResult.onTarget ? 'yes' : 'no'}`;
}
kit.subscribe(render);
render();
setInterval(render, 1000); // keeps diagnostic rows fresh while the phone is still
// AimMonitor needs updates at least every quarter of its hold time: geo-kit sends no change
// while the reading is steady.
setInterval(() => renderSky(kit.getState()), 250);
