/**
 * Ready-made, themable screens for permissions, waiting, problems and calibration.
 * Plain DOM, no framework. Style it with CSS variables (see `Theme`) or your own CSS
 * targeting the `gk-` classes. Projects with fully custom UI can skip this file and
 * use getGuidance() + getTexts() instead.
 */
import type { GeoKit } from './kit.js';
import { getGuidance, type BarId, type Guidance, type NoGpsPolicy, type ScreenId } from './guidance.js';
import { fill, getTexts, type FullTexts, type TextOverrides, type Texts } from './texts.js';

export type Theme = {
  font: string; titleFont: string; titleTransform: string; titleSpacing: string;
  backdrop: string; surface: string; text: string; muted: string; border: string;
  accent: string; accentText: string; buttonText: string;
  /** Border of the secondary buttons; needs 3:1 contrast against the card. */
  buttonBorder: string;
  ok: string; warn: string; error: string; off: string;
  radius: string; buttonRadius: string; shadow: string;
  barBackground: string; barText: string; z: string;
};

/** Ready-made looks. Use one as-is or spread it and change a few values. */
export const themes: Record<'light' | 'dark' | 'terminal' | 'parchment', Partial<Theme>> = {
  light: {},
  dark: {
    backdrop: 'rgba(0,0,0,.75)', surface: '#161a20', text: '#eef1f5', muted: '#a3acb9', border: 'rgba(255,255,255,.12)',
    accent: '#5b9dff', accentText: '#06101f', buttonText: '#eef1f5', buttonBorder: 'rgba(238,241,245,.5)', barBackground: 'rgba(22,26,32,.92)', barText: '#eef1f5',
    ok: '#4ade80', warn: '#fbbf24', error: '#f87171', off: '#6b7280',
  },
  terminal: {
    font: '"Courier New", ui-monospace, monospace', titleTransform: 'uppercase', titleSpacing: '.08em',
    backdrop: 'rgba(0,10,0,.8)', surface: '#030a03', text: '#7dff8a', muted: '#4fbf5b', border: '#2f8f3a',
    accent: '#7dff8a', accentText: '#021402', buttonText: '#7dff8a', buttonBorder: '#4fbf5b', ok: '#7dff8a', warn: '#ffd166', error: '#ff5c5c',
    radius: '2px', buttonRadius: '2px', shadow: '0 0 0 1px #2f8f3a, 0 0 24px rgba(125,255,138,.25)',
    barBackground: '#030a03', barText: '#7dff8a',
  },
  parchment: {
    font: 'Georgia, "Times New Roman", serif', titleFont: '"Palatino Linotype", Palatino, Georgia, serif',
    backdrop: 'rgba(30,18,6,.75)', surface: '#f4e9d0', text: '#3b2a17', muted: '#6e5a3f', border: '#c9b48a',
    accent: '#7a2e1d', accentText: '#f8efdc', buttonText: '#3b2a17', buttonBorder: '#8a7350', radius: '6px', buttonRadius: '4px',
    ok: '#2f6b1f', warn: '#8a5a00', error: '#a3261a', off: '#8c7b5e',
    barBackground: 'rgba(244,233,208,.95)', barText: '#3b2a17',
  },
};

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

const STYLE_ID = 'geo-kit-style';

const EIGHT_PATH = 'M90 48 C 126 6, 168 6, 168 48 S 126 90, 90 48 S 54 6, 12 48 S 54 90, 90 48';

