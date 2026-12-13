/**
 * Map controls for a project's own map (F-035, F-036): Google Maps gestures and standard zoom
 * buttons, for Leaflet and MapLibre. A separate, optional part of geo-kit: import it from
 * `geo-kit/map` (or `dist/map.js`) only where it is used. geo-kit draws no map itself.
 *
 *   import { attachMapControls } from 'geo-kit/map';
 *   const controls = attachMapControls(map, { lang: 'sv', onTap: ({ latlng }) => pick(latlng) });
 *
 * The buttons' look comes from CSS variables (`--gk-map-*`) with defaults that match geo-kit's
 * screens; a project changes them with `theme`, its own CSS on the `gk-map-` classes, or turns
 * the buttons off and draws its own. When the shared base design (trythis-design) has map
 * buttons, they become the default here.
 */
import { MapGestureRecognizer, TAP_SLOP_PX, type GestureAction, type Point } from './map-gestures.js';

export type MapLibraryName = 'leaflet' | 'maplibre';

/** What map.ts needs from a map library. Write one for another library and pass it as `adapter`. */
export type MapAdapter = {
  library: MapLibraryName | string;
  container: HTMLElement;
  getZoom(): number;
  minZoom(): number;
  maxZoom(): number;
  /** Zoom by whole steps around a container point, animated; steps asked for during an animation add up. */
  zoomStep(delta: number, around: Point): void;
  /** One-handed zoom while the finger moves: this (fractional) zoom around the point, at once and without reloading tiles. */
  zoomLive(zoom: number, around: Point): void;
  /** The one-handed zoom ended: settle (a tile map snaps to a whole level, a vector map stays). */
  zoomLiveEnd(around: Point): void;
  /** The map's coordinate at a container point, as the library gives it. */
  pointToLatLng(point: Point): unknown;
  getPanning(): boolean;
  setPanning(enabled: boolean): void;
  /** Turn the library's own double-tap and tap-and-drag zoom off; returns a function that restores them. */
  takeOverDoubleTap(): () => void;
  /** Hide the library's own zoom buttons, if it shows any; returns a function that restores them. */
  hideOwnZoomButtons(): () => void;
  /** Call `listener` after every zoom change (and when the zoom limits change); returns a function that stops it. */
  onZoom(listener: () => void): () => void;
  // The members below came in 0.10.0 and are optional, so adapters written for 0.9.0 still work
  // (without them there is no remembered view or position button).
  /** The map's centre as { lat, lng }, or null before the map has a view. */
  getCenter?(): LatLng | null;
  /** Jump to this centre and/or zoom, without animation (restoring a remembered view). */
  setView?(view: { center?: LatLng; zoom?: number }): void;
  /** Move to this centre, animated, keeping the zoom. */
  panTo?(center: LatLng): void;
  /** Call `listener` after every move or zoom; returns a function that stops it. */
  onMoveEnd?(listener: () => void): () => void;
  /** Call `listener` once the map has its first view (at once if it has one). */
  whenReady?(listener: () => void): void;
};

export type LatLng = { lat: number; lng: number };

/**
 * Where the "my position" button gets the position: a GeoKit (its GPS is started or woken when
 * needed), or a function that returns the position now or null. Typed by shape, so importing
 * `geo-kit/map` does not load the rest of geo-kit.
 */
export type PositionSource =
  | {
    getState(): { location: { status: string; fix: { lat: number; lon: number; timestamp: number } | null } | null };
    subscribe(listener: () => void): () => void;
    wake?(): void;
    retryLocation?(): void;
    start?(): void;
  }
  | (() => LatLng | { lat: number; lon: number } | null);

export type MapTheme = {
  /** Button size (a CSS length). Default 48px: a comfortable target outdoors. */
  size: string;
  background: string; foreground: string; border: string; pressed: string;
  focus: string; radius: string; shadow: string; gap: string; inset: string;
  /** Distance from the bottom edge (room for the map's attribution line). Default 28px. */
  insetBottom: string; z: string;
};

