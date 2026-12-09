/**
 * Turns raw orientation samples into a heading (and optional pitch) for one fixed pointing mode.
 * Pure and deterministic: time and screen angle are passed in, so it can be unit tested.
 *
 * Modes (chosen by the project, never switched automatically):
 * - "map": the heading of the screen's top edge. For a phone held flat or tilted, like a map.
 * - "aim": the direction the back of the phone points. For a phone held up to sight at something.
 *          With `pitch` enabled it also reports how far up or down the phone aims.
 */
import {
  type Mat3, type Vec3, BACK_OF_DEVICE, DEG, SCREEN_NORMAL, angleDelta, headingOf, matrixFromEuler,
  matrixFromQuaternion, normalizeDegrees, pitchOf, screenUpInDevice, toEarth,
} from './math.js';

export type PointingMode = 'map' | 'aim';
export type PoseHint = 'hold-flatter' | 'hold-up' | 'hold-lower' | null;

export type OrientationOptions = {
  mode: PointingMode;
  /** Aim mode only: also report pitch and keep tracking when aiming at sky or ground. */
  pitch?: boolean;
  /** Smoothing time constant in ms. 0 disables smoothing. Default 150. Not used with `smoothing: 'adaptive'`. */
  smoothingMs?: number;
  /**
   * "fixed" (default): always `smoothingMs`. "adaptive" (F-024): steadier while the phone is
   * held still and quick when it turns, see `adaptiveSmoothingMs()`. Meant for aiming at things.
   */
  smoothing?: SmoothingMode;
};

export type SmoothingMode = 'fixed' | 'adaptive';

/**
 * Adaptive smoothing (F-024, from noxari B-023): the time constant when the new reading is at
 * most ADAPTIVE_REST_DEGREES from the shown direction (sensor noise while held still) ...
 */
export const ADAPTIVE_REST_MS = 900, ADAPTIVE_REST_DEGREES = 0.6;
/** ... and when it is at least ADAPTIVE_MOVE_DEGREES away (a real turn). */
export const ADAPTIVE_MOVE_MS = 110, ADAPTIVE_MOVE_DEGREES = 5;

/**
 * The smoothing time constant in ms for a reading `differenceDegrees` away from the shown
 * direction: 900 ms at 0.6° or less, 110 ms at 5° or more, interpolated on a logarithmic
 * scale in between, so there is no threshold to step over. Trade-off: after a turn the last
 * fraction of a degree settles over about a second.
 */
export function adaptiveSmoothingMs(differenceDegrees: number): number {
  const t = Math.max(0, Math.min(1, Math.log(Math.max(differenceDegrees, 1e-6) / ADAPTIVE_REST_DEGREES) / Math.log(ADAPTIVE_MOVE_DEGREES / ADAPTIVE_REST_DEGREES)));
  return ADAPTIVE_REST_MS * (ADAPTIVE_MOVE_MS / ADAPTIVE_REST_MS) ** t;
}

export type EulerSample = {
  alpha: number | null; beta: number | null; gamma: number | null;
  /** True when alpha is referenced to north (deviceorientationabsolute, or absolute=true). */
  absolute: boolean;
  /** iOS Safari: webkitCompassHeading / webkitCompassAccuracy. */
  compassHeading?: number | null;
  compassAccuracy?: number | null;
};

export type OrientationOutput = {
  /** Last valid heading in degrees, held while the pose is unusable. */
  heading: number | null;
  /** Aim mode with pitch: elevation in degrees (-90 ground ... +90 sky). Otherwise null. */
  pitch: number | null;
  /** True when this sample gave a usable heading for the chosen mode. */
  valid: boolean;
  /** Advice for the player when the pose does not suit the mode. */
  hint: PoseHint;
  /** iOS compass accuracy in degrees when available, otherwise null. */
  accuracy: number | null;
  /** True when the compass reports that it needs calibration (iOS only). */
  needsCalibration: boolean;
  /** This sample's own heading, before smoothing (null when the pose gives none). For the accuracy estimate (F-022). */
  sampleHeading?: number | null;
};

