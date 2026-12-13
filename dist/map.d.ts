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
import { type Point } from './map-gestures.js';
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
    /** The map's centre as { lat, lng }, or null before the map has a view. */
    getCenter?(): LatLng | null;
    /** Jump to this centre and/or zoom, without animation (restoring a remembered view). */
    setView?(view: {
        center?: LatLng;
        zoom?: number;
    }): void;
    /** Move to this centre, animated, keeping the zoom. */
    panTo?(center: LatLng): void;
    /** Call `listener` after every move or zoom; returns a function that stops it. */
    onMoveEnd?(listener: () => void): () => void;
    /** Call `listener` once the map has its first view (at once if it has one). */
    whenReady?(listener: () => void): void;
};
export type LatLng = {
    lat: number;
    lng: number;
};
/**
 * Where the "my position" button gets the position: a GeoKit (its GPS is started or woken when
 * needed), or a function that returns the position now or null. Typed by shape, so importing
 * `geo-kit/map` does not load the rest of geo-kit.
 */
export type PositionSource = {
    getState(): {
        location: {
            status: string;
            fix: {
                lat: number;
                lon: number;
                timestamp: number;
            } | null;
        } | null;
    };
    subscribe(listener: () => void): () => void;
    wake?(): void;
    retryLocation?(): void;
    start?(): void;
} | (() => LatLng | {
    lat: number;
    lon: number;
} | null);
export type MapTheme = {
    /** Button size (a CSS length). Default 48px: a comfortable target outdoors. */
    size: string;
    background: string;
    foreground: string;
    border: string;
    pressed: string;
    focus: string;
    radius: string;
    shadow: string;
    gap: string;
    inset: string;
    /** Distance from the bottom edge (room for the map's attribution line). Default 28px. */
    insetBottom: string;
    z: string;
};
export type MapControlsOptions = {
    /** Google Maps gestures. Default true. */
    gestures?: boolean;
    /** Zoom in and out buttons. Default true. */
    buttons?: boolean;
    /** Where the buttons sit. Default 'bottom-right', like map apps. */
    position?: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
    /** Called for a single tap on the map, once a double tap is ruled out (about 250 ms later). */
    onTap?: (tap: {
        point: Point;
        latlng: unknown;
    }) => void;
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
    remember?: false | {
        zoom?: boolean;
        center?: boolean;
    };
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
type Labels = {
    zoomIn: string;
    zoomOut: string;
    group: string;
    myPosition: string;
    searching: string;
    unavailable: string;
};
/**
 * The buttons' CSS. Every value is a variable: geo-kit's own `--gk-map-*` (set them with `theme`,
 * or on any ancestor), then the shared base design's `--tt-map-btn-*` (trythis-design F-005,
 * preliminary names), then geo-kit's defaults.
 */
export declare const MAP_CSS = "\n.gk-map-controls{\n--_s:var(--gk-map-size,var(--tt-map-btn-size,48px));--_bg:var(--gk-map-background,var(--tt-map-btn-bg,#ffffff));\n--_fg:var(--gk-map-foreground,var(--tt-map-btn-fg,#1b1f24));--_bd:var(--gk-map-border,var(--tt-map-btn-border,rgba(27,31,36,.18)));\n--_r:var(--gk-map-radius,var(--tt-map-btn-radius,14px));--_sh:var(--gk-map-shadow,var(--tt-map-btn-shadow,0 4px 14px rgba(0,0,0,.18)));\n--_g:var(--gk-map-gap,var(--tt-map-btn-gap,0px));--_in:var(--gk-map-inset,var(--tt-map-offset,16px));\n--_inb:var(--gk-map-inset-bottom,var(--tt-map-offset,28px));--_pr:var(--gk-map-pressed,#e8ecf2);--_fo:var(--gk-map-focus,#1d4ed8);\nposition:absolute;z-index:var(--gk-map-z,1000);display:flex;flex-direction:column;gap:var(--_g);\nborder-radius:var(--_r);box-shadow:var(--_sh);background:var(--_bg);overflow:hidden;\nmargin:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}\n.gk-map-controls--bottom-right{right:var(--_in);bottom:var(--_inb)}\n.gk-map-controls--bottom-left{left:var(--_in);bottom:var(--_inb)}\n.gk-map-controls--top-right{right:var(--_in);top:var(--_in)}\n.gk-map-controls--top-left{left:var(--_in);top:var(--_in)}\n.gk-map-btn{all:unset;box-sizing:border-box;display:grid;place-items:center;width:var(--_s);height:var(--_s);\ncolor:var(--_fg);background:var(--_bg);cursor:pointer;touch-action:manipulation;\n-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}\n.gk-map-btn+.gk-map-btn{border-top:1px solid var(--_bd)}\n.gk-map-btn svg{width:22px;height:22px;display:block}\n.gk-map-btn:active{background:var(--_pr)}\n.gk-map-btn:focus-visible{outline:3px solid var(--_fo);outline-offset:-3px}\n.gk-map-btn[aria-disabled=true]{opacity:.4;cursor:default}\n.gk-map-btn[aria-busy=true] svg{animation:gk-map-pulse 1s ease-in-out infinite}\n@keyframes gk-map-pulse{50%{opacity:.35}}\n@media (prefers-reduced-motion:reduce){.gk-map-btn[aria-busy=true] svg{animation:none;opacity:.6}}\n@media (hover:hover){.gk-map-btn:not([aria-disabled=true]):hover{background:var(--_pr)}}\n@media (forced-colors:active){.gk-map-btn{border:1px solid ButtonText}}\n";
/**
 * Add Google Maps gestures and zoom buttons to a Leaflet or MapLibre map (detected from the
 * map object), or to any map through `options.adapter`. Returns `destroy()`, which removes
 * everything and gives the map back its own double-tap zoom and buttons.
 */
export declare function attachMapControls(map: unknown, options?: MapControlsOptions): MapControls;
/** The adapter for a Leaflet or MapLibre map object. */
export declare function adapterFor(map: unknown): MapAdapter;
export { MapGestureRecognizer, DOUBLE_TAP_MS, PX_PER_ZOOM_LEVEL } from './map-gestures.js';
export type { GestureAction, Point } from './map-gestures.js';