export type MapControlsOptions = {
  /** Google Maps gestures. Default true. */
  gestures?: boolean;
  /** Zoom in and out buttons. Default true. */
  buttons?: boolean;
  /** Where the buttons sit. Default 'bottom-right', like map apps. */
  position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  /** Called for a single tap on the map, once a double tap is ruled out (about 250 ms later). */
  onTap?: (tap: { point: Point; latlng: unknown }) => void;
  /** Wait before a single tap is reported, in ms. Never shorter than the double-tap window (250). */
  tapWaitMs?: number;
  /** Hide the library's own zoom buttons while geo-kit's show. Default true. */
  hideLibraryZoomButtons?: boolean;
  /** "en" (default) or "sv", for the buttons' labels; or give `labels`. */
  lang?: string;
  labels?: Partial<Labels>;
  theme?: Partial<MapTheme>;
  /** Extra class on the buttons' container, for project CSS. */
  className?: string;
  /** For a library geo-kit does not know, or to change how one is driven. */
  adapter?: MapAdapter;
  /**
   * Remember the map between visits, in this browser (F-037). Default `{ zoom: true, center: false }`:
   * the zoom level is restored, the place only when `center` is true (it can show where someone
   * has been). `false` remembers nothing. Attach after setting the map's first view: what is
   * remembered wins.
   */
  remember?: false | { zoom?: boolean; center?: boolean };
  /** Storage key for what is remembered. Default: per page path and map element id. */
  storageKey?: string;
  /**
   * F-038: show a "my position" button that moves the map to the player's position without
   * changing the zoom. With no position yet, it starts or wakes the GPS (a GeoKit) and moves
   * when the first position comes. No button without a source.
   */
  myPosition?: PositionSource;
  /** How long the button waits for a first position before giving up, in ms. Default 30000. */
  positionTimeoutMs?: number;
  /**
   * Called when the button cannot get a position: 'denied', 'blocked', 'insecure', 'unsupported',
   * 'none' (no GPS in the source) or 'timeout'. The button says so briefly; a project may show
   * geo-kit's screen for it.
   */
  onPositionUnavailable?: (reason: string) => void;
};

export type MapControls = {
  /** The buttons' container, or null without buttons. */
  element: HTMLElement | null;
  destroy(): void;
};

type Labels = { zoomIn: string; zoomOut: string; group: string; myPosition: string; searching: string; unavailable: string };
const LABELS: Record<string, Labels> = {
  en: { zoomIn: 'Zoom in', zoomOut: 'Zoom out', group: 'Map controls', myPosition: 'Show my position', searching: 'Finding your position…', unavailable: 'Your position is not available' },
  sv: { zoomIn: 'Zooma in', zoomOut: 'Zooma ut', group: 'Kartans knappar', myPosition: 'Visa min position', searching: 'Söker din position…', unavailable: 'Din position är inte tillgänglig' },
};

const STYLE_ID = 'gk-map-style';
/**
 * The buttons' CSS. Every value is a variable: geo-kit's own `--gk-map-*` (set them with `theme`,
 * or on any ancestor), then the shared base design's `--tt-map-btn-*` (trythis-design F-005,
 * preliminary names), then geo-kit's defaults.
 */
export const MAP_CSS = `
.gk-map-controls{
--_s:var(--gk-map-size,var(--tt-map-btn-size,48px));--_bg:var(--gk-map-background,var(--tt-map-btn-bg,#ffffff));
--_fg:var(--gk-map-foreground,var(--tt-map-btn-fg,#1b1f24));--_bd:var(--gk-map-border,var(--tt-map-btn-border,rgba(27,31,36,.18)));
--_r:var(--gk-map-radius,var(--tt-map-btn-radius,14px));--_sh:var(--gk-map-shadow,var(--tt-map-btn-shadow,0 4px 14px rgba(0,0,0,.18)));
--_g:var(--gk-map-gap,var(--tt-map-btn-gap,0px));--_in:var(--gk-map-inset,var(--tt-map-offset,16px));
--_inb:var(--gk-map-inset-bottom,var(--tt-map-offset,28px));--_pr:var(--gk-map-pressed,#e8ecf2);--_fo:var(--gk-map-focus,#1d4ed8);
position:absolute;z-index:var(--gk-map-z,1000);display:flex;flex-direction:column;gap:var(--_g);
border-radius:var(--_r);box-shadow:var(--_sh);background:var(--_bg);overflow:hidden;
margin:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}
.gk-map-controls--bottom-right{right:var(--_in);bottom:var(--_inb)}
.gk-map-controls--bottom-left{left:var(--_in);bottom:var(--_inb)}
.gk-map-controls--top-right{right:var(--_in);top:var(--_in)}
.gk-map-controls--top-left{left:var(--_in);top:var(--_in)}
.gk-map-btn{all:unset;box-sizing:border-box;display:grid;place-items:center;width:var(--_s);height:var(--_s);
color:var(--_fg);background:var(--_bg);cursor:pointer;touch-action:manipulation;
-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.gk-map-btn+.gk-map-btn{border-top:1px solid var(--_bd)}
.gk-map-btn svg{width:22px;height:22px;display:block}
.gk-map-btn:active{background:var(--_pr)}
.gk-map-btn:focus-visible{outline:3px solid var(--_fo);outline-offset:-3px}
.gk-map-btn[aria-disabled=true]{opacity:.4;cursor:default}
.gk-map-btn[aria-busy=true] svg{animation:gk-map-pulse 1s ease-in-out infinite}
@keyframes gk-map-pulse{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.gk-map-btn[aria-busy=true] svg{animation:none;opacity:.6}}
@media (hover:hover){.gk-map-btn:not([aria-disabled=true]):hover{background:var(--_pr)}}
@media (forced-colors:active){.gk-map-btn{border:1px solid ButtonText}}
`;

