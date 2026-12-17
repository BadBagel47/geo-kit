/**
 * Ready-made, themable screens for permissions, waiting, problems and calibration.
 * Plain DOM, no framework. Style it with CSS variables (see `Theme`) or your own CSS
 * targeting the `gk-` classes. Projects with fully custom UI can skip this file and
 * use getGuidance() + getTexts() instead.
 */
import type { GeoKit } from './kit.js';
import { type Guidance, type NoGpsPolicy, type ScreenId } from './guidance.js';
import { type TextOverrides } from './texts.js';
export type Theme = {
    font: string;
    titleFont: string;
    titleTransform: string;
    titleSpacing: string;
    backdrop: string;
    surface: string;
    text: string;
    muted: string;
    border: string;
    accent: string;
    accentText: string;
    buttonText: string;
    /** Border of the secondary buttons; needs 3:1 contrast against the card. Default: the text colour at 55 %. */
    buttonBorder: string;
    ok: string;
    warn: string;
    error: string;
    off: string;
    radius: string;
    buttonRadius: string;
    shadow: string;
    barBackground: string;
    barText: string;
    z: string;
};
/** Ready-made looks. Use one as-is or spread it and change a few values. */
export declare const themes: Record<'light' | 'dark' | 'terminal' | 'parchment', Partial<Theme>>;
export type UIOptions = {
    /** "en" (default) or "sv", or any language added through `texts`. */
    lang?: string;
    /** Override any text, e.g. { app: 'Ghost Hunt', introBody: 'Find the ghosts around the park.' }. */
    texts?: TextOverrides;
    theme?: Partial<Theme>;
    /** Extra class on the root element, for project CSS. */
    className?: string;
    container?: HTMLElement;
    requireCompass?: boolean;
    /**
     * F-033: false = the compass runs for the project's own use (e.g. a cone on a map) but these
     * screens show nothing about it: no compass screens, bars or lamp, no compass line on the
     * intro, and the intro's start button starts only the GPS. Start the compass from the
     * project's own tap with `kit.startCompass()`. Default true.
     */
    compassUi?: boolean;
    waitForFix?: boolean;
    /**
     * F-031: when the position has not come after about 25 seconds, the waiting screen shows
     * tips; with this on it also offers "Continue anyway". For projects that can be used
     * without a position. Default false.
     */
    continueWhileWaiting?: boolean;
    /** Devices without GPS or compass (computers, Wi-Fi tablets): "warn" (default), "block" or "allow". */
    noGps?: NoGpsPolicy;
    /** Show the small status bar while playing. Default true. */
    showBar?: boolean;
    barPosition?: 'top' | 'bottom';
    /** Offer "This is north" (a small link, with Undo afterwards) on the calibration screen. Default true when the compass is used. */
    offerAlignNorth?: boolean;
    /** Called the first time the game becomes playable (no blocking screen). */
    onReady?: () => void;
    /** Called whenever the blocking screen changes (null = playable). */
    onScreen?: (screen: ScreenId | null) => void;
};
export type GeoKitUI = {
    element: HTMLElement;
    /** Open the calibration screen (e.g. from a game button). */
    showCalibration(): void;
    /** Open any screen on purpose; null closes it. Useful for previews. */
    show(screen: ScreenId | null): void;
    /** Current guidance (what is shown). */
    guidance(): Guidance;
    destroy(): void;
};
export declare const CSS = "\n.gk-root{--gk-font:system-ui,-apple-system,\"Segoe UI\",Roboto,sans-serif;--gk-title-font:var(--gk-font);--gk-title-transform:none;--gk-title-spacing:normal;\n--gk-backdrop:rgba(15,18,24,.75);--gk-surface:#fff;--gk-text:#1b1f24;--gk-muted:#5b6470;--gk-border:rgba(0,0,0,.12);\n--gk-accent:#1d4ed8;--gk-accent-text:#fff;--gk-button-text:var(--gk-text);--gk-button-border:color-mix(in srgb,var(--gk-text) 55%,transparent);--gk-ok:#16a34a;--gk-warn:#d97706;--gk-error:#dc2626;--gk-off:#9ca3af;\n--gk-radius:16px;--gk-button-radius:999px;--gk-shadow:0 18px 50px rgba(0,0,0,.25);--gk-bar-background:rgba(255,255,255,.95);--gk-bar-text:#1b1f24;--gk-z:2147483000;\nposition:fixed;inset:0;z-index:var(--gk-z);pointer-events:none;font-family:var(--gk-font);color:var(--gk-text);line-height:1.45;-webkit-text-size-adjust:100%}\n.gk-root *{box-sizing:border-box}\n.gk-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));background:var(--gk-backdrop);pointer-events:auto;overflow:auto}\n.gk-card{width:100%;max-width:400px;max-height:100%;overflow:auto;background:var(--gk-surface);color:var(--gk-text);border:1px solid var(--gk-border);border-radius:var(--gk-radius);box-shadow:var(--gk-shadow);padding:22px 20px 18px}\n.gk-title{margin:0 0 8px;font-family:var(--gk-title-font);font-size:1.3rem;line-height:1.25;text-transform:var(--gk-title-transform);letter-spacing:var(--gk-title-spacing)}\n.gk-title:focus{outline:none}\n.gk-subtitle{margin:0 0 6px;font-family:var(--gk-title-font);font-size:1.05rem;line-height:1.3;text-transform:var(--gk-title-transform);letter-spacing:var(--gk-title-spacing)}\n.gk-text{margin:0 0 12px;font-size:1rem}\n.gk-muted{color:var(--gk-muted);font-size:.92rem}\n.gk-live{font-weight:600}\n.gk-list{margin:0 0 14px;padding:0;list-style:none;display:grid;gap:8px}\n.gk-list li{display:flex;gap:10px;align-items:flex-start}\n.gk-icon{flex:none;width:22px;height:22px;color:var(--gk-accent)}\n.gk-steps{margin:0 0 14px;padding-left:1.3em;display:grid;gap:6px}\n.gk-lamps{display:flex;flex-wrap:wrap;gap:8px 16px;margin:4px 0 14px;font-size:.92rem}\n.gk-lamp{display:inline-flex;align-items:center;gap:7px}\n.gk-lamp::before{content:\"\";flex:none;width:10px;height:10px;border-radius:50%;background:var(--gk-off);box-shadow:0 0 0 2px color-mix(in srgb,var(--gk-off) 25%,transparent)}\n.gk-lamp[data-state=ok]::before{background:var(--gk-ok);box-shadow:0 0 8px var(--gk-ok)}\n.gk-lamp[data-state=warn]::before{background:var(--gk-warn)}\n.gk-lamp[data-state=error]::before{background:var(--gk-error)}\n.gk-lamp[data-state=busy]::before{background:var(--gk-warn);animation:gk-blink 1s ease-in-out infinite}\n.gk-lamp-label{color:var(--gk-text);font-weight:600}\n.gk-actions{display:flex;flex-direction:column;gap:12px;margin-top:8px}\n.gk-btn{appearance:none;font:inherit;font-weight:600;min-height:54px;padding:12px 20px;border-radius:var(--gk-button-radius);border:1.5px solid var(--gk-button-border);background:transparent;color:var(--gk-button-text);cursor:pointer;touch-action:manipulation;text-transform:var(--gk-title-transform);letter-spacing:var(--gk-title-spacing)}\n.gk-btn:active{background-color:color-mix(in srgb,var(--gk-text) 10%,transparent)}\n.gk-btn--primary{background:var(--gk-accent);border-color:var(--gk-accent);color:var(--gk-accent-text)}\n.gk-btn--primary:active{background-color:var(--gk-accent);filter:brightness(.88)}\n.gk-btn:focus-visible,.gk-link:focus-visible,.gk-bar[role=button]:focus-visible{outline:3px solid var(--gk-accent);outline-offset:2px}\n.gk-link{appearance:none;display:inline-block;min-height:44px;margin:0 0 6px;padding:10px 0;border:0;background:none;font:inherit;font-weight:600;color:var(--gk-accent);text-decoration:underline;text-underline-offset:3px;cursor:pointer;touch-action:manipulation}\n.gk-spinner{width:42px;height:42px;margin:4px auto 14px;border-radius:50%;border:4px solid var(--gk-border);border-top-color:var(--gk-accent);animation:gk-spin 1s linear infinite}\n.gk-figure{display:block;width:180px;height:96px;margin:4px auto 14px;position:relative}\n.gk-figure svg{width:100%;height:100%;color:var(--gk-muted)}\n.gk-phone{position:absolute;left:0;top:0;width:20px;height:34px;margin:-17px 0 0 -10px;border:2.5px solid var(--gk-accent);border-radius:5px;background:var(--gk-surface);offset-path:path(\"M90 48 C 126 6, 168 6, 168 48 S 126 90, 90 48 S 54 6, 12 48 S 54 90, 90 48\");offset-rotate:0deg;animation:gk-eight 3.2s linear infinite,gk-tilt 1.6s ease-in-out infinite alternate}\n.gk-phone::after{content:\"\";position:absolute;left:50%;bottom:3px;width:6px;height:2px;margin-left:-3px;border-radius:1px;background:var(--gk-accent)}\n@supports not (offset-path:path(\"M0 0\")){.gk-phone{display:none}}\n.gk-divider{height:1px;background:var(--gk-border);margin:14px 0}\n.gk-bar{position:absolute;left:12px;right:12px;margin-inline:auto;width:fit-content;max-width:24rem;display:flex;align-items:center;gap:10px;min-height:48px;padding:10px 16px;border-radius:min(var(--gk-button-radius),18px);background:var(--gk-bar-background);color:var(--gk-bar-text);border:1px solid var(--gk-border);box-shadow:0 6px 20px rgba(0,0,0,.18);font-size:1rem;font-weight:600;line-height:1.3;pointer-events:auto;touch-action:manipulation}\n.gk-bar--top{top:max(10px,env(safe-area-inset-top))}\n.gk-bar--bottom{bottom:max(10px,env(safe-area-inset-bottom))}\n.gk-bar-text{min-width:0;text-wrap:balance}\n.gk-bar[role=button]{cursor:pointer}\n.gk-bar[role=button]:active{filter:brightness(.92)}\n.gk-chevron{flex:none;width:18px;height:18px;margin-right:-4px}\n.gk-enter{animation:gk-fade .15s ease-out}\n@keyframes gk-fade{from{opacity:0}}\n@keyframes gk-spin{to{transform:rotate(360deg)}}\n@keyframes gk-blink{50%{opacity:.35}}\n@keyframes gk-eight{from{offset-distance:0%}to{offset-distance:100%}}\n@keyframes gk-tilt{from{rotate:-22deg}to{rotate:22deg}}\n@media (prefers-reduced-motion:reduce){.gk-spinner,.gk-lamp[data-state=busy]::before,.gk-phone,.gk-enter{animation:none}.gk-phone{offset-distance:20%}}\n";
/** Apply a theme to any element (also usable on your own containers). */
export declare function applyTheme(element: HTMLElement, theme: Partial<Theme>): void;
export declare function mountGeoKitUI(kit: GeoKit, options?: UIOptions): GeoKitUI;
