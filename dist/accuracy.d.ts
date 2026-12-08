/** The narrowest an estimated accuracy gets, in ± degrees. */
export declare const ESTIMATE_MIN_DEGREES = 10;
/** The widest accuracy reported, in ± degrees (a half circle either way says "no idea"). */
export declare const ACCURACY_MAX_DEGREES = 90;
export declare class HeadingAccuracyEstimator {
    private readings;
    private value;
    private lastTime;
    reset(): void;
    /**
     * Feed one unsmoothed heading reading (or null when the pose gives none). Returns the
     * current estimate in ± degrees, or null until there are enough readings.
     */
    push(heading: number | null, time: number): number | null;
    /** The current estimate in ± degrees, rounded, or null. */
    get(): number | null;
}
export type AccuracyCone = {
    /** The cone's left edge, in degrees from north (0..360). */
    from: number;
    /** The cone's right edge, in degrees from north (0..360). */
    to: number;
    /** Half the cone's opening, in degrees. */
    halfAngle: number;
};
/**
 * The cone to draw around a heading: `direction` is `kit.getState().direction` (or anything
 * with `heading` and `accuracy`). The half angle is the accuracy clamped to `min`..`max`.
 * Null when there is no heading or no accuracy.
 */
export declare function accuracyCone(direction: {
    heading: number | null;
    accuracy?: number | null;
}, options?: {
    min?: number;
    max?: number;
}): AccuracyCone | null;
