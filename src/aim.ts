/**
 * Pointing at a target direction (F-024): how far the phone points from it, and a
 * noise-tolerant "on target" check modelled on ZoneMonitor. For things in the sky or on the
 * ground (`heading: 'aim', pitch: true`) and for plain compass directions (heading only).
 * Pure: no browser access, time is passed in.
 */
import { DEG, angleDelta } from './math.js';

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
 * How far the phone points from a target direction. Null when there is no heading. Up/down
 * is used only when both the direction and the target have a pitch; otherwise the result is
 * by compass direction only (`up` is null).
 */
export function aimOffset(direction: AimDirection, target: AimTarget): AimOffset | null {
  if (!isNumber(direction.heading) || !isNumber(target.heading)) return null;
  const right = angleDelta(direction.heading, target.heading);
  if (!isNumber(direction.pitch) || !isNumber(target.pitch)) return { right, up: null, angle: Math.abs(right) };
  const a = unit(direction.heading, direction.pitch), b = unit(target.heading, target.pitch);
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  // atan2 of the cross product keeps precision for very small angles, where acos loses it.
  const cross = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  return { right, up: target.pitch - direction.pitch, angle: Math.atan2(cross, dot) / DEG };
}

/** "On target" when within this many degrees ... (owner's decision 2026-12-09). */
export const AIM_TOLERANCE_DEGREES = 5;
/** ... for this long. */
export const AIM_HOLD_MS = 1000;
/** Once on target, it is left only beyond the tolerance plus this many degrees. */
export const AIM_EXIT_MARGIN_DEGREES = 3;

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
  private withinSince: number | null = null;
  private on = false;

  constructor(options: AimOptions) {
    this.target = { heading: options.target.heading, pitch: options.target.pitch ?? null };
    this.tolerance = Math.max(0, options.tolerance ?? AIM_TOLERANCE_DEGREES);
    this.holdMs = Math.max(0, options.holdMs ?? AIM_HOLD_MS);
    this.exitAngle = this.tolerance + Math.max(0, options.exitMargin ?? AIM_EXIT_MARGIN_DEGREES);
  }

  get isOnTarget(): boolean { return this.on; }

  reset(): void { this.withinSince = null; this.on = false; }

  /** Feed the current direction (e.g. on every state change). `time` in ms, default Date.now(). */
  update(direction: AimDirection | null, time = Date.now()): AimResult {
    const offset = direction ? aimOffset(direction, this.target) : null;
    if (!offset) {
      const exited = this.on;
      this.reset();
      return { onTarget: false, entered: false, exited, angle: null, right: null, up: null };
    }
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