/** Taps here are never map gestures: controls, popups and form elements inside the map. */
const NOT_THE_MAP = '.gk-map-controls,.leaflet-control,.leaflet-popup,.maplibregl-ctrl,.maplibregl-popup,button,a,input,select,textarea,label,[contenteditable],[data-gk-map-ignore]';
/** Taps here still allow gestures, but are not reported by `onTap` (the thing has its own click). */
const OWN_CLICK = '.leaflet-marker-icon,.leaflet-interactive,.maplibregl-marker,[data-gk-map-no-tap]';
const within = (e: Event, selector: string) => !!(e.target as Element | null)?.closest?.(selector);

const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const LOCATE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>';
const MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>';

const kebab = (s: string) => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());

/**
 * Add Google Maps gestures and zoom buttons to a Leaflet or MapLibre map (detected from the
 * map object), or to any map through `options.adapter`. Returns `destroy()`, which removes
 * everything and gives the map back its own double-tap zoom and buttons.
 */
export function attachMapControls(map: unknown, options: MapControlsOptions = {}): MapControls {
  const cleanups: (() => void)[] = [];
  const destroy = () => { while (cleanups.length) { try { cleanups.pop()!(); } catch { /* keep cleaning */ } } };
  try {
    return attach(map, options, cleanups, destroy);
  } catch (error) {
    // Never leave a map half-attached: undo what was done, then report.
    destroy();
    throw error;
  }
}

/** A browser storage that may be missing or blocked (sandboxed frames, blocked cookies). */
function storage(): Storage | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}
const validZoom = (z: unknown): z is number => typeof z === 'number' && Number.isFinite(z) && z >= 0 && z <= 30;
const validCenter = (c: unknown): c is LatLng => !!c && typeof c === 'object' && Number.isFinite((c as LatLng).lat) && Number.isFinite((c as LatLng).lng)
  && Math.abs((c as LatLng).lat) <= 90 && Math.abs((c as LatLng).lng) <= 180;