export const CSS = `
.gk-root{--gk-font:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--gk-title-font:var(--gk-font);--gk-title-transform:none;--gk-title-spacing:normal;
--gk-backdrop:rgba(15,18,24,.75);--gk-surface:#fff;--gk-text:#1b1f24;--gk-muted:#5b6470;--gk-border:rgba(0,0,0,.12);
--gk-accent:#1d4ed8;--gk-accent-text:#fff;--gk-button-text:var(--gk-text);--gk-button-border:rgba(27,31,36,.55);--gk-ok:#16a34a;--gk-warn:#d97706;--gk-error:#dc2626;--gk-off:#9ca3af;
--gk-radius:16px;--gk-button-radius:999px;--gk-shadow:0 18px 50px rgba(0,0,0,.25);--gk-bar-background:rgba(255,255,255,.95);--gk-bar-text:#1b1f24;--gk-z:2147483000;
position:fixed;inset:0;z-index:var(--gk-z);pointer-events:none;font-family:var(--gk-font);color:var(--gk-text);line-height:1.45;-webkit-text-size-adjust:100%}
.gk-root *{box-sizing:border-box}
.gk-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));background:var(--gk-backdrop);pointer-events:auto;overflow:auto}
.gk-card{width:100%;max-width:400px;max-height:100%;overflow:auto;background:var(--gk-surface);color:var(--gk-text);border:1px solid var(--gk-border);border-radius:var(--gk-radius);box-shadow:var(--gk-shadow);padding:22px 20px 18px}
.gk-title{margin:0 0 8px;font-family:var(--gk-title-font);font-size:1.3rem;line-height:1.25;text-transform:var(--gk-title-transform);letter-spacing:var(--gk-title-spacing)}
.gk-title:focus{outline:none}
.gk-subtitle{margin:0 0 6px;font-family:var(--gk-title-font);font-size:1.05rem;line-height:1.3;text-transform:var(--gk-title-transform);letter-spacing:var(--gk-title-spacing)}
.gk-text{margin:0 0 12px;font-size:1rem}
.gk-muted{color:var(--gk-muted);font-size:.92rem}
.gk-live{font-weight:600;min-height:1.45em}
.gk-list{margin:0 0 14px;padding:0;list-style:none;display:grid;gap:8px}
.gk-list li{display:flex;gap:10px;align-items:flex-start}
.gk-icon{flex:none;width:22px;height:22px;color:var(--gk-accent)}
.gk-steps{margin:0 0 14px;padding-left:1.3em;display:grid;gap:6px}
.gk-lamps{display:flex;flex-wrap:wrap;gap:8px 16px;margin:4px 0 14px;font-size:.92rem}
.gk-lamp{display:inline-flex;align-items:center;gap:7px}
.gk-lamp::before{content:"";flex:none;width:10px;height:10px;border-radius:50%;background:var(--gk-off);box-shadow:0 0 0 2px color-mix(in srgb,var(--gk-off) 25%,transparent)}
.gk-lamp[data-state=ok]::before{background:var(--gk-ok);box-shadow:0 0 8px var(--gk-ok)}
.gk-lamp[data-state=warn]::before{background:var(--gk-warn)}
.gk-lamp[data-state=error]::before{background:var(--gk-error)}
.gk-lamp[data-state=busy]::before{background:var(--gk-warn);animation:gk-blink 1s ease-in-out infinite}
.gk-lamp-label{color:var(--gk-text);font-weight:600}
.gk-actions{display:flex;flex-direction:column;gap:12px;margin-top:8px}
.gk-btn{appearance:none;font:inherit;font-weight:600;min-height:54px;padding:12px 20px;border-radius:var(--gk-button-radius);border:1.5px solid var(--gk-button-border);background:transparent;color:var(--gk-button-text);cursor:pointer;touch-action:manipulation;text-transform:var(--gk-title-transform);letter-spacing:var(--gk-title-spacing)}
.gk-btn:active{background-color:color-mix(in srgb,var(--gk-text) 10%,transparent)}
.gk-btn--primary{background:var(--gk-accent);border-color:var(--gk-accent);color:var(--gk-accent-text)}
.gk-btn--primary:active{background-color:var(--gk-accent);filter:brightness(.88)}
.gk-btn:focus-visible,.gk-link:focus-visible,.gk-bar[role=button]:focus-visible{outline:3px solid var(--gk-accent);outline-offset:2px}
.gk-link{appearance:none;display:inline-block;min-height:44px;margin:0 0 6px;padding:10px 0;border:0;background:none;font:inherit;font-weight:600;color:var(--gk-accent);text-decoration:underline;text-underline-offset:3px;cursor:pointer;touch-action:manipulation}
.gk-spinner{width:42px;height:42px;margin:4px auto 14px;border-radius:50%;border:4px solid var(--gk-border);border-top-color:var(--gk-accent);animation:gk-spin 1s linear infinite}
.gk-figure{display:block;width:180px;height:96px;margin:4px auto 14px;position:relative}
.gk-figure svg{width:100%;height:100%;color:var(--gk-muted)}
.gk-phone{position:absolute;left:0;top:0;width:20px;height:34px;margin:-17px 0 0 -10px;offset-path:path("${EIGHT_PATH}");offset-rotate:0deg;animation:gk-eight 3.2s linear infinite}
.gk-phone::before{content:"";position:absolute;inset:0;border:2.5px solid var(--gk-accent);border-radius:5px;background:linear-gradient(var(--gk-accent),var(--gk-accent)) 50% calc(100% - 2px)/6px 2px no-repeat,var(--gk-surface);animation:gk-tilt 1.6s ease-in-out infinite alternate}
@supports not (offset-path:path("M0 0")){.gk-phone{display:none}}
.gk-divider{height:1px;background:var(--gk-border);margin:14px 0}
.gk-bar{position:absolute;left:12px;right:12px;margin-inline:auto;width:fit-content;max-width:24rem;display:flex;align-items:center;gap:10px;min-height:48px;padding:10px 16px;border-radius:min(var(--gk-button-radius),18px);background:var(--gk-bar-background);color:var(--gk-bar-text);border:1px solid var(--gk-border);box-shadow:0 6px 20px rgba(0,0,0,.18);font-size:1rem;font-weight:600;line-height:1.3;pointer-events:auto;touch-action:manipulation}
.gk-bar--top{top:max(10px,env(safe-area-inset-top))}
.gk-bar--bottom{bottom:max(10px,env(safe-area-inset-bottom))}
.gk-bar-text{min-width:0;text-wrap:balance}
.gk-bar[role=button]{cursor:pointer}
.gk-bar[role=button]:active{filter:brightness(.92)}
.gk-chevron{flex:none;width:18px;height:18px;margin-right:-4px}
.gk-enter{animation:gk-fade .15s ease-out}
@keyframes gk-fade{from{opacity:0}}
@keyframes gk-spin{to{transform:rotate(360deg)}}
@keyframes gk-blink{50%{opacity:.35}}
@keyframes gk-eight{from{offset-distance:0%}to{offset-distance:100%}}
@keyframes gk-tilt{from{transform:rotate(-22deg)}to{transform:rotate(22deg)}}
@media (prefers-reduced-motion:reduce){.gk-spinner,.gk-lamp[data-state=busy]::before,.gk-phone,.gk-phone::before,.gk-enter{animation:none}.gk-phone{offset-distance:20%}}
`;

