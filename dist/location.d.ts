export type LocationStatus = 'off' | 'unsupported' | 'insecure' | 'blocked' | 'requesting' | 'searching' | 'ok' | 'weak' | 'stale' | 'denied'
/** The project rested the GPS to save battery (F-034); the last fix is kept with its age. */
 | 'standby';
export type Fix = {
    lat: number;
    lon: number;
    /** 68% confidence radius in metres, as reported by the browser. */
    accuracy: number;
    /** Epoch ms of the reading. */
    timestamp: number;
    /** m/s, null when unknown. */
    speed: number | null;
    /** Direction of travel in degrees, only while moving; null otherwise. */
    course: number | null;
    altitude: number | null;
};
export type LocationState = {
    status: LocationStatus;
    /** Last fix. Kept through short signal gaps; check `status` or isFresh() before trusting it. */
    fix: Fix | null;
    /** Browser permission as last reported by the Permissions API, when available. */
    permission: PermissionState | null;
    /**
     * Epoch ms since when every fix has been coarser than `coarseAccuracy` (typical for
     * devices without GPS, which estimate the position from Wi-Fi or the network), or null.
     */
    coarseSince: number | null;
};
export type LocationOptions = {
    /** Accuracy (m) worse than this gives status "weak". Default 25. */
    weakAccuracy?: number;
    /** No new fix for this long gives status "stale". Default 20000 ms. */
    staleMs?: number;
    /** Minimum speed (m/s) before the travel direction is reported. Default 0.7. */
    courseMinSpeed?: number;
    /** Accuracy (m) worse than this suggests a device without GPS. Default 200. */
    coarseAccuracy?: number;
    /**
     * F-034: rest the GPS while the page is hidden and wake it again when the page shows, if it
     * was awake. Default false (games that need a running GPS are unchanged).
     */
    standbyWhenHidden?: boolean;
    /**
     * F-034: rest the GPS by itself when the project has not called `wake()` (or started) for
     * this long, in ms. Default off.
     */
    idleStandbyMs?: number;
};
export declare const isFresh: (fix: Fix | null, maxAgeMs?: number, now?: number) => fix is Fix;
export declare class LocationController {
    private readonly onChange;
    private readonly log?;
    state: LocationState;
    private watchId;
    private session;
    private attempted;
    private timer;
    private permissionStatus;
    private readonly weakAccuracy;
    private readonly staleMs;
    private readonly courseMinSpeed;
    private readonly coarseAccuracy;
    private readonly standbyWhenHidden;
    private readonly idleStandbyMs;
    /** When the project last started or woke the GPS (epoch ms), for `idleStandbyMs`. */
    private awakeSince;
    /** The page was hidden while the GPS was awake, so it wakes again when the page shows. */
    private wakeWhenShown;
    /** When the current start() ran (epoch ms): an old fix kept through standby is not "stale" before a new one could come. */
    private startedAt;
    /** standby() was called before the GPS ever started: start() then begins resting. */
    private standbyRequested;
    constructor(options: LocationOptions, onChange: () => void, log?: ((e: Record<string, unknown>) => void) | undefined);
    /**
     * Ask the Permissions API whether location is already allowed. Resolves "granted",
     * "denied", "prompt" or null (unknown). Never blocks longer than 1.2 s, because some
     * browsers leave the query pending forever.
     */
    checkPermission(): Promise<PermissionState | null>;
    /** Start. Call it inside a tap handler the first time, so the browser shows its question. */
    start(): void;
    /**
     * F-034: rest the GPS to save battery. The watch stops; the last fix stays in the state with
     * its age (`fix.timestamp`), and the status is "standby" (no lost-GPS message). Does nothing
     * unless the GPS is running.
     */
    standby(): void;
    private rest;
    /** F-034: wake the GPS after `standby()`: searching until a fresh fix; the last fix stays meanwhile. */
    wake(): void;
    /** True while the GPS rests (F-034). */
    get resting(): boolean;
    stop(): void;
    destroy(): void;
    private set;
    private received;
    private failed;
    private tick;
    /** How long ago the fix was taken, but never counted from before this start (a fix kept through standby). */
    private age;
    private teardown;
    private onVisibility;
    private onPermissionChange;
}
