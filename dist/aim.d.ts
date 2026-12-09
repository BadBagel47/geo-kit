import type { GeoKitState } from './kit.js';
/** Where the phone points: `kit.getState().direction` fits. */
export type AimDirection = {
    heading: number | null;
    pitch?: number | null;
};
/** The direction to find, in degrees. Leave `pitch` out (or null) to aim by compass direction only. */
export type AimTarget = {
    heading: number;
    pitch?: number | null;
};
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
/**
 * How far the phone points from a target direction. Null when there is no heading, and when
 * the target has a height (pitch) but the direction has none (e.g. the game did not turn on
 * `pitch`, or the direction is a GPS course): a sky target cannot be judged by compass
 * direction alone. A target without pitch is judged by compass direction only (`up` is null).
 */
export declare function aimOffset(direction: AimDirection, target: AimTarget): AimOffset | null;
/** "On target" when within this many degrees ... (owner's decision 2026-12-09). */
export declare const AIM_TOLERANCE_DEGREES = 5;
/** ... for this long. */
export declare const AIM_HOLD_MS = 1000;
/** Once on target, it is left only beyond the tolerance plus this many degrees. */
export declare const AIM_EXIT_MARGIN_DEGREES = 3;
/**
 * The direction to feed `AimMonitor` from `kit.getState()`: only a live compass reading
 * (status "ok"). Null while the compass is stale, the pose is unusable (the heading shown is
 * then only held) or the direction comes from the GPS course, so a frozen or borrowed heading
 * never counts as pointing at the target.
 */
export declare function aimableDirection(state: GeoKitState): AimDirection | null;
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
export declare class AimMonitor {
    private readonly target;
    private readonly tolerance;
    private readonly holdMs;
    private readonly exitAngle;
    private readonly maxGapMs;
    private withinSince;
    private lastTime;
    private on;
    constructor(options: AimOptions);
    get isOnTarget(): boolean;
    reset(): void;
    /**
     * Feed the current direction, best `aimableDirection(kit.getState())`, on every state change
     * and on a timer (see `maxGapMs`). `time` in ms on a steady clock, default `performance.now()`.
     */
    update(direction: AimDirection | null, time?: number): AimResult;
}