/** Map mode: the screen's top edge must keep this much horizontal length (about 75° tilt). */
const MAP_ENTER = 0.3, MAP_LEAVE = 0.22;
/** Aim mode without pitch: usable between these elevations, with 5° hysteresis. */
const AIM_MIN = -65, AIM_MAX = 65, AIM_HYST = 5;
/** Aim mode with pitch: the heading is undefined near straight up/down. */
const AIM_PITCH_LIMIT = 86;
/** iOS: an offset change above this many degrees is first treated as a bad reading. */
const IOS_OUTLIER = 30;
/** iOS: the fastest the learned offset may move, in degrees per second. */
const IOS_MAX_RATE = 180;
/** iOS accuracy (degrees) above which we suggest calibration. */
export const POOR_COMPASS_ACCURACY = 25;

export class OrientationTracker {
  private readonly mode: PointingMode;
  private readonly withPitch: boolean;
  private readonly tau: number;
  private readonly adaptive: boolean;
  private smoothed: Vec3 | null = null;
  private lastTime: number | null = null;
  private heading: number | null = null;
  private pitch: number | null = null;
  private poseOk = true;
  private hint: PoseHint = null;
  /** iOS: difference between true and relative alpha, learned from webkitCompassHeading. */
  private iosOffset: number | null = null;
  private iosOutlierSince: number | null = null;
  private iosOffsetTime: number | null = null;
  /** iOS: a large offset change has been trusted and is being approached gradually. */
  private iosGliding = false;
  /** Manual correction added to every heading (e.g. after "align to north"). */
  private userOffset = 0;

  constructor(options: OrientationOptions) {
    this.mode = options.mode;
    this.withPitch = options.mode === 'aim' && options.pitch === true;
    this.adaptive = options.smoothing === 'adaptive';
    // Adaptive mode chooses the time constant per reading; any value above 0 keeps smoothing on.
    this.tau = this.adaptive ? ADAPTIVE_MOVE_MS : Math.max(0, options.smoothingMs ?? 150);
  }

  reset(): void {
    this.smoothed = null; this.lastTime = null; this.heading = null; this.pitch = null;
    this.poseOk = true; this.hint = null; this.iosOffset = null; this.iosOutlierSince = null; this.iosOffsetTime = null; this.iosGliding = false;
  }

  setUserOffset(degrees: number): void { this.userOffset = normalizeDegrees(degrees); this.smoothed = null; }
  getUserOffset(): number { return this.userOffset; }

  /** Heading without the manual correction, for "align to north". */
  rawHeading(): number | null {
    return this.heading === null ? null : normalizeDegrees(this.heading - this.userOffset);
  }

  /** Feed a DeviceOrientation event. Returns null when the sample carries no north reference. */
  pushEuler(sample: EulerSample, time: number, screenAngle = 0): OrientationOutput | null {
    const { alpha, beta, gamma } = sample;
    if (![alpha, beta, gamma].every(v => typeof v === 'number' && Number.isFinite(v))) return null;
    let trueAlpha: number | null = null, accuracy: number | null = null, needsCalibration = false;
    const ch = sample.compassHeading;
    if (typeof ch === 'number' && Number.isFinite(ch)) {
      // iOS: alpha has an arbitrary zero. webkitCompassHeading is the north-referenced
      // heading equivalent of alpha (heading = 360 - alpha), so learn the offset between them.
      const acc = sample.compassAccuracy;
      accuracy = typeof acc === 'number' && Number.isFinite(acc) ? acc : null;
      needsCalibration = accuracy !== null && (accuracy < 0 || accuracy > POOR_COMPASS_ACCURACY);
      if (accuracy === null || accuracy >= 0) this.learnIosOffset(normalizeDegrees(-ch - (alpha as number)), time);
      if (this.iosOffset !== null) trueAlpha = (alpha as number) + this.iosOffset;
    } else if (sample.absolute) {
      trueAlpha = alpha as number;
    }
    if (trueAlpha === null) return null;
    const out = this.pushMatrix(matrixFromEuler(trueAlpha, beta as number, gamma as number), time, screenAngle);
    return { ...out, accuracy, needsCalibration };
  }

  /** Feed an AbsoluteOrientationSensor quaternion (already north-referenced). */
  pushQuaternion(quaternion: readonly number[] | null, time: number, screenAngle = 0): OrientationOutput | null {
    const m = quaternion ? matrixFromQuaternion(quaternion) : null;
    return m ? this.pushMatrix(m, time, screenAngle) : null;
  }

