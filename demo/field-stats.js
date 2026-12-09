// Field measurements for the test page's Playtest reports (F-017). Measured on the phone
// since the page loaded, kept small enough for a Playtest report (plain JSON, at most three
// levels, lists of at most 50 entries, texts of at most 500 characters). Never coordinates.
// Pure: time and state are passed in, so it can be unit tested.
import { angleDelta } from '../dist/index.js';

/** Turning faster than this (degrees per second) counts as moving the phone. */
export const MOVING_DEG_PER_S = 45;
/** The heading has settled when it stays within this many degrees ... */
export const SETTLED_WITHIN_DEG = 2;
/** ... for this long. */
export const SETTLED_FOR_MS = 2000;

const round = (v, digits = 1) => v === null || v === undefined ? null : Math.round(v * 10 ** digits) / 10 ** digits;
const keepLast = (list, max) => { if (list.length > max) list.splice(0, list.length - max); };

export class FieldStats {
  constructor(startedAt = 0) {
    this.startedAt = startedAt;
    this.lastAt = null;
    this.updates = 0;
    this.largestStep = { deg: 0, at: null };
    // Settling after a fast movement (D-014).
    this.lastHeading = null; this.lastHeadingAt = null;
    this.moving = false; this.moveEndAt = null; this.moveEndHeading = null;
    this.anchor = null; this.anchorAt = null;
    this.settles = [];
    // Stream offset (F-013): its spread while the phone is used says how far the two streams drift.
    this.offsetFirst = null; this.offsetNow = null; this.offsetMin = null; this.offsetMax = null;
    this.gps = { now: null, min: null, max: null };
    this.accuracy = { min: null, max: null };
    this.statusMs = {};
    this.lastStatus = null;
    this.changes = [];
    this.previous = null;
    // Calibration suspicion (F-023): how often and for how long, per reason.
    this.suspect = { count: 0, ms: 0, longestMs: 0, since: null, reasons: {} };
  }

  /** Feed the current state; call on every change and about once a second. */
  update(now, state, diagnostics) {
    const s = (now - this.startedAt) / 1000;
    const status = state.compass?.status ?? null;
    if (this.lastAt !== null && this.lastStatus) this.statusMs[this.lastStatus] = (this.statusMs[this.lastStatus] ?? 0) + (now - this.lastAt);
    this.lastAt = now; this.lastStatus = status;
    this.noteChanges(s, state, diagnostics);
    this.noteSuspect(now, diagnostics?.calibrationSuspect ?? null);

    const h = state.direction.heading;
    const usable = h !== null && (status === 'ok' || status === 'pose');
    if (usable) this.noteHeading(now, h);
    else { this.lastHeading = null; this.moving = false; this.anchor = null; }

    const offset = diagnostics?.offset ?? null;
    if (offset !== null) {
      this.offsetFirst ??= offset;
      const d = angleDelta(this.offsetFirst, offset);
      this.offsetNow = offset;
      this.offsetMin = this.offsetMin === null ? d : Math.min(this.offsetMin, d);
      this.offsetMax = this.offsetMax === null ? d : Math.max(this.offsetMax, d);
    }
    const cone = state.direction.accuracy;
    if (cone !== null && cone !== undefined && status === 'ok') {
      this.accuracy.min = this.accuracy.min === null ? cone : Math.min(this.accuracy.min, cone);
      this.accuracy.max = this.accuracy.max === null ? cone : Math.max(this.accuracy.max, cone);
    }
    const accuracy = state.location?.fix?.accuracy ?? null;
    if (accuracy !== null) {
      this.gps.now = Math.round(accuracy);
      this.gps.min = this.gps.min === null ? this.gps.now : Math.min(this.gps.min, this.gps.now);
      this.gps.max = this.gps.max === null ? this.gps.now : Math.max(this.gps.max, this.gps.now);
    }
  }

