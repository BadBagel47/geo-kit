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
export declare const DOUBLE_TAP_MS = 250;
/** ... and in space make a double tap. */
export declare const DOUBLE_TAP_PX = 40;
/** A finger that moves more than this is dragging, not tapping. */
export declare const TAP_SLOP_PX = 10;
/** A tap held longer than this is a press, not a tap. */
export declare const TAP_MAX_MS = 350;
/** The one-handed zoom changes one zoom level per this many pixels of swipe. */
export declare const PX_PER_ZOOM_LEVEL = 120;
/** After a gesture, a single tap is ignored for this long (the finger lifting is no tap). */
export declare const AFTER_GESTURE_MS = 400;
export type Point = {
    x: number;
    y: number;
};
export type GestureAction = 
/** Disable the map's own panning: the second tap of a double tap has begun. */
{
    type: 'hold';
}
/** Give panning back. */
 | {
    type: 'release';
}
/** One-handed zoom: set this (fractional) zoom around the point, without animation. */
 | {
    type: 'zoomTo';
    zoom: number;
    around: Point;
}
/** Zoom by this many whole steps around the point, animated (+1 = in, -1 = out). */
 | {
    type: 'zoomBy';
    delta: number;
    around: Point;
}
/** End of a one-handed zoom: snap to the nearest whole zoom around the point. */
 | {
    type: 'snap';
    around: Point;
}
/** A single tap, once a double tap is ruled out. */
 | {
    type: 'tap';
    at: Point;
};
export declare class MapGestureRecognizer {
    private readonly options;
    private lastTap;
    private current;
    private second;
    private zooming;
    private startZoom;
    private moved;
    private pendingTap;
    private quietUntil;
    private twoFinger;
    constructor(options?: {
        tapWaitMs?: number;
        pxPerZoomLevel?: number;
    });
    /** Never shorter than the double-tap window, or a double tap would also report a tap. */
    private get tapWaitMs();
    /**
     * One finger down. `zoom` is the map's zoom now (needed if a one-handed zoom begins).
     * `tapAllowed` false: a single tap here is not reported (e.g. on a marker), gestures still work.
     */
    down(at: Point, time: number, zoom: number, tapAllowed?: boolean): GestureAction[];
    /** The finger moved. Returns a zoom while a one-handed zoom runs. */
    move(at: Point): GestureAction[];
    /** The finger lifted. */
    up(at: Point, time: number): GestureAction[];
    /**
     * Two or more fingers are down: a pinch or a two-finger tap, never a one-finger gesture. A
     * one-handed zoom that was running is snapped and panning given back first.
     */
    twoFingersDown(time: number, points?: Point[]): GestureAction[];
    /** Fingers moved while two were down: beyond the slop it is a pinch, which the map handles. */
    twoFingersMoved(points?: Point[]): void;
    /** The touch was cancelled (a call, the app switched): end any gesture cleanly. */
    cancel(): GestureAction[];
    private endOneFinger;
    /** The last finger lifted after a two-finger touch: a quick one without movement zooms out. */
    twoFingersUp(time: number, around: Point): GestureAction[];
    /** Call on a timer (e.g. every 50 ms): reports a single tap once its wait has passed. */
    poll(time: number): GestureAction[];
    /** When the next single tap is due, if one is waiting (for scheduling a timer). */
    get tapDue(): number | null;
    reset(): void;
}
