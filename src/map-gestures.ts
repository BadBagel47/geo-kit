/**
 * Map gestures like Google Maps (F-035), as a pure recogniser: no DOM, time passed in.
 * The browser wiring and the map-library adapters are in map.ts.
 *
 * - Double tap: zoom in one step around the finger.
 * - Double tap, hold and swipe: one-handed zoom around the point of the second tap, stepless
 *   while the finger moves (down = in, up = out, like Google Maps), snapped when it lifts.
 * - Two-finger tap: zoom out one step.
 * - A single tap is reported only once a double tap is ruled out, so a project that picks
 *   something with a tap does not also pick it on a double tap (the model is vilse F-041).
 */

/** Two taps closer than this in time ... */
export const DOUBLE_TAP_MS = 250;
/** ... and in space make a double tap. */
export const DOUBLE_TAP_PX = 40;
/** A finger that moves more than this is dragging, not tapping. */
export const TAP_SLOP_PX = 10;
/** A tap held longer than this is a press, not a tap. */
export const TAP_MAX_MS = 350;
/** The one-handed zoom changes one zoom level per this many pixels of swipe. */
export const PX_PER_ZOOM_LEVEL = 120;
/** After a gesture, a single tap is ignored for this long (the finger lifting is no tap). */
export const AFTER_GESTURE_MS = 400;

export type Point = { x: number; y: number };

export type GestureAction =
  /** Disable the map's own panning: the second tap of a double tap has begun. */
  | { type: 'hold' }
  /** Give panning back. */
  | { type: 'release' }
  /** One-handed zoom: set this (fractional) zoom around the point, without animation. */
  | { type: 'zoomTo'; zoom: number; around: Point }
  /** Zoom by this many whole steps around the point, animated (+1 = in, -1 = out). */
  | { type: 'zoomBy'; delta: number; around: Point }
  /** End of a one-handed zoom: snap to the nearest whole zoom around the point. */
  | { type: 'snap'; around: Point }
  /** A single tap, once a double tap is ruled out. */
  | { type: 'tap'; at: Point };

type Down = { at: Point; time: number; tapAllowed: boolean };

export class MapGestureRecognizer {
  private lastTap: (Down & { end: number }) | null = null;
  private current: Down | null = null;
  private second = false;
  private zooming = false;
  private startZoom = 0;
  private moved = false;
  private pendingTap: { at: Point; due: number } | null = null;
  private quietUntil = -Infinity;
  private twoFinger: { time: number; moved: boolean; start: Point[] } | null = null;

  constructor(private readonly options: { tapWaitMs?: number; pxPerZoomLevel?: number } = {}) {}

  /** Never shorter than the double-tap window, or a double tap would also report a tap. */
  private get tapWaitMs(): number { return Math.max(DOUBLE_TAP_MS, this.options.tapWaitMs ?? DOUBLE_TAP_MS); }

  /**
   * One finger down. `zoom` is the map's zoom now (needed if a one-handed zoom begins).
   * `tapAllowed` false: a single tap here is not reported (e.g. on a marker), gestures still work.
   */
  down(at: Point, time: number, zoom: number, tapAllowed = true): GestureAction[] {
    this.current = { at, time, tapAllowed };
    this.moved = false;
    this.zooming = false;
    const last = this.lastTap;
    this.second = !!last && time - last.end <= DOUBLE_TAP_MS && dist(last.at, at) <= DOUBLE_TAP_PX;
    if (this.second) {
      // The single tap that started this is no tap after all.
      this.pendingTap = null;
      this.startZoom = zoom;
      return [{ type: 'hold' }];
    }
    // A touch elsewhere: the waiting tap can no longer become a double tap, so it is a tap now.
    const waiting = this.pendingTap;
    this.pendingTap = null;
    return waiting ? [{ type: 'tap', at: waiting.at }] : [];
  }

