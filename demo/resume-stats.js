// Coming back to the page (D-018, test 1): after the phone was locked or another app was used,
// how long until the direction and GPS work again, and whether the tester had to tap.
// The most common real-life failure in blaster. Pure: times and state are passed in; the
// returns and an open "hidden since" mark can be saved, so a page that was reloaded or thrown
// away by the browser while hidden is recorded too.

/** A return is given up on after this long; the value is then recorded as "not back". */
export const RESUME_GIVE_UP_MS = 30000;
const MAX_RETURNS = 20;
const round = (v, digits = 1) => v === null || v === undefined ? null : Math.round(v * 10 ** digits) / 10 ** digits;
const usableCompass = status => status === 'ok' || status === 'pose';
const PROBLEMS = ['missing', 'denied', 'no-north', 'unsupported', 'insecure'];

export class ResumeStats {
  /**
   * `saved` (from `save()`): the returns so far and, when the page was hidden when it went away,
   * that moment; a load that finds it is recorded as a return with `reloaded: true`.
   */
  constructor(saved = null, nowEpoch = Date.now(), now = 0) {
    this.returns = Array.isArray(saved?.returns) ? saved.returns.slice(-MAX_RETURNS) : [];
    this.hidden = null;
    this.pending = null;
    if (saved?.hidden && nowEpoch - saved.hidden.at < 6 * 3600e3) {
      this.pending = this.start(now, nowEpoch, saved.hidden, true);
    }
  }

  /** What to keep in browser storage: no positions. */
  save() { return { returns: this.returns, hidden: this.hidden }; }

  /** The tester touched the page (a tap on a retry button or a start screen counts). */
  noteTap(now) { if (this.pending && now > this.pending.shownAt) this.pending.tap = true; }

  /**
   * Feed on every change, on visibilitychange and about twice a second. `now` is a steady
   * clock in ms, `epochNow` the wall clock (it keeps running while the phone sleeps).
   */
  update(now, epochNow, state, hidden) {
    const compassOk = usableCompass(state.compass?.status);
    const gpsOk = ['ok', 'weak'].includes(state.location?.status ?? '');
    const fixTime = state.location?.fix?.timestamp ?? null;
    if (hidden) {
      if (!this.hidden) {
        const p = this.pending;
        // A return that had not finished: it was interrupted, not a failure, and what was
        // expected then is still expected.
        if (p) this.finish(now, true);
        this.hidden = {
          at: epochNow,
          compass: compassOk || Boolean(p?.expectCompass && p.compassMs === null),
          gps: gpsOk || Boolean(p?.expectGps && p.gpsMs === null),
          fixTime: p ? p.fixTimeBefore : fixTime,
        };
      }
      return;
    }
    if (this.hidden) {
      this.pending = this.start(now, epochNow, this.hidden, false);
      this.hidden = null;
    }
    const p = this.pending;
    if (!p) return;
    const status = state.compass?.status;
    if (PROBLEMS.includes(status)) p.worst = status;
    // The state seen at the very moment the page shows may still be the one from before hiding.
    if (now === p.shownAt) return;
    if (p.expectCompass && p.compassMs === null && compassOk) p.compassMs = now - p.shownAt;
    // A fix newer than the last one seen before hiding (the wall clocks of fixes may lag).
    const fresh = fixTime !== null && (p.fixTimeBefore === null || fixTime > p.fixTimeBefore);
    if (p.expectGps && p.gpsMs === null && gpsOk && fresh) p.gpsMs = now - p.shownAt;
    const done = (!p.expectCompass || p.compassMs !== null) && (!p.expectGps || p.gpsMs !== null);
    if (done || now - p.shownAt >= RESUME_GIVE_UP_MS) this.finish(now, false);
  }

  start(now, epochNow, hidden, reloaded) {
    return {
      shownAt: now, hiddenMs: Math.max(0, epochNow - hidden.at), reloaded,
      expectCompass: Boolean(hidden.compass), expectGps: Boolean(hidden.gps), fixTimeBefore: hidden.fixTime ?? null,
      compassMs: null, gpsMs: null, tap: false, worst: null,
    };
  }

  finish(now, interrupted) {
    const p = this.pending;
    this.pending = null;
    const value = (expect, ms) => !expect ? null : ms !== null ? round(ms / 1000) : interrupted ? 'interrupted' : 'not back';
    this.returns.push({
      hiddenS: round(p.hiddenMs / 1000),
      reloaded: p.reloaded,
      compassS: value(p.expectCompass, p.compassMs),
      gpsS: value(p.expectGps, p.gpsMs),
      tap: p.tap,
      worst: p.worst,
      interruptedAfterS: interrupted ? round((now - p.shownAt) / 1000) : null,
    });
    if (this.returns.length > MAX_RETURNS) this.returns.shift();
  }

  clear() { this.returns = []; }

  /** The newest return as one line for the page, or null. */
  latest() {
    const r = this.returns[this.returns.length - 1];
    return r ? describe(r) : null;
  }

  summary() {
    const done = this.returns.filter(r => r.interruptedAfterS === null);
    const seconds = key => done.map(r => r[key]).filter(v => typeof v === 'number');
    const slowest = list => list.length ? Math.max(...list) : null;
    return {
      returns: this.returns.length,
      interrupted: this.returns.length - done.length,
      reloaded: this.returns.filter(r => r.reloaded).length,
      slowestCompassS: slowest(seconds('compassS')),
      slowestGpsS: slowest(seconds('gpsS')),
      notBack: done.filter(r => r.compassS === 'not back' || r.gpsS === 'not back').length,
      tapped: done.filter(r => r.tap).length,
      problems: done.filter(r => r.worst).length,
      list: this.returns.slice(-10).map(describe),
    };
  }
}

function describe(r) {
  const part = (name, v) => v === null ? null
    : v === 'not back' ? `${name} not back within ${RESUME_GIVE_UP_MS / 1000} s`
      : v === 'interrupted' ? `${name} not yet back` : `${name} after ${v} s`;
  const parts = [part('compass', r.compassS), part('GPS', r.gpsS)].filter(Boolean).join(', ') || 'nothing to resume';
  return `${r.reloaded ? 'page reloaded, ' : ''}hidden ${r.hiddenS} s: ${parts}`
    + `${r.interruptedAfterS !== null ? ` (hidden again after ${r.interruptedAfterS} s)` : ''}`
    + `${r.worst ? ` (compass was ${r.worst})` : ''}${r.tap ? ' (tester tapped)' : ''}`;
}