function attach(map: unknown, options: MapControlsOptions, cleanups: (() => void)[], destroy: () => void): MapControls {
  const adapter = options.adapter ?? adapterFor(map);
  const container = adapter.container;
  if (container.dataset.gkMapControls) throw new Error('geo-kit map controls are already attached to this map; destroy() the first ones');
  container.dataset.gkMapControls = '1';
  cleanups.push(() => { delete container.dataset.gkMapControls; });
  const tapWait = Math.max(250, options.tapWaitMs ?? 250);
  const reportTap = (at: Point) => {
    try { options.onTap?.({ point: at, latlng: adapter.pointToLatLng(at) }); } catch (error) { setTimeout(() => { throw error; }); }
  };

  // ---- Gestures (F-035) ----
  if (options.gestures !== false) {
    const g = new MapGestureRecognizer({ tapWaitMs: options.tapWaitMs });
    let timer: ReturnType<typeof setTimeout> | null = null;
    /** Panning as the project had it before a gesture took it: given back as it was. */
    let panningBefore: boolean | null = null;
    const local = (t: { clientX: number; clientY: number }): Point => { const r = container.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; };
    const run = (actions: GestureAction[]) => {
      for (const a of actions) {
        if (a.type === 'hold') { panningBefore ??= adapter.getPanning(); adapter.setPanning(false); }
        else if (a.type === 'release') { if (panningBefore !== null) adapter.setPanning(panningBefore); panningBefore = null; }
        else if (a.type === 'zoomTo') adapter.zoomLive(clamp(a.zoom, adapter.minZoom(), adapter.maxZoom()), a.around);
        else if (a.type === 'zoomBy') adapter.zoomStep(a.delta, a.around);
        else if (a.type === 'snap') adapter.zoomLiveEnd(a.around);
        else if (a.type === 'tap') reportTap(a.at);
      }
      schedule();
    };
    const schedule = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      const due = g.tapDue;
      if (due !== null) timer = setTimeout(() => { timer = null; run(g.poll(performance.now())); }, Math.max(0, due - performance.now()) + 5);
    };
    const points = (list: TouchList) => Array.from(list, t => local(t));
    let fingers = 0;
    let lastTouch = -Infinity;
    const onStart = (e: TouchEvent) => {
      lastTouch = performance.now();
      if (within(e, NOT_THE_MAP)) return;
      fingers = e.touches.length;
      if (fingers === 1) {
        const actions = g.down(local(e.touches[0]), performance.now(), adapter.getZoom(), !within(e, OWN_CLICK));
        // The second tap of a double tap belongs to geo-kit, not to the map's panning.
        if (actions.some(a => a.type === 'hold')) { e.preventDefault(); e.stopPropagation(); }
        run(actions);
      } else if (fingers >= 2) {
        run(g.twoFingersDown(performance.now(), points(e.touches)));
      }
    };
    const onMove = (e: TouchEvent) => {
      if (within(e, NOT_THE_MAP)) return;
      if (e.touches.length >= 2) { g.twoFingersMoved(points(e.touches)); return; }
      const actions = g.move(local(e.touches[0]));
      if (actions.some(a => a.type === 'zoomTo')) { e.preventDefault(); e.stopPropagation(); }
      run(actions);
    };
    const onEnd = (e: TouchEvent) => {
      lastTouch = performance.now();
      if (within(e, NOT_THE_MAP)) return;
      const now = performance.now();
      if (fingers >= 2) {
        if (e.touches.length === 0) {
          fingers = 0;
          const pts = points(e.changedTouches);
          const mid = pts.length ? { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length } : { x: 0, y: 0 };
          run(g.twoFingersUp(now, mid));
        }
        return;
      }
      fingers = e.touches.length;
      const actions = g.up(local(e.changedTouches[0]), now);
      // Stops the browser's own double-tap zoom and the synthetic mouse clicks after a gesture.
      if (actions.some(a => a.type === 'release')) { e.preventDefault(); e.stopPropagation(); }
      run(actions);
    };
    const onCancel = () => { fingers = 0; run(g.cancel()); };
    // A mouse: double click zooms in around the pointer (Shift: out); a single click waits like a
    // tap, longer than a touch, since mouse double clicks are slower; a drag is no click.
    let clickTimer: ReturnType<typeof setTimeout> | null = null;
    let mouseDown: Point | null = null;
    const onMouseDown = (e: MouseEvent) => { mouseDown = local(e); };
    const onClick = (e: MouseEvent) => {
      if (performance.now() - lastTouch < 800 || !options.onTap || within(e, NOT_THE_MAP) || within(e, OWN_CLICK)) return;
      const at = local(e);
      if (mouseDown && Math.hypot(at.x - mouseDown.x, at.y - mouseDown.y) > TAP_SLOP_PX) return;
      if (e.detail > 1) { if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; } return; }
      if (clickTimer) clearTimeout(clickTimer);
      clickTimer = setTimeout(() => { clickTimer = null; reportTap(at); }, Math.max(tapWait, 400));
    };
    const onDblClick = (e: MouseEvent) => {
      if (performance.now() - lastTouch < 800 || within(e, NOT_THE_MAP)) return;
      if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
      e.preventDefault(); e.stopPropagation();
      adapter.zoomStep(e.shiftKey ? -1 : 1, local(e));
    };
    const capture = { capture: true, passive: false } as AddEventListenerOptions;
    container.addEventListener('touchstart', onStart, capture);
    container.addEventListener('touchmove', onMove, capture);
    container.addEventListener('touchend', onEnd, capture);
    container.addEventListener('touchcancel', onCancel, capture);
    container.addEventListener('mousedown', onMouseDown, true);
    container.addEventListener('click', onClick);
    container.addEventListener('dblclick', onDblClick, true);
    const blur = () => { if (fingers) onCancel(); };
    window.addEventListener('blur', blur);
    cleanups.push(adapter.takeOverDoubleTap());
    cleanups.push(() => {
      if (timer) clearTimeout(timer);
      if (clickTimer) clearTimeout(clickTimer);
      container.removeEventListener('touchstart', onStart, capture);
      container.removeEventListener('touchmove', onMove, capture);
      container.removeEventListener('touchend', onEnd, capture);
      container.removeEventListener('touchcancel', onCancel, capture);
      container.removeEventListener('mousedown', onMouseDown, true);
      container.removeEventListener('click', onClick);
      container.removeEventListener('dblclick', onDblClick, true);
      window.removeEventListener('blur', blur);
      // Only a gesture in progress had taken panning; give it back as it was.
      if (panningBefore !== null) adapter.setPanning(panningBefore);
    });
  }

  // ---- Remembered view (F-037) ----
  const store = storage();
  const key = options.storageKey ?? `geo-kit-map:${typeof location !== 'undefined' ? location.pathname : ''}:${container.id || 'map'}`;
  const remember = options.remember === false ? null : { zoom: options.remember?.zoom !== false, center: options.remember?.center === true };
  if (!remember && store && !options.storageKey) {
    // Nothing is to be remembered: drop what an earlier version of the page may have kept.
    try { store.removeItem(key); } catch { /* blocked */ }
  }
  if (remember && (remember.zoom || remember.center) && store && adapter.setView && adapter.getCenter) {
    const setView = adapter.setView.bind(adapter), getCenter = adapter.getCenter.bind(adapter);
    const restore = () => {
      try {
        const saved = JSON.parse(store.getItem(key) ?? 'null') as { zoom?: unknown; center?: unknown } | null;
        const view: { center?: LatLng; zoom?: number } = {};
        if (remember.zoom && saved && validZoom(saved.zoom)) view.zoom = clamp(saved.zoom, adapter.minZoom(), Math.min(adapter.maxZoom(), 30));
        if (remember.center && saved && validCenter(saved.center)) view.center = saved.center;
        if (view.zoom !== undefined || view.center) setView(view);
        // A place kept earlier is not kept once the project no longer asks for it.
        if (!remember.center && saved && 'center' in saved) store.setItem(key, JSON.stringify({ zoom: saved.zoom }));
      } catch { /* unreadable: start as the project set it */ }
    };
    if (adapter.whenReady) adapter.whenReady(restore); else restore();
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    const write = () => {
      saveTimer = null;
      const zoom = adapter.getZoom();
      const center = remember.center ? getCenter() : null;
      if (!validZoom(zoom)) return; // no view yet: keep what is stored
      const data: { zoom?: number; center?: LatLng } = {};
      if (remember.zoom) data.zoom = Math.round(zoom * 100) / 100;
      if (remember.center && validCenter(center)) data.center = { lat: Math.round(center.lat * 1e5) / 1e5, lng: Math.round(center.lng * 1e5) / 1e5 };
      try { store.setItem(key, JSON.stringify(data)); } catch { /* full or blocked */ }
    };
    const save = () => { if (saveTimer) clearTimeout(saveTimer); saveTimer = setTimeout(write, 300); };
    const flush = () => { if (saveTimer) { clearTimeout(saveTimer); write(); } };
    cleanups.push(remember.center && adapter.onMoveEnd ? adapter.onMoveEnd(save) : adapter.onZoom(save));
    if (typeof window !== 'undefined') { window.addEventListener('pagehide', flush); cleanups.push(() => window.removeEventListener('pagehide', flush)); }
    cleanups.push(flush);
  }

  // ---- Buttons (F-036) ----
  let element: HTMLElement | null = null;
  if (options.buttons !== false && typeof document !== 'undefined') {
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID; style.textContent = MAP_CSS;
      document.head.prepend(style); // Prepended so project CSS wins on equal specificity.
    }
    const labels = { ...(LABELS[options.lang ?? 'en'] ?? LABELS.en), ...options.labels };
    const el = document.createElement('div');
    // The tt- classes are the shared base design's names for these buttons (trythis-design F-005).
    el.className = `gk-map-controls tt-map-controls gk-map-controls--${options.position ?? 'bottom-right'}${options.className ? ' ' + options.className : ''}`;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', labels.group);
    for (const [key, value] of Object.entries(options.theme ?? {})) if (value) el.style.setProperty(`--gk-map-${kebab(key)}`, value);
    const button = (label: string, icon: string, delta: number) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'gk-map-btn tt-map-btn'; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = icon;
      b.addEventListener('click', e => {
        e.stopPropagation();
        // aria-disabled keeps keyboard focus on the button at the zoom limit.
        if (b.getAttribute('aria-disabled') === 'true') return;
        const r = container.getBoundingClientRect();
        adapter.zoomStep(delta, { x: r.width / 2, y: r.height / 2 });
      });
      // Taps on the buttons never reach the map (no panning, no tap on the map).
      for (const type of ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'dblclick', 'wheel']) b.addEventListener(type, ev => ev.stopPropagation());
      return b;
    };
    const zoomIn = button(labels.zoomIn, PLUS, 1);
    const zoomOut = button(labels.zoomOut, MINUS, -1);
    if (options.myPosition && adapter.panTo) el.append(positionButton(options.myPosition, adapter, labels, options.positionTimeoutMs ?? 30000, options.onPositionUnavailable, cleanups));
    el.append(zoomIn, zoomOut);
    container.append(el);
    const update = () => {
      const z = adapter.getZoom();
      zoomIn.setAttribute('aria-disabled', String(z >= adapter.maxZoom() - 1e-6));
      zoomOut.setAttribute('aria-disabled', String(z <= adapter.minZoom() + 1e-6));
    };
    update();
    cleanups.push(adapter.onZoom(update));
    if (options.hideLibraryZoomButtons !== false) cleanups.push(adapter.hideOwnZoomButtons());
    cleanups.push(() => el.remove());
    element = el;
  }

  return { element, destroy };
}

