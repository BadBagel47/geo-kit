/**
 * GeoKit: one object a game creates to get location and phone direction.
 * Framework-free. React projects can use `useSyncExternalStore(kit.subscribe, kit.getState)`.
 */
import { type HeadingDiagnostics, type HeadingState, type HeadingTiming } from './heading.js';
import { type LocationOptions, type LocationState } from './location.js';
import type { PointingMode, SmoothingMode } from './orientation.js';
export type GeoKitOptions = {
    /** Use GPS. Default true. */
    location?: boolean | LocationOptions;
    /** Use the phone's direction: "map" (flat, top edge) or "aim" (held up, back of phone). Default false. */
    heading?: false | PointingMode;
    /** Aim mode: also report up/down (pitch). Default false. */
    pitch?: boolean;
    /** Smoothing of the direction in ms. Default 150. Not used with `smoothing: 'adaptive'`. */
    smoothingMs?: number;
    /**
     * "fixed" (default) or "adaptive" (F-024): steadier while the phone is held still, quick
     * when it turns. Meant for games where the player aims at things.
     */
    smoothing?: SmoothingMode;
    /** Use the GPS direction of travel when the compass is not available (map mode default true, aim false). */
    courseFallback?: boolean;
    /**
     * Report compass headings relative to true north (like maps and bearingDegrees) instead of
     * magnetic north. Uses the World Magnetic Model at the player's GPS position. Default true.
     */
    trueNorth?: boolean;
    /** Start automatically on load when location is already allowed. Default true. */
    autoStart?: boolean;
    headingTiming?: HeadingTiming;
    /**
     * Keep a diagnostic log for exportReport(), compare the two orientation streams and measure
     * a suspected uncalibrated compass (F-023). Default true (no coordinates are logged).
     */
    diagnostics?: boolean;
};
export type DeviceInfo = {
    ios: boolean;
    android: boolean;
    mobile: boolean;
    secure: boolean;
    /** iOS: motion access needs a tap. */
    motionNeedsTap: boolean;
};
export type DirectionState = {
    /** Best available direction in degrees from north, or null. */
    heading: number | null;
    pitch: number | null;
    /** "compass" = phone direction, "course" = GPS direction of travel. */
    source: 'compass' | 'course' | null;
    /**
     * Which north `heading` refers to. GPS course is always true north. A compass heading is
     * "magnetic" until the first position is known (or when trueNorth is off).
     */
    north: 'true' | 'magnetic' | null;
    /** Magnetic declination applied to the compass heading, in degrees (east positive), or null. */
    declination: number | null;
    /**
     * How sure the compass heading is, in ± degrees (F-022), for an accuracy cone (see
     * `accuracyCone()`). Null for GPS course or before there is enough data. The widest value
     * (90) while the compass is stale.
     */
    accuracy: number | null;
    /** "reported" by the phone (iPhone) or "estimated" by geo-kit from how much the heading wavers (Android). */
    accuracySource: 'reported' | 'estimated' | null;
};
export type GeoKitState = {
    /** True once start() has been called (or auto start happened). */
    started: boolean;
    location: LocationState | null;
    compass: HeadingState | null;
    direction: DirectionState;
    device: DeviceInfo;
    mode: PointingMode | null;
    pitchEnabled: boolean;
};
export declare class GeoKit {
    private readonly options;
    private readonly loc;
    private readonly head;
    private readonly listeners;
    private readonly courseFallback;
    private readonly log;
    private readonly logEnabled;
    private readonly createdAt;
    private state;
    private readonly device;
    private started;
    private notifyQueued;
    private declination;
    private declinationAt;
    private readonly trace;
    private readonly windows;
    private lastSuspectFreeze;
    private traceTimer;
    constructor(options?: GeoKitOptions);
    /** Current state. Same object until something changes (safe for useSyncExternalStore). */
    getState: () => GeoKitState;
    subscribe: (listener: () => void) => (() => void);
    /**
     * Ask for everything the game needs and start. MUST be called directly in a tap/click
     * handler: iOS only shows its questions in response to a tap.
     */
    start(): void;
    /** Retry only the compass (call from a tap). */
    retryCompass(): void;
    /**
     * Start (or restart) only the compass, from the project's own tap and without any screen,
     * e.g. with the UI option `compassUi: false` (F-033). Must be called inside the tap handler:
     * iPhone asks for motion access only then. The same as `retryCompass()`.
     */
    startCompass(): void;
    /**
     * Rest the GPS to save battery (F-034): the watch stops, the last fix stays in
     * `getState().location.fix` with its age, and the status is "standby" (no lost-GPS message).
     * `wake()` starts it again. See also the location options `standbyWhenHidden` and `idleStandbyMs`.
     */
    standby(): void;
    /** Wake the GPS after `standby()` (searching until a fresh fix), and restart the idle time. */
    wake(): void;
    /** Retry only GPS (call from a tap). */
    retryLocation(): void;
    /**
     * Start the compass where no question is needed (Android); on iPhone it only notes that a
     * tap is needed (`compass.needsGesture`), and `startCompass()` must then run inside a tap.
     */
    startCompassSilently(): void;
    stop(): void;
    destroy(): void;
    /**
     * Live diagnostic values (difference between the browser's two orientation streams, iOS
     * offset, suspected uncalibrated compass). For test pages and bug hunting; never needed
     * for game logic.
     */
    getDiagnostics(): HeadingDiagnostics | null;
    /** Treat the direction the phone points now as north. Returns false if no heading yet. */
    alignNorth(): boolean;
    /** Fixed correction in degrees on top of the automatic true-north correction (e.g. a known device offset). */
    setHeadingOffset(degrees: number): void;
    /** The manual heading correction now applied, in degrees (from `setHeadingOffset()` or `alignNorth()`). */
    getHeadingOffset(): number;
    resetAlignment(): void;
    /**
     * Keep the detailed readings around this moment in the report (F-019), e.g. from a
     * "something looks wrong" button. Notable moments (the compass going stale or missing, a
     * bad pose, a sudden large heading change) are kept automatically.
     */
    markProblem(note?: string): void;
    /** Diagnostic report for bug hunting. Contains sensor values and GPS accuracy, never coordinates. */
    exportReport(): Record<string, unknown>;
    /** Report as a downloadable JSON file (call from a tap). */
    downloadReport(fileName?: string): void;
    private tryAutoStart;
    private startTrace;
    private stopTrace;
    /** One row of the sparse session trace. No coordinates. */
    private sampleTrace;
    private record;
    private freeze;
    private compute;
    /** Feed the session trace: heading changes and state transitions. */
    private noteChange;
    /** F-023: the suspicion starting or ending goes into the report. Nothing is shown to players. */
    private noteSuspect;
    private useTrueNorth;
    /** Recompute the declination for the first fix and after moving more than 5 km. */
    private updateDeclination;
    private changed;
}
