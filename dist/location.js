/**
 * Browser wiring for GPS: permission check, first fix, continuous watch, staleness.
 * Based on the flows proven in the wacka and blaster projects.
 */
import { normalizeDegrees } from './math.js';
export const isFresh = (fix, maxAgeMs = 5000, now = Date.now()) => !!fix && now - fix.timestamp <= maxAgeMs;
function pageMayAskForLocation() {
    const doc = document;
    try {
        return (doc.permissionsPolicy ?? doc.featurePolicy)?.allowsFeature('geolocation') !== false;
    }
    catch {
        return true;
    }
}
export class LocationController {
    constructor(options, onChange, log) {
        this.onChange = onChange;
        this.log = log;
        this.state = { status: 'off', fix: null, permission: null, coarseSince: null };
        this.watchId = null;
        this.session = 0;
        this.attempted = false;
        this.timer = null;
        this.permissionStatus = null;
        /** When the project last started or woke the GPS (epoch ms), for `idleStandbyMs`. */
        this.awakeSince = 0;
        /** The page was hidden while the GPS was awake, so it wakes again when the page shows. */
        this.wakeWhenShown = false;
        /** When the current start() ran (epoch ms): an old fix kept through standby is not "stale" before a new one could come. */
        this.startedAt = 0;
        /** standby() was called before the GPS ever started: start() then begins resting. */
        this.standbyRequested = false;
        this.onVisibility = () => {
            if (document.hidden) {
                const awake = this.attempted && !['standby', 'off', 'denied', 'blocked', 'unsupported', 'insecure'].includes(this.state.status);
                if (awake) {
                    this.rest();
                    this.wakeWhenShown = true;
                }
            }
            else if (this.wakeWhenShown) {
                this.wakeWhenShown = false;
                this.wake();
            }
        };
        this.onPermissionChange = () => {
            const state = this.permissionStatus?.state ?? null;
            this.set({ permission: state });
            if (state === 'denied' && this.attempted) {
                this.teardown();
                this.set({ status: 'denied' });
            }
            if (state === 'granted' && this.state.status === 'denied')
                this.start();
            if (state === 'granted' && this.state.status === 'requesting')
                this.set({ status: 'searching' });
        };
        this.weakAccuracy = options.weakAccuracy ?? 25;
        this.staleMs = options.staleMs ?? 20000;
        this.courseMinSpeed = options.courseMinSpeed ?? 0.7;
        this.coarseAccuracy = options.coarseAccuracy ?? 200;
        this.standbyWhenHidden = options.standbyWhenHidden === true;
        this.idleStandbyMs = typeof options.idleStandbyMs === 'number' && options.idleStandbyMs > 0 ? options.idleStandbyMs : null;
        if (this.standbyWhenHidden && typeof document !== 'undefined')
            document.addEventListener('visibilitychange', this.onVisibility);
    }
    /**
     * Ask the Permissions API whether location is already allowed. Resolves "granted",
     * "denied", "prompt" or null (unknown). Never blocks longer than 1.2 s, because some
     * browsers leave the query pending forever.
     */
    async checkPermission() {
        if (typeof navigator === 'undefined' || !navigator.permissions?.query)
            return null;
        const timeout = new Promise(resolve => setTimeout(() => resolve(null), 1200));
        try {
            const result = await Promise.race([navigator.permissions.query({ name: 'geolocation' }), timeout]);
            if (!result)
                return null;
            if (!this.permissionStatus) {
                this.permissionStatus = result;
                result.addEventListener('change', this.onPermissionChange);
            }
            this.set({ permission: result.state });
            // B-010: an answer that arrives after start() ends the "requesting" state.
            if (result.state === 'granted' && this.state.status === 'requesting' && !this.state.fix)
                this.set({ status: 'searching' });
            return result.state;
        }
        catch {
            return null;
        }
    }
    /** Start. Call it inside a tap handler the first time, so the browser shows its question. */
    start() {
        if (typeof window === 'undefined')
            return;
        if (!window.isSecureContext)
            return this.set({ status: 'insecure' });
        if (!navigator.geolocation)
            return this.set({ status: 'unsupported' });
        if (!pageMayAskForLocation())
            return this.set({ status: 'blocked' });
        this.teardown();
        const session = ++this.session;
        this.attempted = true;
        this.awakeSince = Date.now();
        this.startedAt = Date.now();
        this.wakeWhenShown = false;
        if (this.standbyRequested) {
            // The project asked to rest before the GPS started: begin resting, ask nothing yet.
            this.standbyRequested = false;
            this.set({ status: 'standby' });
            return;
        }
        // B-010: "requesting" only when the browser may still ask; when location is already
        // allowed, go straight to searching, so no "answer the question" card flashes.
        const searching = this.state.permission === 'granted' ? 'searching' : 'requesting';
        const kept = ['ok', 'weak', 'stale'].includes(this.state.status) ? this.state.status : 'searching';
        this.set({ status: this.state.fix ? kept : searching });
        if (!this.permissionStatus)
            void this.checkPermission();
        const startWatch = () => {
            if (session !== this.session || this.watchId !== null)
                return;
            try {
                this.watchId = navigator.geolocation.watchPosition(p => this.received(p, session), e => this.failed(e, session), { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 });
            }
            catch {
                this.set({ status: 'unsupported' });
            }
        };
        try {
            // Ask for one fix directly in the tap handler, then keep watching.
            navigator.geolocation.getCurrentPosition(p => { this.received(p, session); startWatch(); }, e => {
                this.failed(e, session);
                if (e.code !== 1)
                    startWatch(); // A slow first fix can still arrive through the watch.
            }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
        }
        catch {
            this.set({ status: 'unsupported' });
            return;
        }
        this.timer = setInterval(() => this.tick(session), 1000);
        // Started while the page is already hidden (a background tab): rest until it shows.
        if (this.standbyWhenHidden && typeof document !== 'undefined' && document.hidden) {
            this.rest();
            this.wakeWhenShown = true;
        }
    }
    /**
     * F-034: rest the GPS to save battery. The watch stops; the last fix stays in the state with
     * its age (`fix.timestamp`), and the status is "standby" (no lost-GPS message). Does nothing
     * unless the GPS is running.
     */
    standby() {
        // A rest the project asks for is not undone when the page shows again.
        this.wakeWhenShown = false;
        if (!this.attempted) {
            this.standbyRequested = true;
            return;
        }
        this.rest();
    }
    rest() {
        if (!this.attempted || ['standby', 'off', 'denied', 'blocked', 'unsupported', 'insecure'].includes(this.state.status))
            return;
        this.session++;
        this.teardown();
        this.set({ status: 'standby' });
    }
    /** F-034: wake the GPS after `standby()`: searching until a fresh fix; the last fix stays meanwhile. */
    wake() {
        this.awakeSince = Date.now();
        this.standbyRequested = false;
        if (this.state.status === 'standby')
            this.start();
    }
    /** True while the GPS rests (F-034). */
    get resting() { return this.state.status === 'standby'; }
    stop() {
        this.session++;
        this.attempted = false;
        this.wakeWhenShown = false;
        this.standbyRequested = false;
        this.teardown();
        this.state = { status: 'off', fix: null, permission: this.state.permission, coarseSince: null };
        this.onChange();
    }
    destroy() {
        this.stop();
        if (typeof document !== 'undefined')
            document.removeEventListener('visibilitychange', this.onVisibility);
        this.permissionStatus?.removeEventListener('change', this.onPermissionChange);
        this.permissionStatus = null;
    }
    set(patch) {
        this.state = { ...this.state, ...patch };
        this.onChange();
    }
    received(position, session) {
        if (session !== this.session)
            return;
        const c = position.coords;
        const speed = typeof c.speed === 'number' && Number.isFinite(c.speed) ? c.speed : null;
        const course = speed !== null && speed >= this.courseMinSpeed && typeof c.heading === 'number' && Number.isFinite(c.heading)
            ? normalizeDegrees(c.heading) : null;
        const fix = {
            lat: c.latitude, lon: c.longitude, accuracy: c.accuracy, timestamp: position.timestamp || Date.now(),
            speed, course, altitude: typeof c.altitude === 'number' && Number.isFinite(c.altitude) ? c.altitude : null,
        };
        // Coordinates are deliberately not logged (privacy of diagnostic reports).
        this.log?.({ kind: 'gps', accuracy: fix.accuracy, speed, course });
        const coarseSince = fix.accuracy > this.coarseAccuracy ? (this.state.coarseSince ?? Date.now()) : null;
        this.set({ fix, coarseSince, status: fix.accuracy > this.weakAccuracy ? 'weak' : 'ok' });
    }
    failed(error, session) {
        if (session !== this.session)
            return;
        this.log?.({ kind: 'gps-error', code: error.code });
        if (error.code === 1) {
            this.teardown();
            this.set({ status: 'denied' });
            return;
        }
        // Keep the last fix through a short gap; its age makes it unusable later.
        if (!this.state.fix || this.age(this.state.fix) > this.staleMs)
            this.set({ status: this.state.fix ? 'stale' : 'searching' });
    }
    tick(session) {
        if (session !== this.session)
            return;
        const fix = this.state.fix;
        if (fix && this.age(fix) > this.staleMs && this.state.status !== 'stale')
            this.set({ status: 'stale' });
        if (!fix && this.state.status === 'requesting' && this.state.permission === 'granted')
            this.set({ status: 'searching' });
        // Never rest while the browser may be asking, or before the first position.
        if (this.idleStandbyMs !== null && fix && this.state.status !== 'requesting' && Date.now() - this.awakeSince >= this.idleStandbyMs)
            this.rest();
    }
    /** How long ago the fix was taken, but never counted from before this start (a fix kept through standby). */
    age(fix) { return Date.now() - Math.max(fix.timestamp, this.startedAt); }
    teardown() {
        if (this.watchId !== null)
            navigator.geolocation?.clearWatch(this.watchId);
        this.watchId = null;
        if (this.timer)
            clearInterval(this.timer);
        this.timer = null;
    }
}