/** F-038: the "my position" button. Moves the map, never its zoom. */
function positionButton(source: PositionSource, adapter: MapAdapter, labels: Labels, timeoutMs: number,
  onUnavailable: ((reason: string) => void) | undefined, cleanups: (() => void)[]): HTMLElement {
  const wrap = document.createElement('span');
  wrap.style.display = 'contents';
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'gk-map-btn tt-map-btn gk-map-btn--position';
  // A visually hidden status, so screen readers hear "searching" and "not available".
  const live = document.createElement('span');
  live.setAttribute('role', 'status');
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
  const say = (text: string) => { live.textContent = text; };
  const idle = () => { b.setAttribute('aria-label', labels.myPosition); b.title = labels.myPosition; b.removeAttribute('aria-busy'); };
  idle();
  b.innerHTML = LOCATE;
  const pan = adapter.panTo!.bind(adapter);
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const now = (): LatLng | null => {
    if (typeof source === 'function') {
      let p: unknown = null;
      try { p = source(); } catch { return null; }
      if (!p || typeof p !== 'object') return null;
      const q = p as { lat?: unknown; lng?: unknown; lon?: unknown };
      const lng = num(q.lng) ? q.lng : q.lon;
      return num(q.lat) && num(lng) ? { lat: q.lat as number, lng: lng as number } : null;
    }
    const loc = source.getState().location;
    // Only a position that is being kept up to date counts; a resting or lost GPS is woken first.
    if (!loc?.fix || !['ok', 'weak'].includes(loc.status)) return null;
    return { lat: loc.fix.lat, lng: loc.fix.lon };
  };
  /** Why no position can come now, or null while one still may. */
  const unavailable = (): string | null => {
    if (typeof source === 'function') return null;
    const loc = source.getState().location;
    if (!loc) return 'none';
    return ['denied', 'blocked', 'insecure', 'unsupported'].includes(loc.status) ? loc.status : null;
  };
  let waiting: (() => void) | null = null;
  const stopWaiting = () => { waiting?.(); waiting = null; idle(); };
  const giveUp = (reason: string) => {
    stopWaiting();
    say(labels.unavailable);
    b.title = labels.unavailable;
    setTimeout(() => { if (!waiting) { b.title = labels.myPosition; say(''); } }, 4000);
    try { onUnavailable?.(reason); } catch (error) { setTimeout(() => { throw error; }); }
  };
  b.addEventListener('click', e => {
    e.stopPropagation();
    const here = now();
    if (here) { stopWaiting(); pan(here); return; }
    if (waiting) return;
    if (typeof source !== 'function') {
      // Inside the tap, so a browser that still has to ask may ask now.
      const state = source.getState() as { started?: boolean; location: { status: string } | null };
      const status = state.location?.status;
      if (status === 'standby' || !status || status === 'off') source.wake?.(); // also ends a standby asked for before start
      if (state.started === false && source.start) source.start();
      else if (!status || status === 'off' || status === 'denied') source.retryLocation?.();
      if (source.getState().location?.status === 'standby') source.wake?.();
    }
    const blocked = unavailable();
    if (blocked) { giveUp(blocked); return; }
    b.setAttribute('aria-busy', 'true'); b.setAttribute('aria-label', labels.searching); b.title = labels.searching;
    say(labels.searching);
    const check = () => {
      const p = now();
      if (p) { stopWaiting(); say(''); pan(p); return; }
      const reason = unavailable();
      if (reason) giveUp(reason);
    };
    const unsubscribe = typeof source === 'function' ? () => {} : source.subscribe(check);
    const poll = typeof source === 'function' ? setInterval(check, 500) : null;
    const wait = Number.isFinite(timeoutMs) ? Math.min(Math.max(0, timeoutMs), 2 ** 31 - 1) : 2 ** 31 - 1;
    const timer = setTimeout(() => giveUp('timeout'), wait);
    waiting = () => { unsubscribe(); if (poll) clearInterval(poll); clearTimeout(timer); };
  });
  for (const type of ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'dblclick', 'wheel']) b.addEventListener(type, ev => ev.stopPropagation());
  cleanups.push(() => { waiting?.(); waiting = null; });
  wrap.append(b, live);
  return wrap;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

