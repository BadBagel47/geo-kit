/**
 * Pointing at a target direction (F-024): how far the phone points from it, and a
 * noise-tolerant "on target" check modelled on ZoneMonitor. For things in the sky or on the
 * ground (`heading: 'aim', pitch: true`) and for plain compass directions (heading only).
 * Pure: no browser access; time is passed in (or read from performance.now()).
 */
import { DEG, angleDelta } from './math.js';
import type { GeoKitState } from './kit.js';

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Where the phone points: `kit.getState().direction` fits. */
export type AimDirection = { heading: number | null; pitch?: number | null };

/** The direction to find, in degrees. Leave `pitch` out (or null) to aim by compass direction only. */
export type AimTarget = { heading: number; pitch?: number | null };

export type AimOffset = {
  /** Signed degrees to turn: + = the target is to the right, − = to the left. In (-180, 180]. */
  right: number;
  /** Signed degrees to tilt: + = aim higher, − = aim lower. Null when aiming by heading only. */
  up: number | null;
  /**
   * The angle between the two directions in degrees (0..180). With pitch this is the
   * great-circle angle, which stays correct near straight up or down, where `right` can be
   * large although the phone is almost on the target. Without pitch it is the size of `right`.
   */
  angle: number;
};

const unit = (heading: number, pitch: number): [number, number, number] => {
  const h = heading * DEG, p = pitch * DEG;
  return [Math.cos(p) * Math.sin(h), Math.cos(p) * Math.cos(h), Math.sin(p)];
};
const isNumber = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/**
 * How far the phone points from a target direction. Null when there is no heading, and when
 * the target has a height (pitch) but the direction has none (e.g. the game did not turn on
 * `pitch`, or the direction is a GPS course): a sky target cannot be judged by compass
 * direction alone. A target without pitch is judged by compass direction only (`up` is null).
 */
export function aimOffset(direction: AimDirection, target: AimTarget): AimOffset | null {
  if (!isNumber(direction.heading) || !isNumber(target.heading)) return null;
  const right = angleDelta(direction.heading, target.heading);
  const targetPitch = target.pitch, pitch = direction.pitch;
  if (!isNumber(targetPitch)) return { right, up: null, angle: Math.abs(right) };
  if (!isNumber(pitch)) return null;
  const a = unit(direction.heading, pitch), b = unit(target.heading, targetPitch);
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  // atan2 of the cross product keeps precision for very small angles, where acos loses it.
  const cross = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  return { right, up: targetPitch - pitch, angle: Math.atan2(cross, dot) / DEG };
}

/** "On target" when within this many degrees ... (owner's decision 2026-12-09). */
export const AIM_TOLERANCE_DEGREES = 5;
/** ... for this long. */
export const AIM_HOLD_MS = 1000;
/** Once on target, it is left only beyond the tolerance plus this many degrees. */
export const AIM_EXIT_MARGIN_DEGREES = 3;

/**
 * The direction to feed `AimMonitor` from `kit.getState()`: only a live compass reading
 * (status "ok"). Null while the compass is stale, the pose is unusable (the heading shown is
 * then only held) or the direction comes from the GPS course, so a frozen or borrowed heading
 * never counts as pointing at the target.
 */
export function aimableDirection(state: GeoKitState): AimDirection | null {
  const { direction, compass } = state;
  if (direction.source !== 'compass' || compass?.status !== 'ok' || !isNumber(direction.heading)) return null;
  return { heading: direction.heading, pitch: direction.pitch };
}

export type AimOptions = {
  target: AimTarget;
  /** Angle (degrees) from the target that counts as pointing at it. Default 5. */
  tolerance?: number;
  /** The phone must stay within the tolerance this long to be on target. Default 1000 ms. */
  holdMs?: number;
  /**
   * Once on target, it is left only when the angle exceeds tolerance + exitMargin, so noise
   * at the edge does not make it flicker. Default 3 (degrees).
   */
  exitMargin?: number;
  /**
   * Updates further apart than this (ms) restart the hold, since nothing is known in between.
   * Default the larger of 500 and `holdMs`. Call `update()` on every change and on a timer of
   * at most a quarter of `holdMs`: geo-kit sends no change while the reading is steady.
   */
  maxGapMs?: number;
};

export type AimResult = {
  onTarget: boolean;
  /** True on the update where the target was found / lost. */
  entered: boolean;
  exited: boolean;
  /** The values of `aimOffset()`, or null when there is no heading. */
  angle: number | null;
  right: number | null;
  up: number | null;
};

/**
 * Noise-tolerant "is the phone pointing at the target?". On target when the angle has been
 * within the tolerance continuously for `holdMs`; off again when it exceeds
 * tolerance + exitMargin, or when the heading is lost.
 */
export class AimMonitor {
  private readonly target: AimTarget;
  private readonly tolerance: number;
  private readonly holdMs: number;
  private readonly exitAngle: number;
  private readonly maxGapMs: number;
  private withinSince: number | null = null;
  private lastTime: number | null = null;
  private on = false;

  constructor(options: AimOptions) {
    const num = (v: number | undefined, fallback: number) => (isNumber(v) ? v : fallback);
    this.target = { heading: options.target.heading, pitch: options.target.pitch ?? null };
    this.tolerance = Math.max(0, num(options.tolerance, AIM_TOLERANCE_DEGREES));
    this.holdMs = Math.max(0, num(options.holdMs, AIM_HOLD_MS));
    this.exitAngle = this.tolerance + Math.max(0, num(options.exitMargin, AIM_EXIT_MARGIN_DEGREES));
    this.maxGapMs = Math.max(0, num(options.maxGapMs, Math.max(500, this.holdMs)));
  }

  get isOnTarget(): boolean { return this.on; }

  reset(): void { this.withinSince = null; this.lastTime = null; this.on = false; }

  /**
   * Feed the current direction, best `aimableDirection(kit.getState())`, on every state change
   * and on a timer (see `maxGapMs`). `time` in ms on a steady clock, default `performance.now()`.
   */
  update(direction: AimDirection | null, time = now()): AimResult {
    const offset = direction ? aimOffset(direction, this.target) : null;
    if (!offset || !isNumber(time)) {
      const exited = this.on;
      this.reset();
      return { onTarget: false, entered: false, exited, angle: offset?.angle ?? null, right: offset?.right ?? null, up: offset?.up ?? null };
    }
    // A gap or a clock going backwards: what happened in between is unknown, so the hold restarts.
    if (this.lastTime !== null && (time < this.lastTime || time - this.lastTime > this.maxGapMs)) this.withinSince = null;
    this.lastTime = time;
    let entered = false, exited = false;
    if (this.on) {
      if (offset.angle > this.exitAngle) { this.on = false; this.withinSince = null; exited = true; }
    } else if (offset.angle <= this.tolerance) {
      this.withinSince ??= time;
      if (time - this.withinSince >= this.holdMs) { this.on = true; entered = true; }
    } else {
      this.withinSince = null;
    }
    return { onTarget: this.on, entered, exited, ...offset };
  }
}
