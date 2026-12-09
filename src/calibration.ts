/**
 * Suspected uncalibrated or disturbed compass on Android (F-023, phase 1: measure only).
 *
 * Android browsers give web pages no calibration status (iPhone does, and geo-kit already
 * uses it). This judges it from two signals geo-kit already has, while the phone is still:
 * 1. "offset-drift": the difference between the north-referenced stream and the relative
 *    (gyro) stream changes. The compass is moving under a steady gyro: a magnetic disturbance
 *    or a bad calibration.
 * 2. "wide-accuracy": the estimated heading accuracy (F-022) stays wide.
 * "Still" is judged from the relative stream, which no magnet affects.
 *
 * It is a diagnostic: recorded in the report, never shown to players, and it never changes
 * the reported heading or `needsCalibration`. It needs the relative stream, so it stays null
 * on phones that send none (and on iPhone, where the streams are not compared).
 * Pure: time is passed in.
 */
import { angleDelta } from './math.js';

/** How far back the signals look, in ms. */
export const SUSPECT_WINDOW_MS = 5000;
/** The phone is still when the relative stream's heading and pitch each stay within this many degrees over the window. */
export const SUSPECT_STILL_DEGREES = 3;
/**
 * Signal 1: the stream offset moves by more than this many degrees from the window's oldest
 * second to its newest (mean values), while still.
 */
export const SUSPECT_OFFSET_DRIFT_DEGREES = 10;
const SUSPECT_EDGE_MS = 1000;
/** Each of those two seconds needs at least this many readings with an offset. */
const SUSPECT_EDGE_READINGS = 3;
/** Signal 2: the estimated accuracy is at least this many ± degrees through the whole window, while still. */
export const SUSPECT_WIDE_ACCURACY_DEGREES = 30;
/** The suspicion ends when no signal has been active for this long, in ms. */
export const SUSPECT_CLEAR_MS = 2000;

export type CalibrationSuspectReason = 'offset-drift' | 'wide-accuracy';

export type CalibrationSuspect = {
  /** When the suspicion began, on the same clock as `t` in the report (ms since the page loaded). */
  since: number;
  /** The strongest signal seen during this suspicion. */
  reason: CalibrationSuspectReason;
};

export type CalibrationReading = {
  /** North-referenced minus relative heading (`StreamComparison.get().offset`), or null. */
  offset: number | null;
  /** The relative stream's own heading and pitch, or null when there is no fresh reading. */
  relativeHeading: number | null;
  relativePitch: number | null;
  /** The estimated heading accuracy in ± degrees (F-022), or null. */
  accuracyEstimate: number | null;
};

type Entry = { t: number; offset: number | null; heading: number; pitch: number; estimate: number | null };

export class CalibrationSuspicion {
  private entries: Entry[] = [];
  /** When the readings became continuous (no gaps); the window must be covered since then. */
  private coveredSince: number | null = null;
  private suspect: CalibrationSuspect | null = null;
  private lastActive = -Infinity;

  reset(): void { this.entries = []; this.coveredSince = null; this.suspect = null; this.lastActive = -Infinity; }

  get(): CalibrationSuspect | null { return this.suspect && { ...this.suspect }; }

  /** Feed one reading per north-referenced sample. Returns the current suspicion or null. */
  update(reading: CalibrationReading, time: number): CalibrationSuspect | null {
    if (reading.relativeHeading === null || reading.relativePitch === null) {
      // Without the relative stream nothing can be judged; a short gap also restarts the window.
      this.entries = []; this.coveredSince = null;
      return this.settle(null, time);
    }
    this.coveredSince ??= time;
    this.entries.push({ t: time, offset: reading.offset, heading: reading.relativeHeading, pitch: reading.relativePitch, estimate: reading.accuracyEstimate });
    while (this.entries.length && time - this.entries[0].t > SUSPECT_WINDOW_MS) this.entries.shift();
    if (time - this.coveredSince < SUSPECT_WINDOW_MS) return this.settle(null, time);

    // Unwrapped around the first entry so 359° → 1° is 2°.
    const first = this.entries[0];
    let hMin = 0, hMax = 0, pMin = first.pitch, pMax = first.pitch, wide = true;
    for (const e of this.entries) {
      const h = angleDelta(first.heading, e.heading);
      if (h < hMin) hMin = h; if (h > hMax) hMax = h;
      if (e.pitch < pMin) pMin = e.pitch; if (e.pitch > pMax) pMax = e.pitch;
      if (e.estimate === null || e.estimate < SUSPECT_WIDE_ACCURACY_DEGREES) wide = false;
    }
    const still = hMax - hMin <= SUSPECT_STILL_DEGREES && pMax - pMin <= SUSPECT_STILL_DEGREES;
    const reason: CalibrationSuspectReason | null = !still ? null
      : this.offsetDrifted(time) ? 'offset-drift'
      : wide ? 'wide-accuracy' : null;
    return this.settle(reason, time);
  }

  /**
   * Signal 1: the mean offset of the window's newest second against its oldest second. It must
   * also stand out from the readings' own spread, so a compass that only wavers (signal 2) is
   * not taken for one that moved.
   */
  private offsetDrifted(time: number): boolean {
    const base = this.entries.find(e => e.offset !== null)?.offset ?? null;
    if (base === null) return false;
    const stats = (from: number, to: number) => {
      let n = 0, sum = 0, squares = 0;
      for (const e of this.entries) {
        if (e.offset === null || e.t < from || e.t > to) continue;
        const o = angleDelta(base, e.offset);
        n++; sum += o; squares += o * o;
      }
      const mean = n ? sum / n : 0;
      return { n, mean, variance: n > 1 ? Math.max(0, squares - n * mean * mean) / (n - 1) : 0 };
    };
    const old = stats(time - SUSPECT_WINDOW_MS, time - SUSPECT_WINDOW_MS + SUSPECT_EDGE_MS);
    const recent = stats(time - SUSPECT_EDGE_MS, time);
    if (old.n < SUSPECT_EDGE_READINGS || recent.n < SUSPECT_EDGE_READINGS) return false;
    const drift = Math.abs(recent.mean - old.mean);
    const standardError = Math.sqrt(old.variance / old.n + recent.variance / recent.n);
    return drift > SUSPECT_OFFSET_DRIFT_DEGREES && drift > 4 * standardError;
  }

  private settle(reason: CalibrationSuspectReason | null, time: number): CalibrationSuspect | null {
    if (reason) {
      this.lastActive = time;
      // A drifting offset is the stronger signal: it replaces "wide-accuracy", never the reverse.
      if (!this.suspect) this.suspect = { since: Math.round(time), reason };
      else if (reason === 'offset-drift') this.suspect.reason = reason;
    } else if (this.suspect && time - this.lastActive >= SUSPECT_CLEAR_MS) {
      this.suspect = null;
    }
    return this.get();
  }
}
