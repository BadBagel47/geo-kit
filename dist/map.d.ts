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
    /** Set the zoom around a container point; `animate` false for the one-handed zoom. */
    zoomAround(zoom: number, around: Point, animate: boolean): void;
    /** The map's coordinate at a container point, as the library gives it. */
    pointToLatLng(point: Point): unknown;
    setPanning(enabled: boolean): void;
    /** Turn the library's own double-tap / double-click zoom off; returns a function that restores it. */
    takeOverDoubleTap(): () => void;
    /** Hide the library's own zoom buttons, if it shows any; returns a function that restores them. */
    hideOwnZoomButtons(): () => void;
    /** Call `listener` after every zoom change; returns a function that stops it. */
    onZoom(listener: () => void): () => void;
};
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
    labels?: Partial<{
        zoomIn: string;
        zoomOut: string;
        group: string;
    }>;
    theme?: Partial<MapTheme>;
    /** Extra class on the buttons' container, for project CSS. */
    className?: string;
    /** For a library geo-kit does not know, or to change how one is driven. */
    adapter?: MapAdapter;
};
export type MapControls = {
    /** The buttons' container, or null without buttons. */
    element: HTMLElement | null;
    destroy(): void;
};
/** The buttons' CSS. Defaults follow geo-kit's screens; every value is a `--gk-map-*` variable. */
export declare const MAP_CSS = "\n.gk-map-controls{--gk-map-size:48px;--gk-map-background:#ffffff;--gk-map-foreground:#1b1f24;--gk-map-border:rgba(27,31,36,.18);\n--gk-map-pressed:#e8ecf2;--gk-map-focus:#1d4ed8;--gk-map-radius:14px;--gk-map-shadow:0 4px 14px rgba(0,0,0,.18);--gk-map-gap:0px;\n--gk-map-inset:16px;--gk-map-inset-bottom:28px;--gk-map-z:1000;\nposition:absolute;z-index:var(--gk-map-z);display:flex;flex-direction:column;gap:var(--gk-map-gap);\nborder-radius:var(--gk-map-radius);box-shadow:var(--gk-map-shadow);background:var(--gk-map-background);overflow:hidden;\nmargin:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}\n.gk-map-controls--bottom-right{right:var(--gk-map-inset);bottom:var(--gk-map-inset-bottom)}\n.gk-map-controls--bottom-left{left:var(--gk-map-inset);bottom:var(--gk-map-inset-bottom)}\n.gk-map-controls--top-right{right:var(--gk-map-inset);top:var(--gk-map-inset)}\n.gk-map-controls--top-left{left:var(--gk-map-inset);top:var(--gk-map-inset)}\n.gk-map-btn{all:unset;box-sizing:border-box;display:grid;place-items:center;width:var(--gk-map-size);height:var(--gk-map-size);\ncolor:var(--gk-map-foreground);background:var(--gk-map-background);cursor:pointer;touch-action:manipulation;\n-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}\n.gk-map-btn+.gk-map-btn{border-top:1px solid var(--gk-map-border)}\n.gk-map-btn svg{width:22px;height:22px;display:block}\n.gk-map-btn:active{background:var(--gk-map-pressed)}\n.gk-map-btn:focus-visible{outline:3px solid var(--gk-map-focus);outline-offset:-3px}\n.gk-map-btn:disabled{opacity:.4;cursor:default}\n@media (hover:hover){.gk-map-btn:not(:disabled):hover{background:var(--gk-map-pressed)}}\n@media (forced-colors:active){.gk-map-btn{border:1px solid ButtonText}}\n";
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
