// The compass's real error against known directions (F-025). The other measurements only see
// the compass change or waver; a compass that is steadily wrong is only seen against a direction
// that is known some other way. Aiming at 3–4 objects in different directions also separates a
// constant error (the same in every direction: the north correction or a fixed offset) from one
// that changes with direction (typical of a bad calibration).
// Pure: state and time are passed in. Records directions and differences only, never positions.
import { angleDelta, bearingDegrees, distanceMeters, isFresh } from '../dist/index.js';

/** Closer than this, the GPS error moves the known direction too much to judge the compass. */
export const KNOWN_MIN_DISTANCE_M = 150;
/** A known direction less sure than this (± degrees, from the two GPS accuracies) is not used. */
export const KNOWN_MAX_GPS_UNCERTAINTY_DEG = 5;
/** How long one measurement averages the heading over. */
export const KNOWN_MEASURE_MS = 1000;
const MAX_MEASUREMENTS = 20;
const round = (v, digits = 1) => v === null || v === undefined ? null : Math.round(v * 10 ** digits) / 10 ** digits;
const norm = d => ((d % 360) + 360) % 360;
const roundDirection = d => round(norm(d)) % 360;

/** Why the compass cannot be measured now, or null when it can. */
export function compassProblem(state) {
  const { direction, compass } = state;
  if (direction.source !== 'compass' || compass?.status !== 'ok' || direction.heading === null) {
    return 'The compass is not ready: hold the phone so the heading shows "(compass)".';
  }
  // GPS bearings and map directions are relative to true north; a magnetic heading would add
  // the declination (about 8° in Sweden) to every error.
  if (direction.north !== 'true') return 'Needs true north: set North to "True north" and wait for GPS.';
  if (compass.aligned) return 'A manual north alignment is active: press "Reset north alignment" first.';
  return null;
}

/**
 * The known direction for one measurement. `object` is a place saved by standing at it
 * ({ lat, lon, accuracy }), `typed` a compass direction the tester typed (from a map); the
 * tester chooses which. Returns { known, source, distance, gpsUncertainty } or { error }.
 */
export function knownDirection({ state, object, typed, now = Date.now() }) {
  if (object) {
    const { location } = state;
    const fix = location?.fix ?? null;
    if (!fix || !['ok', 'weak'].includes(location.status) || !isFresh(fix, 5000, now)) return { error: 'Waiting for a fresh GPS position.' };
    const distance = distanceMeters(fix, object);
    return {
      known: bearingDegrees(fix, object),
      source: 'gps',
      distance,
      // The two positions' errors, seen from this distance, in degrees.
      gpsUncertainty: Math.atan2((fix.accuracy ?? 0) + (object.accuracy ?? 0), Math.max(1, distance)) * 180 / Math.PI,
    };
  }
  if (typed !== null && typed !== undefined && Number.isFinite(typed)) return { known: norm(typed), source: 'typed', distance: null, gpsUncertainty: null };
  return { error: 'Choose a saved object or a typed direction first.' };
}

/**
 * One measurement from the headings sampled over about a second (`headings`, true north) and
 * the known direction. `state` is the state at the end, for the cone and the calibration
 * suspicion. Returns the record (no positions).
 */
export function knownRecord({ n, known, headings, state, diagnostics }) {
  const mean = circularMean(headings);
  const waver = Math.max(...headings.map(h => Math.abs(angleDelta(mean, h))));
  const knownShown = roundDirection(known.known);
  const headingShown = roundDirection(mean);
  const tooClose = known.distance !== null && known.distance < KNOWN_MIN_DISTANCE_M;
  const gpsUnsure = known.gpsUncertainty !== null && known.gpsUncertainty > KNOWN_MAX_GPS_UNCERTAINTY_DEG;
  return {
    n,
    source: known.source,
    known: knownShown,
    heading: headingShown,
    // + = the compass points clockwise of the true direction (from the shown, rounded values).
    error: round(angleDelta(knownShown, headingShown)),
    // How much the heading moved during the second it was measured.
    waverDeg: round(waver),
    distanceM: known.distance === null ? null : Math.round(known.distance / 10) * 10,
    gpsUncertaintyDeg: round(known.gpsUncertainty),
    usable: !tooClose && !gpsUnsure,
    why: tooClose ? 'too close' : gpsUnsure ? 'GPS too unsure' : null,
    accuracy: state.direction.accuracy,
    accuracySource: state.direction.accuracySource,
    calibrationSuspect: diagnostics?.calibrationSuspect?.reason ?? null,
    north: state.direction.north,
    pitch: round(state.direction.pitch),
  };
}

