/**
 * GeoKit: one object a game creates to get location and phone direction.
 * Framework-free. React projects can use `useSyncExternalStore(kit.subscribe, kit.getState)`.
 */
import { HeadingController, type HeadingDiagnostics, type HeadingState, type HeadingTiming, needsMotionPermission } from './heading.js';
import { FrozenWindows, SessionTrace, type TraceValue } from './diagnostics.js';
import { LocationController, type LocationOptions, type LocationState } from './location.js';
import type { PointingMode, SmoothingMode } from './orientation.js';
import type { CalibrationSuspect } from './calibration.js';
import { magneticDeclination } from './wmm.js';
import { angleDelta, distanceMeters, normalizeDegrees } from './math.js';
import { ACCURACY_MAX_DEGREES } from './accuracy.js';

/** A calibration suspicion (F-023) freezes a window at most this often. */
const SUSPECT_FREEZE_EVERY_MS = 120_000;
/** A single heading change at least this large freezes the dense readings around it (F-019). */
const LARGE_STEP_DEGREES = 15;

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

function detectDevice(): DeviceInfo {
  if (typeof navigator === 'undefined') return { ios: false, android: false, mobile: false, secure: false, motionNeedsTap: false };
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const uaMobile = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return { ios, android, mobile: uaMobile ?? (ios || android || coarse), secure: window.isSecureContext, motionNeedsTap: needsMotionPermission() };
}

/**
 * F-022: the phone's own figure when it gives one (iPhone), otherwise geo-kit's estimate.
 * An uncalibrated compass is at least 45°; a stale one gets the widest value.
 */
function compassAccuracy(compass: HeadingState): Pick<DirectionState, 'accuracy' | 'accuracySource'> {
  const reported = compass.accuracy !== null && compass.accuracy >= 0;
  const source = reported ? 'reported' : compass.accuracyEstimate !== null ? 'estimated' : null;
  if (compass.status === 'stale') return { accuracy: ACCURACY_MAX_DEGREES, accuracySource: source ?? 'estimated' };
  if (reported) return { accuracy: Math.min(ACCURACY_MAX_DEGREES, Math.round(compass.accuracy!)), accuracySource: 'reported' };
  if (compass.accuracyEstimate === null) return { accuracy: null, accuracySource: null };
  const floor = compass.needsCalibration ? 45 : 0;
  return { accuracy: Math.max(floor, compass.accuracyEstimate), accuracySource: 'estimated' };
}