type AnyMap = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The adapter for a Leaflet or MapLibre map object. */
export function adapterFor(map: unknown): MapAdapter {
  const m = map as AnyMap;
  if (m && typeof m.getContainer === 'function' && typeof m.containerPointToLatLng === 'function') return leafletAdapter(m);
  if (m && typeof m.getContainer === 'function' && typeof m.unproject === 'function' && typeof m.zoomTo === 'function') return maplibreAdapter(m);
  throw new Error('geo-kit map controls: not a Leaflet or MapLibre map; pass options.adapter');
}

function leafletAdapter(map: AnyMap): MapAdapter {
  let live: { center: unknown; zoom: number } | null = null;
  let queued: { zoom: number; around: Point } | null = null;
  const limit = (z: number) => clamp(z, map.getMinZoom(), map.getMaxZoom());
  const aroundCenter = (zoom: number, around: Point) => {
    // The map centre that keeps the coordinate under `around` in place at `zoom`.
    const size = map.getSize();
    const latlng = map.containerPointToLatLng([around.x, around.y]);
    const offset = map.project(latlng, zoom).subtract([around.x - size.x / 2, around.y - size.y / 2]);
    return map.unproject(offset, zoom);
  };
  const step = (zoom: number, around: Point) => {
    if (map._animatingZoom) {
      // Leaflet drops a zoom asked for during its animation: keep it and apply it after.
      if (!queued) map.once('zoomend', () => { const q = queued; queued = null; if (q) step(q.zoom, q.around); });
      queued = { zoom, around };
      return;
    }
    map.setZoomAround(map.containerPointToLatLng([around.x, around.y]), zoom, { animate: true });
  };
  return {
    library: 'leaflet',
    container: map.getContainer(),
    getZoom: () => map.getZoom(),
    minZoom: () => map.getMinZoom(),
    maxZoom: () => map.getMaxZoom(),
    zoomStep(delta, around) {
      const base = queued ? queued.zoom : Math.round(map.getZoom());
      step(limit(base + delta), around);
    },
    zoomLive(zoom, around) {
      // As Leaflet's own pinch zoom does: move the view without resetting it, so tiles stay.
      if (!live) { map._stop?.(); map._moveStart(true, false); }
      const center = aroundCenter(zoom, around);
      live = { center, zoom };
      map._move(center, zoom, { pinch: true, round: false });
    },
    zoomLiveEnd() {
      const l = live;
      live = null;
      if (!l) return;
      const snapped = limit(Math.round(l.zoom));
      if (map._zoomAnimated && map.options.zoomAnimation !== false) map._animateZoom(l.center, snapped, true, map.options.zoomSnap);
      else map._resetView(l.center, snapped);
    },
    pointToLatLng: p => map.containerPointToLatLng([p.x, p.y]),
    getPanning: () => !!map.dragging?.enabled?.(),
    setPanning(enabled) { if (map.dragging) { if (enabled) map.dragging.enable(); else map.dragging.disable(); } },
    takeOverDoubleTap() {
      const was = map.doubleClickZoom?.enabled?.();
      map.doubleClickZoom?.disable?.();
      return () => { if (was) map.doubleClickZoom?.enable?.(); };
    },
    hideOwnZoomButtons() {
      const control = map.zoomControl;
      if (!control || !control._map) return () => {};
      control.remove();
      return () => { control.addTo(map); };
    },
    onZoom(listener) {
      map.on('zoomend zoomlevelschange', listener);
      return () => map.off('zoomend zoomlevelschange', listener);
    },
    getCenter() { if (!map._loaded) return null; const c = map.getCenter(); return { lat: c.lat, lng: c.lng }; },
    setView({ center, zoom }) {
      const c = center ? [center.lat, center.lng] : map.getCenter();
      map.setView(c, zoom ?? map.getZoom(), { animate: false });
    },
    panTo(center) {
      // A pan during Leaflet's zoom animation is undone when the animation ends: pan after it.
      const go = () => map.panTo([center.lat, center.lng], { animate: true });
      if (map._animatingZoom || live || queued) map.once('zoomend', go); else go();
    },
    onMoveEnd(listener) { map.on('moveend', listener); return () => map.off('moveend', listener); },
    whenReady(listener) { map.whenReady(listener); },
  };
}

