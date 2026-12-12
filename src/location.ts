/**
 * Browser wiring for GPS: permission check, first fix, continuous watch, staleness.
 * Based on the flows proven in the wacka and blaster projects.
 */
import { normalizeDegrees } from './math.js';

export type LocationStatus =
  | 'off' | 'unsupported' | 'insecure' | 'blocked' | 'requesting'
  | 'searching' | 'ok' | 'weak' | 'stale' | 'denied'
  /** The project rested the GPS to save battery (F-034); the last fix is kept with its age. */
  | 'standby';

export type Fix = {
  lat: number; lon: number;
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

export const isFresh = (fix: Fix | null, maxAgeMs = 5000, now = Date.now()): fix is Fix =>
  !!fix && now - fix.timestamp <= maxAgeMs;

function pageMayAskForLocation(): boolean {
  const doc = document as Document & { permissionsPolicy?: { allowsFeature(f: string): boolean }; featurePolicy?: { allowsFeature(f: string): boolean } };
  try { return (doc.permissionsPolicy ?? doc.featurePolicy)?.allowsFeature('geolocation') !== false; } catch { return true; }
}

export class LocationController {
  state: LocationState = { status: 'off', fix: null, permission: null, coarseSince: null };
  private watchId: number | null = null;
  private session = 0;
  private attempted = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private permissionStatus: PermissionStatus | null = null;
  private readonly weakAccuracy: number;
  private readonly staleMs: number;
  private readonly courseMinSpeed: number;
  private readonly coarseAccuracy: number;
  private readonly standbyWhenHidden: boolean;
  private readonly idleStandbyMs: number | null;
  /** When the project last started or woke the GPS (epoch ms), for `idleStandbyMs`. */
  private awakeSince = 0;
  /** The page was hidden while the GPS was awake, so it wakes again when the page shows. */
  private wakeWhenShown = false;

  constructor(options: LocationOptions, private readonly onChange: () => void, private readonly log?: (e: Record<string, unknown>) => void) {
    this.weakAccuracy = options.weakAccuracy ?? 25;
    this.staleMs = options.staleMs ?? 20000;
    this.courseMinSpeed = options.courseMinSpeed ?? 0.7;
    this.coarseAccuracy = options.coarseAccuracy ?? 200;
    this.standbyWhenHidden = options.standbyWhenHidden === true;
    this.idleStandbyMs = typeof options.idleStandbyMs === 'number' && options.idleStandbyMs > 0 ? options.idleStandbyMs : null;
    if (this.standbyWhenHidden && typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility);
  }

  /**
   * Ask the Permissions API whether location is already allowed. Resolves "granted",
   * "denied", "prompt" or null (unknown). Never blocks longer than 1.2 s, because some
   * browsers leave the query pending forever.
   */
  async checkPermission(): Promise<PermissionState | null> {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return null;
    const timeout = new Promise<null>(resolve => setTimeout(() => resolve(null), 1200));
    try {
      const result = await Promise.race([navigator.permissions.query({ name: 'geolocation' }), timeout]);
      if (!result) return null;
      if (!this.permissionStatus) {
        this.permissionStatus = result;
        result.addEventListener('change', this.onPermissionChange);
      }
      this.set({ permission: result.state });
      // B-010: an answer that arrives after start() ends the "requesting" state.
      if (result.state === 'granted' && this.state.status === 'requesting' && !this.state.fix) this.set({ status: 'searching' });
      return result.state;
    } catch { return null; }
  }

  /** Start. Call it inside a tap handler the first time, so the browser shows its question. */
  start(): void {
    if (typeof window === 'undefined') return;
    if (!window.isSecureContext) return this.set({ status: 'insecure' });
    if (!navigator.geolocation) return this.set({ status: 'unsupported' });
    if (!pageMayAskForLocation()) return this.set({ status: 'blocked' });
    this.teardown();
    const session = ++this.session;
    this.attempted = true;
    this.awakeSince = Date.now();
    this.wakeWhenShown = false;
    // B-010: "requesting" only when the browser may still ask; when location is already
    // allowed, go straight to searching, so no "answer the question" card flashes.
    const searching = this.state.permission === 'granted' ? 'searching' : 'requesting';
    this.set({ status: this.state.fix ? (this.state.status === 'standby' ? 'searching' : this.state.status) : searching });
    if (!this.permissionStatus) void this.checkPermission();
    const startWatch = () => {
      if (session !== this.session || this.watchId !== null) return;
      try {
        this.watchId = navigator.geolocation.watchPosition(p => this.received(p, session), e => this.failed(e, session),
          { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
      } catch { this.set({ status: 'unsupported' }); }
    };
    try {
      // Ask for one fix directly in the tap handler, then keep watching.
      navigator.geolocation.getCurrentPosition(p => { this.received(p, session); startWatch(); }, e => {
        this.failed(e, session);
        if (e.code !== 1) startWatch(); // A slow first fix can still arrive through the watch.
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    } catch { this.set({ status: 'unsupported' }); return; }
    this.timer = setInterval(() => this.tick(session), 1000);
  }

  /**
   * F-034: rest the GPS to save battery. The watch stops; the last fix stays in the state with
   * its age (`fix.timestamp`), and the status is "standby" (no lost-GPS message). Does nothing
   * unless the GPS is running.
   */
  standby(): void {
    if (!this.attempted || ['standby', 'off', 'denied', 'blocked', 'unsupported', 'insecure'].includes(this.state.status)) return;
    this.session++;
    this.teardown();
    this.set({ status: 'standby' });
  }

  /** F-034: wake the GPS after `standby()`: searching until a fresh fix; the last fix stays meanwhile. */
  wake(): void {
    this.awakeSince = Date.now();
    if (this.state.status === 'standby') this.start();
  }

  /** True while the GPS rests (F-034). */
  get resting(): boolean { return this.state.status === 'standby'; }

  stop(): void {
    this.session++;
    this.attempted = false;
    this.wakeWhenShown = false;
    this.teardown();
    this.state = { status: 'off', fix: null, permission: this.state.permission, coarseSince: null };
    this.onChange();
  }

  destroy(): void {
    this.stop();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    this.permissionStatus?.removeEventListener('change', this.onPermissionChange);
    this.permissionStatus = null;
  }

  private set(patch: Partial<LocationState>): void {
    this.state = { ...this.state, ...patch };
    this.onChange();
  }

  private received(position: GeolocationPosition, session: number): void {
    if (session !== this.session) return;
    const c = position.coords;
    const speed = typeof c.speed === 'number' && Number.isFinite(c.speed) ? c.speed : null;
    const course = speed !== null && speed >= this.courseMinSpeed && typeof c.heading === 'number' && Number.isFinite(c.heading)
      ? normalizeDegrees(c.heading) : null;
    const fix: Fix = {
      lat: c.latitude, lon: c.longitude, accuracy: c.accuracy, timestamp: position.timestamp || Date.now(),
      speed, course, altitude: typeof c.altitude === 'number' && Number.isFinite(c.altitude) ? c.altitude : null,
    };
    // Coordinates are deliberately not logged (privacy of diagnostic reports).
    this.log?.({ kind: 'gps', accuracy: fix.accuracy, speed, course });
    const coarseSince = fix.accuracy > this.coarseAccuracy ? (this.state.coarseSince ?? Date.now()) : null;
    this.set({ fix, coarseSince, status: fix.accuracy > this.weakAccuracy ? 'weak' : 'ok' });
  }

  private failed(error: GeolocationPositionError, session: number): void {
    if (session !== this.session) return;
    this.log?.({ kind: 'gps-error', code: error.code });
    if (error.code === 1) { this.teardown(); this.set({ status: 'denied' }); return; }
    // Keep the last fix through a short gap; its age makes it unusable later.
    if (!this.state.fix || Date.now() - this.state.fix.timestamp > this.staleMs) this.set({ status: this.state.fix ? 'stale' : 'searching' });
  }

  private tick(session: number): void {
    if (session !== this.session) return;
    const fix = this.state.fix;
    if (fix && Date.now() - fix.timestamp > this.staleMs && this.state.status !== 'stale') this.set({ status: 'stale' });
    if (!fix && this.state.status === 'requesting' && this.state.permission === 'granted') this.set({ status: 'searching' });
    if (this.idleStandbyMs !== null && Date.now() - this.awakeSince >= this.idleStandbyMs) this.standby();
  }

  private teardown(): void {
    if (this.watchId !== null) navigator.geolocation?.clearWatch(this.watchId);
    this.watchId = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private onVisibility = (): void => {
    if (document.hidden) {
      const awake = this.attempted && !['standby', 'off', 'denied', 'blocked', 'unsupported', 'insecure'].includes(this.state.status);
      if (awake) { this.standby(); this.wakeWhenShown = true; }
    } else if (this.wakeWhenShown) {
      this.wakeWhenShown = false;
      this.wake();
    }
  };

  private onPermissionChange = (): void => {
    const state = this.permissionStatus?.state ?? null;
    this.set({ permission: state });
    if (state === 'denied' && this.attempted) { this.teardown(); this.set({ status: 'denied' }); }
    if (state === 'granted' && this.state.status === 'denied') this.start();
    if (state === 'granted' && this.state.status === 'requesting') this.set({ status: 'searching' });
  };
}