const ICONS = {
  pin: '<svg class="gk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  compass: '<svg class="gk-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg>',
  eight: `<svg viewBox="0 0 180 96" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 5" aria-hidden="true"><path d="${EIGHT_PATH}"/></svg>`,
  chevron: '<svg class="gk-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
};

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const kebab = (key: string) => key.replace(/[A-Z]/g, m => '-' + m.toLowerCase());

/** Apply a theme to any element (also usable on your own containers). */
export function applyTheme(element: HTMLElement, theme: Partial<Theme>): void {
  for (const [key, value] of Object.entries(theme)) if (value) element.style.setProperty(`--gk-${kebab(key)}`, value);
}

/** B-010: the "requesting" card waits this long, so a quick answer does not flash past. */
const REQUESTING_DELAY_MS = 300;
/** F-031: the waiting screen's second stage (tips, optional "Continue anyway"). */
const WAITING_LONG_MS = 25000;
/** F-031: a bar stays at least this long, so messages do not flicker while walking. */
const MIN_BAR_MS = 1500;
/** F-031: hints about how to hold the phone wait this long, so a short tilt shows nothing. */
const POSE_DELAY_MS = 600;
/** F-031: the "without compass" bar says it can be tapped, then shrinks. */
const NO_COMPASS_LONG_MS = 6000;
/** F-031: how long "North is set. Tap to undo." stays. */
const UNDO_ALIGN_MS = 8000;