function maplibreAdapter(map: AnyMap): MapAdapter {
  // A vector map needs no whole levels: steps add up from the last asked-for zoom while animating.
  let target: { zoom: number; until: number } | null = null;
  const limit = (z: number) => clamp(z, map.getMinZoom(), map.getMaxZoom());
  return {
    library: 'maplibre',
    container: map.getContainer(),
    getZoom: () => map.getZoom(),
    minZoom: () => map.getMinZoom(),
    maxZoom: () => map.getMaxZoom(),
    zoomStep(delta, around) {
      const now = performance.now();
      const base = target && now < target.until ? target.zoom : map.getZoom();
      const zoom = limit(base + delta);
      target = { zoom, until: now + 300 };
      map.zoomTo(zoom, { around: map.unproject([around.x, around.y]), duration: 250 });
    },
    zoomLive(zoom, around) { map.zoomTo(zoom, { around: map.unproject([around.x, around.y]), duration: 0 }); },
    zoomLiveEnd() { /* stays where the finger left it */ },
    pointToLatLng: p => map.unproject([p.x, p.y]),
    getPanning: () => !!map.dragPan?.isEnabled?.(),
    setPanning(enabled) { if (map.dragPan) { if (enabled) map.dragPan.enable(); else map.dragPan.disable(); } },
    takeOverDoubleTap() {
      // doubleClickZoom also covers double taps; MapLibre's tap-and-drag zoom lives inside
      // touchZoomRotate (as _tapDragZoom in MapLibre 4), and map.tapDragZoom in other versions.
      const handlers = [map.doubleClickZoom, map.tapDragZoom, map.touchZoomRotate?._tapDragZoom].filter(h => h && typeof h.disable === 'function');
      const was = handlers.map(h => (typeof h.isEnabled === 'function' ? h.isEnabled() : true));
      handlers.forEach(h => h.disable());
      return () => handlers.forEach((h, i) => { if (was[i]) h.enable(); });
    },
    hideOwnZoomButtons: () => () => {}, // MapLibre shows none unless the project adds a NavigationControl.
    onZoom(listener) { map.on('zoomend', listener); return () => map.off('zoomend', listener); },
    getCenter() { const c = map.getCenter(); return { lat: c.lat, lng: c.lng }; },
    setView({ center, zoom }) { map.jumpTo({ ...(center ? { center: [center.lng, center.lat] } : {}), ...(zoom !== undefined ? { zoom } : {}) }); },
    panTo(center) {
      // A running zoom step would be cut by the pan: carry its target zoom into it.
      const zoom = target && performance.now() < target.until ? { zoom: target.zoom } : {};
      map.easeTo({ center: [center.lng, center.lat], duration: 400, ...zoom });
    },
    onMoveEnd(listener) { map.on('moveend', listener); return () => map.off('moveend', listener); },
  };
}

export { MapGestureRecognizer, DOUBLE_TAP_MS, PX_PER_ZOOM_LEVEL } from './map-gestures.js';
export type { GestureAction, Point } from './map-gestures.js';