  /** Feed a device-to-earth rotation matrix. */
  pushMatrix(m: Mat3, time: number, screenAngle = 0): OrientationOutput {
    const axis = this.mode === 'map' ? screenUpInDevice(screenAngle) : BACK_OF_DEVICE;
    const v = toEarth(m, axis);
    const usable = this.mode === 'map' ? this.mapPose(m, v) : this.aimPose(v);
    const smoothed = this.smooth(v, time);
    if (this.withPitch) this.pitch = pitchOf(smoothed);
    if (usable) {
      const { heading } = headingOf(smoothed);
      this.heading = normalizeDegrees(heading + this.userOffset);
    }
    const sampleHeading = usable ? normalizeDegrees(headingOf(v).heading + this.userOffset) : null;
    return { heading: this.heading, pitch: this.withPitch ? this.pitch : null, valid: usable, hint: this.hint, accuracy: null, needsCalibration: false, sampleHeading };
  }

  private mapPose(m: Mat3, screenUp: Vec3): boolean {
    const { horizontal } = headingOf(screenUp);
    const facingUp = toEarth(m, SCREEN_NORMAL)[2] > 0;
    const limit = this.poseOk ? MAP_LEAVE : MAP_ENTER;
    this.poseOk = facingUp && horizontal >= limit;
    this.hint = this.poseOk ? null : 'hold-flatter';
    if (!this.poseOk) this.smoothed = null;
    return this.poseOk;
  }

  private aimPose(back: Vec3): boolean {
    const pitch = pitchOf(back);
    if (this.withPitch) {
      // Pitch keeps working; only the compass direction is undefined straight up/down.
      this.hint = null;
      this.poseOk = Math.abs(pitch) < AIM_PITCH_LIMIT;
      return this.poseOk;
    }
    const slack = this.poseOk ? AIM_HYST : -AIM_HYST;
    const low = pitch < AIM_MIN - slack, high = pitch > AIM_MAX + slack;
    this.poseOk = !low && !high;
    this.hint = low ? 'hold-up' : high ? 'hold-lower' : null;
    if (!this.poseOk) this.smoothed = null;
    return this.poseOk;
  }

  /** Exponential smoothing of the pointing vector; avoids 359°/0° wrap problems. */
  private smooth(v: Vec3, time: number): Vec3 {
    const dt = this.lastTime === null ? Infinity : Math.max(0, time - this.lastTime);
    this.lastTime = time;
    if (!this.smoothed || this.tau === 0 || !Number.isFinite(dt) || dt > 1000) { this.smoothed = v; return v; }
    const s = this.smoothed;
    let tau = this.tau;
    if (this.adaptive) {
      const dot = Math.max(-1, Math.min(1, s[0] * v[0] + s[1] * v[1] + s[2] * v[2]));
      tau = adaptiveSmoothingMs(Math.acos(dot) / DEG);
    }
    const k = 1 - Math.exp(-dt / tau);
    const next: Vec3 = [s[0] + (v[0] - s[0]) * k, s[1] + (v[1] - s[1]) * k, s[2] + (v[2] - s[2]) * k];
    const n = Math.hypot(...next);
    this.smoothed = n > 1e-6 ? [next[0] / n, next[1] / n, next[2] / n] : v;
    return this.smoothed;
  }

  /** iOS: the learned offset between relative alpha and north, for diagnostics. */
  getIosOffset(): number | null { return this.iosOffset; }

  private learnIosOffset(raw: number, time: number): void {
    if (this.iosOffset === null) { this.iosOffset = raw; this.iosOffsetTime = time; return; }
    const dt = this.iosOffsetTime === null ? 0 : Math.max(0, time - this.iosOffsetTime);
    this.iosOffsetTime = time;
    const d = angleDelta(this.iosOffset, raw);
    if (Math.abs(d) > IOS_OUTLIER && !this.iosGliding) {
      // A large jump must persist for a second before it is trusted (ignores single bad readings).
      if (this.iosOutlierSince === null) this.iosOutlierSince = time;
      if (time - this.iosOutlierSince < 1000) return;
      // Trusted: glide to the new value instead of stepping (D-015). One-step corrections
      // of this size are what players experience as the compass "changing direction hard".
      this.iosGliding = true;
      this.iosOutlierSince = null;
      return;
    }
    this.iosOutlierSince = null;
    if (this.iosGliding && Math.abs(d) < 1) this.iosGliding = false;
    // Blend towards the measured offset, never faster than IOS_MAX_RATE.
    const limit = IOS_MAX_RATE * dt / 1000;
    const step = Math.max(-limit, Math.min(limit, d * (1 - Math.exp(-dt / 400))));
    this.iosOffset = normalizeDegrees(this.iosOffset + step);
  }
}