function circularMean(list) {
  let x = 0, y = 0;
  for (const h of list) { x += Math.cos(h * Math.PI / 180); y += Math.sin(h * Math.PI / 180); }
  return norm(Math.atan2(y, x) * 180 / Math.PI);
}

export class KnownDirectionLog {
  /** `saved`: records kept from before a page load (they hold no positions). */
  constructor(saved = []) { this.records = Array.isArray(saved) ? saved.slice(-MAX_MEASUREMENTS) : []; }

  get nextNumber() { return (this.records[this.records.length - 1]?.n ?? 0) + 1; }

  add(record) {
    this.records.push(record);
    if (this.records.length > MAX_MEASUREMENTS) this.records.shift();
  }

  clear() { this.records = []; }

  /** One line per measurement, for the page and the report. */
  lines() {
    return this.records.map(r => `#${r.n} ${r.source === 'gps' ? `${r.distanceM} m away` : 'typed'}: known ${r.known}°, compass ${r.heading}° (${r.error >= 0 ? '+' : ''}${r.error}°)`
      + `, waver ±${r.waverDeg}°${r.accuracy === null ? '' : `, cone ±${r.accuracy}°`}${r.gpsUncertaintyDeg === null ? '' : `, GPS ±${r.gpsUncertaintyDeg}°`}`
      + `${r.calibrationSuspect ? `, suspect ${r.calibrationSuspect}` : ''}${r.why ? `, not used: ${r.why}` : ''}`);
  }

  /**
   * The constant part (the mean error) and what is left when it is taken away (the part that
   * changes with direction, plus measurement noise), over the usable measurements. Also how
   * many of those with a cone lay inside it, and the arc the known directions span.
   */
  summary() {
    const usable = this.records.filter(r => r.usable);
    if (!usable.length) return { count: this.records.length, usable: 0 };
    const errors = usable.map(r => r.error);
    const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
    const rest = errors.map(e => e - mean);
    const spread = Math.sqrt(rest.reduce((a, b) => a + b * b, 0) / Math.max(1, rest.length - 1));
    const withCone = usable.filter(r => r.accuracy !== null);
    // The arc the known directions span: 360 minus the largest gap between them.
    const sorted = usable.map(r => r.known).sort((a, b) => a - b);
    let largestGap = sorted.length > 1 ? 360 - (sorted[sorted.length - 1] - sorted[0]) : 360;
    for (let i = 1; i < sorted.length; i++) largestGap = Math.max(largestGap, sorted[i] - sorted[i - 1]);
    const gps = usable.map(r => r.gpsUncertaintyDeg).filter(v => v !== null);
    return {
      count: this.records.length,
      usable: usable.length,
      meanErrorDeg: round(mean),
      spreadDeg: usable.length > 1 ? round(spread) : null,
      largestErrorDeg: round(Math.max(...errors.map(Math.abs))),
      largestWaverDeg: round(Math.max(...usable.map(r => r.waverDeg))),
      largestGpsUncertaintyDeg: gps.length ? round(Math.max(...gps)) : null,
      withCone: withCone.length,
      insideCone: withCone.filter(r => Math.abs(r.error) <= r.accuracy).length,
      directionsSpanDeg: round(360 - largestGap, 0),
    };
  }
}