  /** The finger moved. Returns a zoom while a one-handed zoom runs. */
  move(at: Point): GestureAction[] {
    const c = this.current;
    if (!c) return [];
    const dy = at.y - c.at.y;
    if (!this.moved && dist(c.at, at) > TAP_SLOP_PX) this.moved = true;
    if (!this.second || !this.moved) return [];
    this.zooming = true;
    return [{ type: 'zoomTo', zoom: this.startZoom + dy / (this.options.pxPerZoomLevel ?? PX_PER_ZOOM_LEVEL), around: c.at }];
  }

  /** The finger lifted. */
  up(at: Point, time: number): GestureAction[] {
    const c = this.current;
    this.current = null;
    if (!c) return [];
    if (this.second) {
      this.second = false;
      this.lastTap = null;
      this.quietUntil = time + AFTER_GESTURE_MS;
      if (this.zooming) return [{ type: 'snap', around: c.at }, { type: 'release' }];
      // A second tap held still for long is no double tap.
      if (time - c.time > TAP_MAX_MS) return [{ type: 'release' }];
      return [{ type: 'zoomBy', delta: 1, around: c.at }, { type: 'release' }];
    }
    const isTap = !this.moved && time - c.time <= TAP_MAX_MS && dist(c.at, at) <= TAP_SLOP_PX;
    this.lastTap = isTap ? { ...c, end: time } : null;
    if (isTap && c.tapAllowed && time >= this.quietUntil) this.pendingTap = { at: c.at, due: time + this.tapWaitMs };
    return [];
  }

  /**
   * Two or more fingers are down: a pinch or a two-finger tap, never a one-finger gesture. A
   * one-handed zoom that was running is snapped and panning given back first.
   */
  twoFingersDown(time: number, points: Point[] = []): GestureAction[] {
    const out = this.endOneFinger();
    this.lastTap = null; this.pendingTap = null;
    // A finger added to a two-finger touch keeps its start; only a new touch restarts it.
    if (!this.twoFinger) this.twoFinger = { time, moved: false, start: points };
    else if (points.length > this.twoFinger.start.length) this.twoFinger.moved = true; // three fingers: no tap
    return out;
  }

  /** Fingers moved while two were down: beyond the slop it is a pinch, which the map handles. */
  twoFingersMoved(points: Point[] = []): void {
    const t = this.twoFinger;
    if (!t) return;
    if (!points.length || points.some((p, i) => !t.start[i] || dist(p, t.start[i]) > TAP_SLOP_PX)) t.moved = true;
  }

  /** The touch was cancelled (a call, the app switched): end any gesture cleanly. */
  cancel(): GestureAction[] {
    const out = this.endOneFinger();
    this.lastTap = null; this.twoFinger = null;
    return out;
  }

  private endOneFinger(): GestureAction[] {
    const c = this.current;
    const out: GestureAction[] = [];
    if (this.second && this.zooming && c) out.push({ type: 'snap', around: c.at });
    if (this.second) out.push({ type: 'release' });
    this.current = null; this.second = false; this.zooming = false;
    return out;
  }

  /** The last finger lifted after a two-finger touch: a quick one without movement zooms out. */
  twoFingersUp(time: number, around: Point): GestureAction[] {
    const t = this.twoFinger;
    this.twoFinger = null;
    if (!t) return [];
    this.quietUntil = time + AFTER_GESTURE_MS;
    return !t.moved && time - t.time <= TAP_MAX_MS ? [{ type: 'zoomBy', delta: -1, around }] : [];
  }

  /** Call on a timer (e.g. every 50 ms): reports a single tap once its wait has passed. */
  poll(time: number): GestureAction[] {
    const p = this.pendingTap;
    if (!p || time < p.due) return [];
    this.pendingTap = null;
    return [{ type: 'tap', at: p.at }];
  }

  /** When the next single tap is due, if one is waiting (for scheduling a timer). */
  get tapDue(): number | null { return this.pendingTap?.due ?? null; }

  reset(): void {
    this.lastTap = null; this.current = null; this.second = false; this.zooming = false;
    this.pendingTap = null; this.twoFinger = null;
  }
}

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