  noteHeading(now, h) {
    if (this.lastHeading !== null) {
      const step = Math.abs(angleDelta(this.lastHeading, h));
      if (step > 0) this.updates++;
      if (step > this.largestStep.deg) this.largestStep = { deg: step, at: (now - this.startedAt) / 1000 };
      const dt = (now - this.lastHeadingAt) / 1000;
      if (dt > 0 && step / dt > MOVING_DEG_PER_S && step > SETTLED_WITHIN_DEG) {
        this.moving = true; this.moveEndAt = now; this.moveEndHeading = h;
        this.anchor = h; this.anchorAt = now;
      }
    } else {
      this.updates++;
    }
    if (this.lastHeading !== h) this.lastHeadingAt = now;
    this.lastHeading = h;
    if (!this.moving) return;
    if (Math.abs(angleDelta(this.anchor, h)) > SETTLED_WITHIN_DEG) { this.anchor = h; this.anchorAt = now; return; }
    if (now - this.anchorAt >= SETTLED_FOR_MS) {
      this.settles.push({
        at: (this.moveEndAt - this.startedAt) / 1000,
        seconds: (this.anchorAt - this.moveEndAt) / 1000,
        creep: angleDelta(this.moveEndHeading, this.anchor),
      });
      keepLast(this.settles, 20);
      this.moving = false;
    }
  }

  noteSuspect(now, suspect) {
    const x = this.suspect;
    if (suspect && (x.since === null || x.reason !== suspect.reason)) {
      // A new suspicion, or one whose reason became the stronger one: both are counted.
      if (x.since === null) { x.since = now; x.count++; }
      x.reason = suspect.reason;
      x.reasons[suspect.reason] = (x.reasons[suspect.reason] ?? 0) + 1;
    } else if (!suspect && x.since !== null) {
      x.ms += now - x.since; x.longestMs = Math.max(x.longestMs, now - x.since); x.since = null; x.reason = null;
    }
  }

  noteChanges(s, state, diagnostics) {
    const now = {
      location: state.location?.status ?? null,
      compass: state.compass?.status ?? null,
      hint: state.compass?.hint ?? null,
      source: state.direction.source,
      north: state.direction.north,
      calSuspect: diagnostics?.calibrationSuspect?.reason ?? null,
    };
    if (this.previous) {
      for (const [key, value] of Object.entries(now)) {
        if (this.previous[key] !== value) this.changes.push(`${round(s)} s ${key} ${this.previous[key] ?? '—'} → ${value ?? '—'}`);
      }
      keepLast(this.changes, 30);
    }
    this.previous = now;
  }

  /** The summary added to each Playtest report: compact and without coordinates. */
  summary(now) {
    const seconds = {};
    for (const [status, ms] of Object.entries(this.statusMs)) seconds[status] = Math.round(ms / 1000);
    const open = this.suspect.since === null ? 0 : now - this.suspect.since;
    return {
      measured: {
        seconds: Math.round((now - this.startedAt) / 1000),
        headingUpdates: this.updates,
        largestStepDeg: round(this.largestStep.deg),
        largestStepAtS: round(this.largestStep.at),
        settledCount: this.settles.length,
        slowestSettleS: this.settles.length ? Math.max(...this.settles.map(x => round(x.seconds))) : null,
        largestCreepDeg: this.settles.length ? Math.max(...this.settles.map(x => round(Math.abs(x.creep)))) : null,
        streamOffsetNow: this.offsetNow,
        streamOffsetSpreadDeg: this.offsetMin === null ? null : round(this.offsetMax - this.offsetMin),
        headingAccuracyBest: this.accuracy.min, headingAccuracyWorst: this.accuracy.max,
        // F-023: times the compass was suspected uncalibrated, in total and the longest time.
        calSuspectCount: this.suspect.count,
        calSuspectS: round((this.suspect.ms + open) / 1000),
        calSuspectLongestS: round(Math.max(this.suspect.longestMs, open) / 1000),
        calSuspectReasons: Object.entries(this.suspect.reasons).map(([reason, n]) => `${reason} ${n}`).join(', ') || null,
        gpsAccuracyNow: this.gps.now, gpsAccuracyBest: this.gps.min, gpsAccuracyWorst: this.gps.max,
      },
      compassSeconds: seconds,
      // After each fast movement: when it ended, seconds until the heading stayed within 2° for
      // 2 s, and how far it crept meanwhile.
      settles: this.settles.slice(-10).map(x => `${round(x.at)} s: settled after ${round(x.seconds)} s, crept ${x.creep >= 0 ? '+' : ''}${round(x.creep)}°`),
      changes: this.changes.slice(-20),
    };
  }
}
