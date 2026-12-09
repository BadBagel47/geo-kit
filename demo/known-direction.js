// The compass's real error against known directions (F-025). The other measurements only see
// the compass change or waver; a compass that is steadily wrong is only seen against a direction
// that is known some other way. Aiming at 3–4 objects in different directions also separates a
// constant error (the same in every direction: the north correction or a fixed offset) from one
// that changes with direction (typical of a bad calibration).
// Pure: state and time are passed in. Records directions and differences only, never positions.
import { angleDelta, bearingDegrees, distanceMeters } from '../dist/index.js';

/** Closer than this, the GPS error moves the known direction too much to judge the compass. */
export const KNOWN_MIN_DISTANCE_M = 150;
const MAX_MEASUREMENTS = 20;
const round = (v, digits = 1) => v === null || v === undefined ? null : Math.round(v * 10 ** digits) / 10 ** digits;
const norm = d => ((d % 360) + 360) % 360;

/**
 * One measurement. `gpsTarget` is the test page's GPS target ({ lat, lon, accuracy, kind }),
 * used only when it was set by standing at the object ("Target here"); `typed` is a compass
 * direction the tester typed (from a map). Directions set from the compass itself would only
 * compare the compass with itself, so they are refused.
 * Returns { record } or { error } with a short reason for the tester.
 */
export function measureKnownDirection({ state, diagnostics, gpsTarget, typed, n }) {
  const { direction, compass, location } = state;
  if (direction.source !== 'compass' || compass?.status !== 'ok' || direction.heading === null) {
    return { error: 'The compass is not ready: hold the phone so the heading shows "(compass)".' };
  }
  let known = null, source = null, distance = null, gpsUncertainty = null;
  const fix = location?.fix ?? null;
  if (gpsTarget && gpsTarget.kind === 'here' && fix) {
    distance = distanceMeters(fix, gpsTarget);
    known = bearingDegrees(fix, gpsTarget);
    source = 'gps';
    // The two positions' errors, seen from this distance, in degrees.
    gpsUncertainty = Math.atan2((fix.accuracy ?? 0) + (gpsTarget.accuracy ?? 0), Math.max(1, distance)) * 180 / Math.PI;
  } else if (typed !== null && typed !== undefined && Number.isFinite(typed)) {
    known = norm(typed);
    source = 'typed';
  } else if (gpsTarget && gpsTarget.kind === 'here') {
    return { error: 'Waiting for GPS.' };
  } else {
    return { error: 'Set a known direction first: stand at the object and press "Target here", or type its compass direction under Sky target.' };
  }
  return {
    record: {
      n,
      source,
      known: round(known),
      heading: round(direction.heading),
      // + = the compass points clockwise of the true direction.
      error: round(angleDelta(known, direction.heading)),
      distanceM: distance === null ? null : Math.round(distance / 10) * 10,
      tooClose: distance !== null && distance < KNOWN_MIN_DISTANCE_M,
      gpsUncertaintyDeg: round(gpsUncertainty),
      accuracy: direction.accuracy,
      accuracySource: direction.accuracySource,
      calibrationSuspect: diagnostics?.calibrationSuspect?.reason ?? null,
      north: direction.north,
      pitch: round(direction.pitch),
    },
  };
}

export class KnownDirectionLog {
  constructor() { this.records = []; }

  add(record) {
    this.records.push(record);
    if (this.records.length > MAX_MEASUREMENTS) this.records.shift();
  }

  clear() { this.records = []; }

  /** One line per measurement, for the page and the report. */
  lines() {
    return this.records.map(r => `#${r.n} ${r.source === 'gps' ? `${r.distanceM} m away` : 'typed'}: known ${r.known}°, compass ${r.heading}° (${r.error >= 0 ? '+' : ''}${r.error}°)`
      + `${r.accuracy === null ? '' : `, cone ±${r.accuracy}°`}${r.gpsUncertaintyDeg === null ? '' : `, GPS ±${r.gpsUncertaintyDeg}°`}`
      + `${r.calibrationSuspect ? `, suspect ${r.calibrationSuspect}` : ''}${r.tooClose ? ', too close' : ''}`);
  }

  /**
   * The constant part (the mean error) and what is left when it is taken away (the part that
   * changes with direction), over the measurements that are not too close. Also how many of
   * them lay inside the accuracy cone.
   */
  summary() {
    const usable = this.records.filter(r => !r.tooClose);
    if (!usable.length) return { count: this.records.length, usable: 0 };
    const errors = usable.map(r => r.error);
    const mean = errors.reduce((a, b) => a + b, 0) / errors.length;
    const rest = errors.map(e => e - mean);
    const spread = Math.sqrt(rest.reduce((a, b) => a + b * b, 0) / Math.max(1, rest.length - 1));
    // How far apart the known directions are: the largest gap between them around the circle.
    const sorted = usable.map(r => r.known).sort((a, b) => a - b);
    let largestGap = sorted.length > 1 ? 360 - (sorted[sorted.length - 1] - sorted[0]) : 360;
    for (let i = 1; i < sorted.length; i++) largestGap = Math.max(largestGap, sorted[i] - sorted[i - 1]);
    return {
      count: this.records.length,
      usable: usable.length,
      meanErrorDeg: round(mean),
      spreadDeg: usable.length > 1 ? round(spread) : null,
      largestErrorDeg: round(Math.max(...errors.map(Math.abs))),
      insideCone: usable.filter(r => r.accuracy !== null && Math.abs(r.error) <= r.accuracy).length,
      directionsCoverDeg: round(360 - largestGap, 0),
    };
  }
}