type ShownBar = BarId | 'aligned';
type BarAction = Guidance['barAction'] | 'undo-align';
const POSE_BARS: ReadonlySet<ShownBar | null> = new Set<ShownBar | null>(['flatter', 'hold-up', 'hold-lower']);
const COMPASS_SCREENS: ScreenId[] = ['compass-denied', 'compass-missing', 'compass-no-north'];

export function mountGeoKitUI(kit: GeoKit, options: UIOptions = {}): GeoKitUI {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID; style.textContent = CSS;
    document.head.prepend(style); // Prepended so project CSS wins on equal specificity.
  }
  const texts: FullTexts = getTexts(options.lang, options.texts);
  const root = document.createElement('div');
  root.className = 'gk-root' + (options.className ? ' ' + options.className : '');
  root.lang = options.lang ?? 'en';
  applyTheme(root, options.theme ?? {});
  (options.container ?? document.body).appendChild(root);

  const dismissed = new Set<ScreenId>();
  let forced: ScreenId | null = null;
  let lastSignature = '';
  let lastScreen: ScreenId | null | undefined;
  let ready = false;
  const quietCompass = options.compassUi === false;
  const current = (): Guidance => getGuidance(kit.getState(), { requireCompass: options.requireCompass, waitForFix: options.waitForFix, noGps: options.noGps, dismissed, forced, quietCompass });
  const t = (s: string, degrees: number | string = '?') => esc(fill(s, { app: texts.app, accuracy: current().values.accuracy ?? '?', degrees }));

  // Timing state (B-010, F-031). One timer re-renders at the next moment something is due.
  let requestingSince: number | null = null;
  let waitingSince: number | null = null;
  let poseSince: number | null = null;
  let shownBar: ShownBar | null = null;
  let shownAction: BarAction = null;
  let shownSince = 0;
  let renderedBar: ShownBar | null = null;
  let lastLive = '';
  let alignedUntil = 0;
  /** Offset before "This is north", for Undo (keeps an earlier correction). */
  let offsetBeforeAlign = 0;
  /** F-031: the calibration screen offers "This is north" once the compass has worked while it is open, and keeps it. */
  let alignOffered = false;
  let wakeAt = Infinity;
  let wakeTimer: ReturnType<typeof setTimeout> | null = null;
  const wakeIn = (ms: number) => {
    const at = Date.now() + ms;
    if (wakeTimer && at >= wakeAt) return;
    if (wakeTimer) clearTimeout(wakeTimer);
    wakeAt = at;
    wakeTimer = setTimeout(() => { wakeTimer = null; wakeAt = Infinity; render(); }, ms + 10);
  };

  const lampsHtml = (g: Guidance, withLocation = true) => {
    const lamp = (label: string, state: string | null, searching: boolean) => state === null ? '' :
      `<span class="gk-lamp" data-state="${state}">${esc(label)} <span class="gk-lamp-label">${esc(searching && state === 'busy' ? texts.lamp.searching : texts.lamp[state as keyof Texts['lamp']])}</span></span>`;
    const html = (withLocation ? lamp(texts.locationLabel, g.lamps.location, true) : '') + lamp(texts.compassLabel, g.lamps.compass, false);
    return html ? `<div class="gk-lamps" aria-live="polite">${html}</div>` : '';
  };
  const button = (label: string, action: string, primary = false) =>
    `<button type="button" class="gk-btn${primary ? ' gk-btn--primary' : ''}" data-gk-action="${action}">${esc(label)}</button>`;
  const actions = (...buttons: string[]) => buttons.some(Boolean) ? `<div class="gk-actions">${buttons.join('')}</div>` : '';
  const steps = (list: string[]) => `<ol class="gk-steps">${list.map(s => `<li>${t(s)}</li>`).join('')}</ol>`;
  const platformSteps = (kind: 'Location' | 'Compass', iosRetry = false) => {
    const d = kit.getState().device;
    const key = (d.ios && iosRetry ? 'stepsCompassIosRetry' : `steps${kind}${d.ios ? 'Ios' : d.android ? 'Android' : 'Other'}`) as keyof Texts;
    return steps(texts[key] as string[]);
  };

  /** Live feedback on the calibration screen, updated in place so the animation keeps running. */
  const calibrationFeedback = (): string => {
    const s = kit.getState();
    if (s.compass?.status !== 'ok') return '';
    const accuracy = s.direction.source === 'compass' ? s.direction.accuracy : null;
    if (s.compass.needsCalibration || (accuracy !== null && accuracy > 25)) return t(texts.calibrateUnsure);
    return accuracy !== null ? t(texts.calibrateGood, Math.max(1, Math.round(accuracy))) : '';
  };

  function screenHtml(screen: ScreenId, g: Guidance, waitingLong: boolean): string {
    const s = kit.getState();
    const card = (title: string, body: string) =>
      `<div class="gk-card" role="dialog" aria-modal="true" aria-labelledby="gk-title"><h2 class="gk-title" id="gk-title" tabindex="-1">${t(title)}</h2>${body}</div>`;
    const p = (text: string, muted = false) => text ? `<p class="gk-text${muted ? ' gk-muted' : ''}">${t(text)}</p>` : '';
    const compassLine = s.mode === 'aim' ? (s.pitchEnabled ? texts.introCompassPitch : texts.introCompassAim) : texts.introCompassMap;
    const withoutCompass = (primary = false) => options.requireCompass ? '' : button(texts.continueWithoutCompass, `dismiss:${screen}`, primary);
    const canContinue = (options.noGps ?? 'warn') === 'warn';
    const asks = s.device.mobile && (!!s.location || (!!s.compass && !quietCompass));
    switch (screen) {
      case 'intro':
        return card(texts.introTitle, p(texts.introBody)
          + `<ul class="gk-list">${s.location ? `<li>${ICONS.pin}<span>${t(texts.introLocation)}</span></li>` : ''}${s.compass && !quietCompass ? `<li>${ICONS.compass}<span>${t(compassLine)}</span></li>` : ''}</ul>`
          + p(texts.introPrivacy, true) + (asks ? p(texts.introAsk, true) : '') + actions(button(texts.introButton, 'start', true)));
      case 'compass-tap':
        return card(texts.compassTapTitle, p(texts.compassTapBody) + lampsHtml(g) + actions(button(texts.compassTapButton, 'retry-compass', true), withoutCompass()));
      case 'requesting':
        // B-010: say what is asked for: the location, or only the compass (motion access).
        // On iPhone the motion question comes first, so the compass text wins while it is asked.
        return s.location?.status === 'requesting' && (quietCompass || s.compass?.status !== 'requesting')
          ? card(texts.requestingTitle, p(texts.requestingBody) + lampsHtml(g))
          : card(texts.requestingCompassTitle ?? texts.requestingTitle, p(texts.requestingCompassBody ?? texts.requestingBody) + lampsHtml(g));
      case 'waiting':
        // F-031: the spinner says the GPS is searching; only the compass lamp adds anything.
        return card(texts.waitingTitle, '<div class="gk-spinner" aria-hidden="true"></div>' + p(waitingLong ? texts.waitingLongBody : texts.waitingBody) + lampsHtml(g, false)
          + (waitingLong && options.continueWhileWaiting ? actions(button(texts.continueAnyway, 'dismiss:waiting')) : ''));
      case 'desktop':
        return card(texts.desktopTitle, p(texts.desktopBody) + (canContinue ? actions(button(texts.continueAnyway, 'dismiss:desktop')) : ''));
      case 'no-gps':
        return card(texts.noGpsTitle, p(texts.noGpsBody) + (canContinue ? actions(button(texts.continueAnyway, 'dismiss:no-gps')) : ''));
      case 'no-compass-device':
        return card(texts.noCompassDeviceTitle, p(texts.noCompassDeviceBody));
      case 'insecure':
        return card(texts.insecureTitle, p(texts.insecureBody));
      case 'unsupported':
        return card(texts.unsupportedTitle, p(texts.unsupportedBody));
      case 'location-blocked':
        return card(texts.locationBlockedTitle, p(texts.locationBlockedBody));
      case 'location-denied':
        return card(texts.locationDeniedTitle, p(texts.locationDeniedBody) + platformSteps('Location') + actions(button(texts.tryAgain, 'retry-location', true)));
      case 'compass-denied':
        // F-026 (A4): on iPhone the browser asks only once per visit, so Try again cannot work there.
        return s.device.ios
          ? card(texts.compassDeniedTitle, p(texts.compassDeniedBodyIos) + platformSteps('Compass') + actions(withoutCompass(true)))
          : card(texts.compassDeniedTitle, p(texts.compassDeniedBody) + platformSteps('Compass') + actions(button(texts.tryAgain, 'retry-compass', true), withoutCompass()));
      case 'compass-missing':
        return card(texts.compassMissingTitle, p(texts.compassMissingBody) + platformSteps('Compass', true) + actions(button(texts.tryAgain, 'retry-compass', true), withoutCompass()));
      case 'compass-no-north':
        return card(texts.compassNoNorthTitle, p(texts.compassNoNorthBody) + platformSteps('Compass', true) + actions(button(texts.tryAgain, 'retry-compass', true), withoutCompass()));
      case 'calibrate': {
        const align = (options.offerAlignNorth ?? true) && alignOffered;
        return card(texts.calibrateTitle, `<div class="gk-figure"><span class="gk-phone"></span>${ICONS.eight}</div>` + p(texts.calibrateBody)
          + `<p class="gk-text gk-live" data-gk-live aria-live="polite">${calibrationFeedback()}</p>`
          + (align ? `<div class="gk-divider"></div><h3 class="gk-subtitle">${t(texts.alignTitle)}</h3>${p(texts.alignBody, true)}<button type="button" class="gk-link" data-gk-action="align">${esc(texts.alignButton)}</button>` : '')
          + actions(button(texts.done, 'close', true)));
      }
    }
  }

  const barText: Record<ShownBar, keyof Texts> = {
    searching: 'barSearching', weak: 'barWeak', stale: 'barStale', flatter: 'barFlatter', 'hold-up': 'barHoldUp',
    'hold-lower': 'barHoldLower', 'compass-stale': 'barCompassStale', calibrate: 'barCalibrate', course: 'barCourse', 'no-compass': 'barNoCompass',
    coarse: 'barCoarse', 'no-compass-device': 'barNoCompassDevice', aligned: 'barAligned',
  };

  /** F-031: pick the bar to show, with a short delay for pose hints and a minimum display time. */
  function pickShownBar(g: Guidance, now: number): void {
    if (g.screen) { shownBar = null; shownAction = null; poseSince = null; return; }
    // The Undo bar after "This is north" shows even with showBar: false: it is part of that action.
    let want: ShownBar | null = options.showBar === false ? null : g.bar;
    let wantAction: BarAction = g.barAction;
    if (alignedUntil > now) { want = 'aligned'; wantAction = 'undo-align'; wakeIn(alignedUntil - now); }
    if (POSE_BARS.has(want)) poseSince ??= now; else poseSince = null;
    if (want !== 'aligned' && POSE_BARS.has(want) && !POSE_BARS.has(shownBar) && now - poseSince! < POSE_DELAY_MS) {
      wakeIn(POSE_DELAY_MS - (now - poseSince!));
      want = shownBar; wantAction = shownAction;
    }
    if (want === shownBar) { shownAction = wantAction; return; }
    if (shownBar !== null && shownBar !== 'aligned' && want !== 'aligned' && now - shownSince < MIN_BAR_MS) { wakeIn(MIN_BAR_MS - (now - shownSince)); return; }
    shownBar = want; shownAction = wantAction; shownSince = now;
  }

  function render(): void {
    const g = current();
    const now = Date.now();
    // B-010: show the "requesting" card only after a short delay. Until then the screen stays
    // as it was (e.g. the intro), and nothing counts as "playable" (onReady, onScreen).
    if (g.screen === 'requesting') {
      requestingSince ??= now;
      if (now - requestingSince < REQUESTING_DELAY_MS) { wakeIn(REQUESTING_DELAY_MS - (now - requestingSince)); return; }
    } else {
      requestingSince = null;
    }
    if (g.screen === 'waiting') waitingSince ??= now; else waitingSince = null;
    const waitingLong = waitingSince !== null && now - waitingSince >= WAITING_LONG_MS;
    if (waitingSince !== null && !waitingLong) wakeIn(WAITING_LONG_MS - (now - waitingSince));
    if (g.screen === 'calibrate') alignOffered ||= kit.getState().compass?.status === 'ok'; else alignOffered = false;
    pickShownBar(g, now);
    const longNoCompass = shownBar === 'no-compass' && shownAction === 'compass' && now - shownSince < NO_COMPASS_LONG_MS;
    if (longNoCompass) wakeIn(NO_COMPASS_LONG_MS - (now - shownSince));

    // Only rebuild when something visible changed, so focus and animations are kept.
    // The calibration screen shows no lamps, and its feedback is updated in place, so the
    // figure-eight (which moves the compass between "ok" and "pose") does not rebuild it.
    const signature = JSON.stringify([g.screen, shownBar, shownAction, longNoCompass, g.screen === 'calibrate' ? 0 : g.lamps, waitingLong,
      g.screen === 'calibrate' ? alignOffered : 0,
      shownBar === 'weak' || shownBar === 'coarse' || g.screen === 'no-gps' ? g.values.accuracy : 0, kit.getState().device.ios]);
    if (signature === lastSignature) {
      const live = root.querySelector('[data-gk-live]');
      if (live) { const html = calibrationFeedback(); if (html !== lastLive) { lastLive = html; live.innerHTML = html; } }
      return;
    }
    lastSignature = signature;
    const screenChanged = g.screen !== lastScreen;
    const barChanged = shownBar !== renderedBar;
    renderedBar = shownBar;
    let html = '';
    // A new screen over the game fades in with its backdrop; between screens only the card fades.
    const fadeOverlay = screenChanged && !lastScreen;
    let screen = g.screen ? screenHtml(g.screen, g, waitingLong) : '';
    if (screenChanged && !fadeOverlay) screen = screen.replace('<div class="gk-card"', '<div class="gk-card gk-enter"');
    if (g.screen) html += `<div class="gk-overlay${fadeOverlay ? ' gk-enter' : ''}">${screen}</div>`;
    if (shownBar) {
      const action = shownAction ? ` role="button" tabindex="0" data-gk-action="${shownAction}"` : ' role="status"';
      const lamp = shownBar === 'searching' || shownBar === 'calibrate' || shownBar === 'course' ? 'busy'
        : shownBar === 'no-compass' || shownBar === 'no-compass-device' ? 'off' : shownBar === 'aligned' ? 'ok' : 'warn';
      const text = longNoCompass ? texts.barNoCompassLong : texts[barText[shownBar]] as string;
      html += `<div class="gk-bar gk-bar--${options.barPosition ?? 'top'}${barChanged ? ' gk-enter' : ''}"${action}><span class="gk-lamp" data-state="${lamp}" aria-hidden="true"></span><span class="gk-bar-text">${t(text)}</span>${shownAction ? ICONS.chevron : ''}</div>`;
    }
    // A rebuild without a screen change must not drop the keyboard focus to the page.
    const focused = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement.getAttribute('data-gk-action') : null;
    const hadFocus = !!document.activeElement && root.contains(document.activeElement);
    root.innerHTML = html;
    if (!screenChanged && hadFocus) {
      const again = (focused ? root.querySelector(`[data-gk-action="${focused}"]`) : null) ?? root.querySelector('.gk-overlay .gk-btn') ?? root.querySelector('#gk-title');
      (again as HTMLElement | null)?.focus({ preventScroll: true });
    }
    lastLive = root.querySelector('[data-gk-live]')?.innerHTML ?? '';
    if (screenChanged) {
      lastScreen = g.screen;
      if (g.screen) (root.querySelector('.gk-btn') as HTMLElement | null ?? root.querySelector('#gk-title') as HTMLElement | null)?.focus({ preventScroll: true });
      options.onScreen?.(g.screen);
      if (!g.screen && !ready && kit.getState().started) { ready = true; options.onReady?.(); }
    }
  }

  const onClick = (event: Event) => {
    const target = (event.target as HTMLElement).closest('[data-gk-action]');
    if (!target) return;
    if (event instanceof KeyboardEvent && (target.tagName === 'BUTTON' || (event.key !== 'Enter' && event.key !== ' '))) return;
    if (event instanceof KeyboardEvent) event.preventDefault();
    const action = target.getAttribute('data-gk-action')!;
    // Permission requests run synchronously here, inside the tap (required by iOS).
    // A quiet compass (F-033) asks nothing at start; where no question is needed (Android) it starts anyway.
    if (action === 'start') { if (quietCompass) { kit.retryLocation(); kit.startCompassSilently(); } else kit.start(); }
    else if (action === 'retry-location') kit.retryLocation();
    else if (action === 'retry-compass') { dismissed.delete('compass-denied'); kit.retryCompass(); }
    else if (action === 'calibrate') forced = 'calibrate';
    else if (action === 'close') forced = null;
    else if (action === 'align') {
      const before = kit.getHeadingOffset();
      if (kit.alignNorth()) { offsetBeforeAlign = before; alignedUntil = Date.now() + UNDO_ALIGN_MS; }
      forced = null;
    }
    else if (action === 'undo-align') { if (offsetBeforeAlign === 0) kit.resetAlignment(); else kit.setHeadingOffset(offsetBeforeAlign); alignedUntil = 0; }
    else if (action === 'compass') for (const screen of COMPASS_SCREENS) dismissed.delete(screen);
    else if (action.startsWith('dismiss:')) dismissed.add(action.slice(8) as ScreenId);
    render();
  };
  // The fade-in class goes once it has run, so a finished fade can never hold the layer back.
  const onAnimationEnd = (event: AnimationEvent) => { if (event.animationName === 'gk-fade') (event.target as Element).classList.remove('gk-enter'); };
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onClick);
  root.addEventListener('animationend', onAnimationEnd);
  const unsubscribe = kit.subscribe(render);
  render();

  return {
    element: root,
    showCalibration() { forced = 'calibrate'; render(); },
    show(screen) { forced = screen; lastSignature = ''; render(); },
    guidance: current,
    destroy() { if (wakeTimer) clearTimeout(wakeTimer); unsubscribe(); root.removeEventListener('click', onClick); root.removeEventListener('keydown', onClick); root.removeEventListener('animationend', onAnimationEnd); root.remove(); },
  };
}
