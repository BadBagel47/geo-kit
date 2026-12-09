/** How far back the signals look, in ms. */
export declare const SUSPECT_WINDOW_MS = 5000;
/** The phone is still when the relative stream's heading and pitch each stay within this many degrees over the window. */
export declare const SUSPECT_STILL_DEGREES = 3;
/**
 * Signal 1: the stream offset moves by more than this many degrees, while still: from the
 * window's oldest second to its newest, or from the first second of the still period to the
 * newest second (so a slow drift is caught too). Mean values of one second each.
 */
export declare const SUSPECT_OFFSET_DRIFT_DEGREES = 10;
/** Signal 2: the estimated accuracy is at least this many ± degrees through the whole window, while still. */
export declare const SUSPECT_WIDE_ACCURACY_DEGREES = 30;
/** The suspicion ends when no signal has been active for this long, in ms (long enough not to flap). */
export declare const SUSPECT_CLEAR_MS = 5000;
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
export declare class CalibrationSuspicion {
    private entries;
    /** When the readings became continuous (no gaps); the window must be covered since then. */
    private coveredSince;
    private suspect;
    private lastActive;
    /** Mean offset of the first second of the current still period, or null while moving. */
    private anchor;
    /** The relative heading and pitch when the anchor was set: the still period ends when they move away. */
    private anchorPose;
    reset(): void;
    get(): CalibrationSuspect | null;
    /** Feed one reading per north-referenced sample. Returns the current suspicion or null. */
    update(reading: CalibrationReading, time: number): CalibrationSuspect | null;
    /**
     * Signal 1: the mean offset of the newest second against the oldest second of the window,
     * and against the first second of the still period (the anchor, for slow drifts). The
     * change must also be larger than the spread within each of those seconds, so a compass
     * that only wavers (signal 2) is not taken for one that moved. Readings at sensor rates are
     * strongly correlated, so the spread is the peak-to-peak range, not a standard error.
     */
    private offsetDrifted;
    private settle;
}
