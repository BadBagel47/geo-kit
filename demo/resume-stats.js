// Coming back to the page (D-018, test 1): after the phone was locked or another app was used,
// how long until the direction and GPS work again, and whether a tap was needed (iPhone).
// The most common real-life failure in blaster. Pure: time and state are passed in.

/** A return is given up on after this long; the value is then recorded as "not back". */
export const RESUME_GIVE_UP_MS = 30000;
const MAX_RETURNS = 20;
const round = (v, digits = 1) => v === null || v === undefined ? null : Math.round(v * 10 ** digits) / 10 ** digits;

export class ResumeStats {
  constructor() {
    this.hiddenAt = null;
    this.before = null;
    this.pending = null;
    this.returns = [];
  }

  /**
   * Feed on every change, on visibilitychange and about once a second. `now` is a steady clock
   * in ms, `epochNow` the wall clock (GPS fixes carry wall-clock times).
   */
  update(now, epochNow, state, hidden) {
    const compassOk = state.compass?.status === 'ok';
    const gpsOk = ['ok', 'weak'].includes(state.location?.status ?? '');
    if (hidden) {
      if (this.hiddenAt === null) {
        // A return still being watched is closed as it stands.
        if (this.pending) this.finish(now);
        this.hiddenAt = now;
        this.before = { compass: compassOk, gps: gpsOk };
      }
      return;
    }
    if (this.hiddenAt !== null) {
      this.pending = {
        shownAt: now, shownEpoch: epochNow, hiddenMs: now - this.hiddenAt,
        expectCompass: this.before.compass, expectGps: this.before.gps,
        compassMs: null, gpsMs: null, tap: false,
      };
      this.hiddenAt = null;
    }
    const p = this.pending;
    if (!p) return;
    if (state.compass?.needsGesture) p.tap = true;
    // The state seen at the very moment the page shows may still be the one from before hiding.
    if (now === p.shownAt) return;
    if (p.expectCompass && p.compassMs === null && compassOk) p.compassMs = now - p.shownAt;
    const fix = state.location?.fix;
    if (p.expectGps && p.gpsMs === null && gpsOk && fix && fix.timestamp >= p.shownEpoch) p.gpsMs = now - p.shownAt;
    const done = (!p.expectCompass || p.compassMs !== null) && (!p.expectGps || p.gpsMs !== null);
    if (done || now - p.shownAt >= RESUME_GIVE_UP_MS) this.finish(now);
  }

  finish() {
    const p = this.pending;
    this.pending = null;
    this.returns.push({
      hiddenS: round(p.hiddenMs / 1000),
      compassS: p.expectCompass ? (p.compassMs === null ? 'not back' : round(p.compassMs / 1000)) : null,
      gpsS: p.expectGps ? (p.gpsMs === null ? 'not back' : round(p.gpsMs / 1000)) : null,
      tap: p.tap,
    });
    if (this.returns.length > MAX_RETURNS) this.returns.shift();
  }

  /** The newest return as one line for the page, or null. */
  latest() {
    const r = this.returns[this.returns.length - 1];
    return r ? describe(r) : null;
  }

  summary() {
    const seconds = key => this.returns.map(r => r[key]).filter(v => typeof v === 'number');
    const slowest = list => list.length ? Math.max(...list) : null;
    return {
      returns: this.returns.length,
      slowestCompassS: slowest(seconds('compassS')),
      slowestGpsS: slowest(seconds('gpsS')),
      notBack: this.returns.filter(r => r.compassS === 'not back' || r.gpsS === 'not back').length,
      neededTap: this.returns.filter(r => r.tap).length,
      list: this.returns.slice(-10).map(describe),
    };
  }
}

function describe(r) {
  const part = (name, v) => v === null ? null : v === 'not back' ? `${name} not back within ${RESUME_GIVE_UP_MS / 1000} s` : `${name} after ${v} s`;
  return `hidden ${r.hiddenS} s: ${[part('compass', r.compassS), part('GPS', r.gpsS)].filter(Boolean).join(', ') || 'nothing to resume'}${r.tap ? ' (needed a tap)' : ''}`;
}