export class GeoKit {
  private readonly loc: LocationController | null;
  private readonly head: HeadingController | null;
  private readonly listeners = new Set<() => void>();
  private readonly courseFallback: boolean;
  private readonly log: Record<string, unknown>[] = [];
  private readonly logEnabled: boolean;
  private readonly createdAt = Date.now();
  private state: GeoKitState;
  private readonly device: DeviceInfo = detectDevice();
  private started = false;
  private notifyQueued = false;
  private declination: number | null = null;
  private declinationAt: { lat: number; lon: number } | null = null;
  private readonly trace: SessionTrace | null;
  private readonly windows: FrozenWindows | null;
  private lastSuspectFreeze = -Infinity;
  private traceTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly options: GeoKitOptions = {}) {
    this.logEnabled = options.diagnostics !== false;
    // The timer fires once a second; the lower limit leaves room for timer jitter.
    this.trace = this.logEnabled ? new SessionTrace(900) : null;
    this.windows = this.logEnabled ? new FrozenWindows() : null;
    const record = this.logEnabled ? (entry: Record<string, unknown>) => this.record(entry) : undefined;
    const onChange = () => this.changed();
    const locOptions = typeof options.location === 'object' ? options.location : {};
    this.loc = options.location === false ? null : new LocationController(locOptions, onChange, record);
    const mode = options.heading || null;
    this.head = mode ? new HeadingController(
      { mode, pitch: options.pitch, smoothingMs: options.smoothingMs, smoothing: options.smoothing }, options.headingTiming ?? {}, onChange, record,
      this.logEnabled ? (now, before) => this.noteSuspect(now, before) : undefined,
    ) : null;
    this.courseFallback = options.courseFallback ?? mode === 'map';
    this.state = this.compute();
    if (options.autoStart !== false && this.loc) void this.tryAutoStart();
  }

  /** Current state. Same object until something changes (safe for useSyncExternalStore). */
  getState = (): GeoKitState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  /**
   * Ask for everything the game needs and start. MUST be called directly in a tap/click
   * handler: iOS only shows its questions in response to a tap.
   */
  start(): void {
    this.started = true;
    this.head?.start();   // iOS motion question first, synchronously in the tap.
    this.loc?.start();
    this.startTrace();
    this.changed();
  }

  /** Retry only the compass (call from a tap). */
  retryCompass(): void { this.started = true; this.head?.start(); this.startTrace(); this.changed(); }
  /**
   * Start (or restart) only the compass, from the project's own tap and without any screen,
   * e.g. with the UI option `compassUi: false` (F-033). Must be called inside the tap handler:
   * iPhone asks for motion access only then. The same as `retryCompass()`.
   */
  startCompass(): void { this.retryCompass(); }

  /**
   * Rest the GPS to save battery (F-034): the watch stops, the last fix stays in
   * `getState().location.fix` with its age, and the status is "standby" (no lost-GPS message).
   * `wake()` starts it again. See also the location options `standbyWhenHidden` and `idleStandbyMs`.
   */
  standby(): void { this.loc?.standby(); }
  /** Wake the GPS after `standby()` (searching until a fresh fix), and restart the idle time. */
  wake(): void { this.loc?.wake(); }
  /** Retry only GPS (call from a tap). */
  retryLocation(): void { this.started = true; this.loc?.start(); this.startTrace(); this.changed(); }
  /**
   * Start the compass where no question is needed (Android); on iPhone it only notes that a
   * tap is needed (`compass.needsGesture`), and `startCompass()` must then run inside a tap.
   */
  startCompassSilently(): void { if (this.head?.startSilently()) this.startTrace(); this.changed(); }

  stop(): void { this.started = false; this.head?.stop(); this.loc?.stop(); this.stopTrace(); this.changed(); }

  destroy(): void { this.stopTrace(); this.head?.destroy(); this.loc?.destroy(); this.listeners.clear(); }

  /**
   * Live diagnostic values (difference between the browser's two orientation streams, iOS
   * offset, suspected uncalibrated compass). For test pages and bug hunting; never needed
   * for game logic.
   */
  getDiagnostics(): HeadingDiagnostics | null { return this.head ? this.head.diagnostics() : null; }

  /** Treat the direction the phone points now as north. Returns false if no heading yet. */
  alignNorth(): boolean {
    if (!this.head?.alignNorth()) return false;
    // The player points at true north: compensate for the declination added later.
    if (this.useTrueNorth() && this.declination !== null) this.head.setOffset(this.head.getOffset() - this.declination);
    return true;
  }
  /** Fixed correction in degrees on top of the automatic true-north correction (e.g. a known device offset). */
  setHeadingOffset(degrees: number): void { this.head?.setOffset(degrees); }
  /** The manual heading correction now applied, in degrees (from `setHeadingOffset()` or `alignNorth()`). */
  getHeadingOffset(): number { return this.head?.getOffset() ?? 0; }
  resetAlignment(): void { this.head?.resetAlignment(); }

  /**
   * Keep the detailed readings around this moment in the report (F-019), e.g. from a
   * "something looks wrong" button. Notable moments (the compass going stale or missing, a
   * bad pose, a sudden large heading change) are kept automatically.
   */
  markProblem(note?: string): void {
    this.freeze(note ? `marked: ${String(note).slice(0, 80)}` : 'marked', true);
  }

  /** Diagnostic report for bug hunting. Contains sensor values and GPS accuracy, never coordinates. */
  exportReport(): Record<string, unknown> {
    const s = this.state;
    return {
      library: 'geo-kit', reportVersion: 3, createdAt: new Date().toISOString(),
      sessionSeconds: Math.round((Date.now() - this.createdAt) / 1000),
      // The same clock as `t` in trace, transitions and samples (ms since the page loaded).
      now: typeof performance === 'undefined' ? null : Math.round(performance.now()),
      userAgent: typeof navigator === 'undefined' ? null : navigator.userAgent,
      options: { ...this.options, location: this.options.location === false ? false : true },
      device: s.device, mode: s.mode, pitchEnabled: s.pitchEnabled,
      location: s.location && { status: s.location.status, permission: s.location.permission, accuracy: s.location.fix?.accuracy ?? null },
      compass: s.compass, direction: s.direction,
      diagnostics: this.getDiagnostics(),
      // About one row per second for the last ten minutes, and every state change.
      ...(this.trace ? this.trace.export() : {}),
      // Dense readings frozen around notable moments: the first one and the newest ones.
      ...(this.windows ? this.windows.export() : {}),
      // Every sensor reading for the last seconds.
      samples: [...this.log],
    };
  }

  /** Report as a downloadable JSON file (call from a tap). */
  downloadReport(fileName = 'geo-kit-report.json'): void {
    const url = URL.createObjectURL(new Blob([JSON.stringify(this.exportReport(), null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private async tryAutoStart(): Promise<void> {
    const permission = await this.loc!.checkPermission();
    if (permission !== 'granted' || this.started) return;
    this.started = true;
    this.loc!.start();
    // Android needs no motion prompt, so the compass can start too. iOS waits for a tap.
    this.head?.startSilently();
    this.startTrace();
    this.changed();
  }

  private startTrace(): void {
    if (!this.trace || this.traceTimer !== null) return;
    this.sampleTrace();
    this.traceTimer = setInterval(() => this.sampleTrace(), 1000);
  }

  private stopTrace(): void {
    if (this.traceTimer !== null) clearInterval(this.traceTimer);
    this.traceTimer = null;
  }

  /** One row of the sparse session trace. No coordinates. */
  private sampleTrace(): void {
    this.trace?.sample(performance.now(), (): Record<string, TraceValue> => {
      const { location, compass, direction } = this.state;
      const diag = this.getDiagnostics();
      return {
        hidden: typeof document !== 'undefined' && document.hidden,
        location: location?.status ?? null,
        gpsAccuracy: location?.fix ? Math.round(location.fix.accuracy) : null,
        compass: compass?.status ?? null,
        hint: compass?.hint ?? null,
        source: direction.source,
        heading: direction.heading,
        magnetic: compass?.heading ?? null,
        pitch: direction.pitch,
        compassAccuracy: compass?.accuracy ?? null,
        headingAccuracy: direction.accuracy,
        relOffset: diag?.offset ?? null,
        relPitch: diag?.pitchDifference ?? null,
        iosOffset: diag?.iosOffset ?? null,
        calSuspect: diag?.calibrationSuspect?.reason ?? null,
      };
    });
  }

  private record(entry: Record<string, unknown>): void {
    const now = performance.now();
    const sample = { t: Math.round(now), ...entry };
    this.log.push(sample);
    if (this.log.length > 800) this.log.splice(0, this.log.length - 800);
    this.windows?.noteSample(sample, now);
  }

  private freeze(reason: string, own = false): void {
    this.windows?.freeze(typeof performance === 'undefined' ? 0 : performance.now(), reason, this.log, own);
  }

  private compute(): GeoKitState {
    const location = this.loc ? this.loc.state : null;
    const compass = this.head ? this.head.state : null;
    this.updateDeclination(location?.fix ?? null);
    const decl = this.useTrueNorth() ? this.declination : null;
    const fromCompass = (heading: number, pitch: number | null): DirectionState => ({
      heading: decl === null ? heading : Math.round(normalizeDegrees(heading + decl) * 10) / 10 % 360,
      pitch, source: 'compass', north: decl === null ? 'magnetic' : 'true', declination: decl,
      ...compassAccuracy(compass!),
    });
    let direction: DirectionState = { heading: null, pitch: null, source: null, north: null, declination: null, accuracy: null, accuracySource: null };
    if (compass && compass.heading !== null && ['ok', 'pose'].includes(compass.status)) {
      direction = fromCompass(compass.heading, compass.pitch);
    } else if (this.courseFallback && location?.fix?.course != null && (location.status === 'ok' || location.status === 'weak')) {
      direction = { heading: location.fix.course, pitch: null, source: 'course', north: 'true', declination: null, accuracy: null, accuracySource: null };
    } else if (compass && compass.heading !== null && compass.status === 'stale') {
      direction = fromCompass(compass.heading, compass.pitch);
    }
    return {
      started: this.started, location, compass, direction, device: this.device,
      mode: this.options.heading || null, pitchEnabled: this.options.heading === 'aim' && this.options.pitch === true,
    };
  }

  /** Feed the session trace: heading changes and state transitions. */
  private noteChange(before: GeoKitState, after: GeoKitState): void {
    const trace = this.trace!;
    const now = typeof performance === 'undefined' ? 0 : performance.now();
    trace.noteHeading(after.compass && ['ok', 'pose'].includes(after.compass.status) ? after.compass.heading : null);
    trace.transition(now, 'started', before.started, after.started);
    trace.transition(now, 'location', before.location?.status ?? null, after.location?.status ?? null);
    trace.transition(now, 'compass', before.compass?.status ?? null, after.compass?.status ?? null);
    trace.transition(now, 'hint', before.compass?.hint ?? null, after.compass?.hint ?? null);
    trace.transition(now, 'sensor', before.compass?.source ?? null, after.compass?.source ?? null);
    trace.transition(now, 'calibration', before.compass?.needsCalibration ?? null, after.compass?.needsCalibration ?? null);
    trace.transition(now, 'aligned', before.compass?.aligned ?? null, after.compass?.aligned ?? null);
    trace.transition(now, 'direction', before.direction.source, after.direction.source);
    trace.transition(now, 'north', before.direction.north, after.direction.north);
    // F-019: freeze the dense readings around notable moments.
    const was = before.compass, is = after.compass;
    if (is && was?.status !== is.status && ['pose', 'stale', 'missing', 'no-north'].includes(is.status)) this.freeze(`compass:${is.status}`);
    if (is?.source && was?.source && was.source !== is.source) this.freeze(`sensor:${is.source}`);
    if (was && is && was.heading !== null && is.heading !== null && ['ok', 'pose'].includes(was.status) && ['ok', 'pose'].includes(is.status)) {
      const step = Math.abs(angleDelta(was.heading, is.heading));
      if (step >= LARGE_STEP_DEGREES) this.freeze(`heading-step ${Math.round(step)}°`);
    }
  }

  /** F-023: the suspicion starting or ending goes into the report. Nothing is shown to players. */
  private noteSuspect(now: CalibrationSuspect | null, before: CalibrationSuspect | null): void {
    const t = typeof performance === 'undefined' ? 0 : performance.now();
    this.trace?.transition(t, 'calibrationSuspect', before?.reason ?? null, now?.reason ?? null);
    // At most one frozen window per SUSPECT_FREEZE_EVERY_MS, so a flapping suspicion cannot
    // push out the windows of other moments.
    if (now && !before && t - this.lastSuspectFreeze >= SUSPECT_FREEZE_EVERY_MS) {
      this.lastSuspectFreeze = t;
      this.freeze(`calibration-suspect:${now.reason}`);
    }
  }

  private useTrueNorth(): boolean { return this.options.trueNorth !== false; }

  /** Recompute the declination for the first fix and after moving more than 5 km. */
  private updateDeclination(fix: { lat: number; lon: number } | null): void {
    if (!this.useTrueNorth() || !fix) return;
    if (this.declinationAt && distanceMeters(this.declinationAt, fix) < 5000) return;
    try {
      const value = magneticDeclination(fix.lat, fix.lon);
      if (Number.isFinite(value)) { this.declination = Math.round(value * 10) / 10; this.declinationAt = { lat: fix.lat, lon: fix.lon }; }
    } catch { /* keep magnetic headings */ }
  }

  private changed(): void {
    const before = this.state;
    this.state = this.compute();
    if (this.trace) this.noteChange(before, this.state);
    // Batch bursts of sensor events into one notification per microtask.
    if (this.notifyQueued) return;
    this.notifyQueued = true;
    queueMicrotask(() => {
      this.notifyQueued = false;
      for (const listener of [...this.listeners]) listener();
    });
  }
}
