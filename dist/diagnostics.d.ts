import type { PointingMode } from './orientation.js';
export type TraceValue = number | string | boolean | null;
export type TraceExport = {
    /** Shortest time between two rows, in ms. */
    intervalMs: number;
    /** Column names; every row has its values in this order. */
    columns: string[];
    rows: TraceValue[][];
};
export type Transition = {
    t: number;
    what: string;
    from: TraceValue;
    to: TraceValue;
};
/**
 * About one row per second for the last ten minutes, plus a list of state changes.
 * The dense sample list in the report covers only some 15–25 s at phone sensor rates, so
 * without this the start of a problem is usually gone when the report is downloaded.
 */
export declare class SessionTrace {
    private readonly intervalMs;
    private readonly maxRows;
    private readonly maxTransitions;
    private columns;
    private rows;
    private transitions;
    private lastSample;
    private lastHeading;
    private updates;
    private largestStep;
    constructor(intervalMs?: number, maxRows?: number, maxTransitions?: number);
    /** Call for every new heading: counts updates and keeps the largest single change per row. */
    noteHeading(heading: number | null): void;
    /**
     * Store a row if at least `intervalMs` has passed since the last one. `snapshot` is only
     * called when a row is stored. The row gets `t`, the snapshot's values, then `updates`
     * (heading changes since the last row) and `step` (largest single heading change, degrees).
     */
    sample(now: number, snapshot: () => Record<string, TraceValue>): boolean;
    /** Record a state change, e.g. the compass going from "ok" to "stale". */
    transition(now: number, what: string, from: TraceValue, to: TraceValue): void;
    export(): {
        trace: TraceExport;
        transitions: Transition[];
    };
}
export type StreamDifference = {
    /**
     * North-referenced heading minus relative heading for the pointing direction, 0..360.
     * The value itself is arbitrary; a change over time means the two streams drifted apart.
     * Null when no fresh pair exists or the phone points too close to straight up or down.
     */
    offset: number | null;
    /** North-referenced pitch minus relative pitch, in degrees. */
    pitchDifference: number | null;
};
/**
 * Compares the north-referenced orientation stream with the relative (gyro) one. geo-kit
 * reports headings from the north-referenced stream only; on Android this comparison is the
 * only compass quality signal a web page has. It cannot say which stream is wrong.
 */
export declare class StreamComparison {
    private readonly mode;
    private readonly maxGapMs;
    private absolute;
    private relative;
    constructor(mode: PointingMode, maxGapMs?: number);
    reset(): void;
    pushAbsolute(alpha: number, beta: number, gamma: number, time: number, screenAngle?: number): void;
    pushRelative(alpha: number, beta: number, gamma: number, time: number, screenAngle?: number): void;
    /** Difference between the latest pair of readings, or nulls when they are too far apart in time. */
    get(): StreamDifference;
    /**
     * The relative stream's own heading and pitch when a reading is at most `maxAgeMs` old, for
     * judging whether the phone is still (F-023). The heading has an arbitrary zero.
     */
    relativePointing(time: number, maxAgeMs?: number): {
        heading: number | null;
        pitch: number;
    } | null;
    private pointing;
}
export type DenseSample = Record<string, unknown>;
export type FrozenWindow = {
    /** When the window was frozen, on the same clock as `t` in trace, transitions and samples. */
    t: number;
    /** What froze it, e.g. "compass:stale", "heading-step 23°" or "marked". */
    reason: string;
    /** Further triggers that came while this window was still collecting its "after" readings. */
    also: {
        t: number;
        reason: string;
    }[];
    /** The dense readings just before the trigger, oldest first. */
    before: DenseSample[];
    /** The dense readings that followed it. */
    after: DenseSample[];
};
/**
 * Frozen windows around notable moments (F-019). The dense sample list is rolling (some
 * 15–25 s at phone sensor rates), so the readings around the start of a problem are usually
 * gone when the report is downloaded. A trigger copies the readings just before it and keeps
 * the ones that follow, in a bounded list: the first window (how the problem began) and the
 * newest ones. Triggers that come while the newest window is still collecting are noted in it
 * instead of opening another, so a burst of changes uses one window. Pure: time is passed in.
 */
export declare class FrozenWindows {
    private readonly maxWindows;
    private readonly beforeCount;
    private readonly afterCount;
    /** A window stops collecting after this long even if readings stopped coming (e.g. a silent compass). */
    private readonly afterMs;
    private readonly maxAlso;
    private windows;
    private triggers;
    constructor(maxWindows?: number, beforeCount?: number, afterCount?: number, 
    /** A window stops collecting after this long even if readings stopped coming (e.g. a silent compass). */
    afterMs?: number, maxAlso?: number);
    /** Call with every dense sample, after it was added to the rolling list. */
    noteSample(sample: DenseSample, now: number): void;
    /**
     * Freeze the readings before `now`. Returns true when a new window was opened. `own` opens a
     * window even while the newest one is collecting (a moment the player marked on purpose).
     */
    freeze(now: number, reason: string, recent: readonly DenseSample[], own?: boolean): boolean;
    export(): {
        windows: FrozenWindow[];
        windowTriggers: number;
    };
    private collecting;
}
