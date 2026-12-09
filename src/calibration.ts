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
 * Signal 1: the stream offset moves by more than this many degrees, while still: from the
 * window's oldest second to its newest, or from the first second of the still period to the
 * newest second (so a slow drift is caught too). Mean values of one second each.
 */
export const SUSPECT_OFFSET_DRIFT_DEGREES = 10;
const SUSPECT_EDGE_MS = 1000;
/** Each of those seconds needs at least this many readings with an offset. */
const SUSPECT_EDGE_READINGS = 8;
/** Readings further apart than this (ms) restart the window: nothing is known in between. */
const SUSPECT_MAX_GAP_MS = 500;
/** Signal 2: the estimated accuracy is at least this many ± degrees through the whole window, while still. */
export const SUSPECT_WIDE_ACCURACY_DEGREES = 30;
/** The suspicion ends when no signal has been active for this long, in ms (long enough not to flap). */
export const SUSPECT_CLEAR_MS = 5000;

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
  /** Mean offset of the first second of the current still period, or null while moving. */
  private anchor: number | null = null;
  /** The relative heading and pitch when the anchor was set: the still period ends when they move away. */
  private anchorPose: { heading: number; pitch: number } | null = null;

  reset(): void { this.entries = []; this.coveredSince = null; this.suspect = null; this.lastActive = -Infinity; this.anchor = null; this.anchorPose = null; }

  get(): CalibrationSuspect | null { return this.suspect && { ...this.suspect }; }

  /** Feed one reading per north-referenced sample. Returns the current suspicion or null. */
  update(reading: CalibrationReading, time: number): CalibrationSuspect | null {
    if (reading.relativeHeading === null || reading.relativePitch === null || !Number.isFinite(time)) {
      // Without the relative stream nothing can be judged; a short gap also restarts the window.
      this.entries = []; this.coveredSince = null; this.anchor = null; this.anchorPose = null;
      return this.settle(null, time);
    }
    const last = this.entries[this.entries.length - 1];
    if (last && (time < last.t || time - last.t > SUSPECT_MAX_GAP_MS)) {
      // A pause in the readings (or a clock going back): the window must be covered afresh.
      this.entries = []; this.coveredSince = null; this.anchor = null; this.anchorPose = null;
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
    // The still period also ends when the phone has crept away from where it began (or the
    // gyro drifted): a slowly drifting gyro under a correct compass is no compass problem.
    const pose = this.anchorPose;
    const newest = this.entries[this.entries.length - 1];
    if (!still || (pose && (Math.abs(angleDelta(pose.heading, newest.heading)) > SUSPECT_STILL_DEGREES
      || Math.abs(newest.pitch - pose.pitch) > SUSPECT_STILL_DEGREES))) { this.anchor = null; this.anchorPose = null; }
    const reason: CalibrationSuspectReason | null = !still ? null
      : this.offsetDrifted(time) ? 'offset-drift'
      : wide ? 'wide-accuracy' : null;
    return this.settle(reason, time);
  }

  /**
   * Signal 1: the mean offset of the newest second against the oldest second of the window,
   * and against the first second of the still period (the anchor, for slow drifts). The
   * change must also be larger than the spread within each of those seconds, so a compass
   * that only wavers (signal 2) is not taken for one that moved. Readings at sensor rates are
   * strongly correlated, so the spread is the peak-to-peak range, not a standard error.
   */
  private offsetDrifted(time: number): boolean {
    const base = this.entries.find(e => e.offset !== null)?.offset ?? null;
    if (base === null) return false;
    const second = (from: number) => {
      let n = 0, sum = 0, min = Infinity, max = -Infinity;
      for (const e of this.entries) {
        if (e.offset === null || e.t < from || e.t > from + SUSPECT_EDGE_MS) continue;
        const o = angleDelta(base, e.offset);
        n++; sum += o; if (o < min) min = o; if (o > max) max = o;
      }
      return n < SUSPECT_EDGE_READINGS ? null : { mean: sum / n, range: max - min };
    };
    const old = second(time - SUSPECT_WINDOW_MS);
    const recent = second(time - SUSPECT_EDGE_MS);
    if (!old || !recent) return false;
    // The window has just become still: its oldest second starts the still period.
    if (this.anchor === null) {
      this.anchor = (base + old.mean + 360) % 360;
      this.anchorPose = { heading: this.entries[0].heading, pitch: this.entries[0].pitch };
    }
    const moved = (drift: number, ...ranges: number[]) => drift > SUSPECT_OFFSET_DRIFT_DEGREES && ranges.every(r => drift > r);
    const fromAnchor = Math.abs(angleDelta(this.anchor, (base + recent.mean + 360) % 360));
    return moved(Math.abs(recent.mean - old.mean), old.range, recent.range) || moved(fromAnchor, recent.range);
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
