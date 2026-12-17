# Using geo-kit in a project

Guide for agents adding GPS and/or phone direction to one of the owner's projects. The owner is not a developer: pick the settings below from what the game needs, and explain the choice in plain words.

## 1. Ask the owner, with a recommendation

Some choices differ from project to project and belong to the owner. Before writing code, ask the questions below in one message, each with **your recommendation for this project and a one-line reason**, in plain words (the owner does not read code). Skip a question when the project's docs already answer it. Write the answers into the project's own docs (e.g. its decision log) so later agents do not ask again.

| Question to the owner | Options | Recommend when |
|---|---|---|
| How do players hold the phone? | `heading: false` / `'map'` / `'aim'` / `'aim'` + `pitch: true` | See the table in section 2. |
| Can the game be played without the compass? | `requireCompass: false` (default) / `true` | `true` only if the core of the game is pointing the phone. |
| What happens on devices without GPS (computers, Wi-Fi-only tablets)? | `noGps: 'warn'` (default) / `'block'` / `'allow'` | **warn**: outdoor games where someone may open the link on a computer first to look. **block**: games that are meaningless without walking with GPS (e.g. a ghost walk, geocaching). **allow**: games that also work at home, e.g. on a map or with a rough position. |
| Language and look | `lang`, `texts`, `theme` | Match the project's existing language and style. |

Example message to the owner (Swedish, as the owner prefers):

> Tre val för plats och kompass i det här spelet:
> 1. **Hur hålls telefonen?** Jag rekommenderar *sikta* (telefonen hålls upp), eftersom spelaren letar spöken genom att peka.
> 2. **Måste kompassen fungera?** Jag rekommenderar *nej*: spelet kan visa avstånd även utan riktning.
> 3. **Datorer och surfplattor utan GPS?** Jag rekommenderar *blockera*, eftersom spelet bara fungerar när man går runt ute.
> Säg till om något ska vara annorlunda.

## 2. Choose the settings

| The game needs… | Setting |
|---|---|
| Only where the player is | `heading: false` |
| A map or arrow that turns with the player, phone held flat or tilted | `heading: 'map'` |
| The player points the phone at things (a gadget, a "radar", finding a target by pointing) | `heading: 'aim'` |
| Pointing at the sky or the ground (stars, things above/below) | `heading: 'aim', pitch: true` |
| The game cannot be played without the compass | UI option `requireCompass: true` (otherwise players can continue without it) |

Never mix modes or switch between them while playing: that is what made blaster's needle jump.

A project takes only the features it needs: section 9 lists every feature, its default and how to leave it out.

How geo-kit spots a device without GPS: a computer is recognised directly; on phones and tablets, every position staying coarser than 200 m for 30 s counts (a phone's GPS can start coarse for a while). With `'warn'` the player sees an explanation once and can continue; with `'block'` there is no way past it; with `'allow'` only a small status note shows the rough accuracy. Computers never get phone troubleshooting steps for the missing compass.

## 3. Add it to the project

**Projects with npm (Vite, React…).** Use a tag so the project never changes by surprise:

```sh
npm install github:BadBagel47/geo-kit#v0.10.0
```

```js
import { GeoKit, mountGeoKitUI } from 'geo-kit';
```

**Projects without a build step** (plain HTML/JS):

```js
import { GeoKit, mountGeoKitUI } from 'https://cdn.jsdelivr.net/gh/BadBagel47/geo-kit@v0.10.0/dist/index.js';
```

**Projects that must not load code from another site** (a strict Content Security Policy, an app that works offline): keep a copy of geo-kit in the project. From a geo-kit checkout at the wanted tag:

```sh
node scripts/vendor.mjs ../my-project/vendor/geo-kit
```

```js
import { GeoKit, mountGeoKitUI } from './vendor/geo-kit/index.js';
```

The copy holds the files of `dist/` that a browser loads, a `VERSION` file and a README listing every file: a service worker that works offline must list them all (they import each other). geo-kit makes no network requests, and `mountGeoKitUI` adds its styles in a `<style>` element, so a policy needs `style-src 'unsafe-inline'` only if the project uses the ready-made screens.

The page must be served over `https://` (or `localhost`) for sensors to work.

**Updates (D-016).** Each release has a section in [CHANGELOG.md](../CHANGELOG.md), which is also its release note, saying whether it is a bug fix (safe to take), a new feature (the project's code keeps working) or a breaking change (with a short guide). Pin a tag and update on purpose:

- **Bug fixes as automatic proposals:** copy [`templates/update-geo-kit.yml`](../templates/update-geo-kit.yml) to the project's `.github/workflows/` and set the values at its top (`VENDOR_DIR`, the project's test command). Once a day it looks for a newer bug fix of the same version line that has been out for three days, copies it onto a branch `geo-kit/vX.Y.Z`, runs the project's tests and opens an issue with the result. It never pushes to the main branch; the owner or an agent merges the branch. A new feature version is announced once with an issue and prepared by starting the workflow by hand. It is written for projects with their own copy; a project that pins the CDN or npm tag changes the tag in a normal run instead.
- **Fixes are made in geo-kit first**, with a test that shows the problem, never in a project's copy (the workflow warns when the copy was edited). A quick workaround in a project is recorded in its backlog and removed when the fix arrives.
- **Tell geo-kit:** a project that starts using geo-kit is added to the list in geo-kit's HANDOFF.md (*Projects that use geo-kit*) with its version, through geo-kit's backlog or the owner.

## 4. Minimal example

```js
const kit = new GeoKit({ heading: 'aim' });           // one GeoKit per page
const ui = mountGeoKitUI(kit, {
  lang: 'en',                                         // or 'sv'
  noGps: 'block',                                     // the owner's choice, see section 1
  texts: { app: 'Ghost Hunt', introBody: 'Find the ghosts around the park. The game uses:' },
  theme: { accent: '#7a2e1d', font: 'Georgia, serif' },
  onReady: () => startGame(),
});

kit.subscribe(() => {
  const { location, direction } = kit.getState();
  // location.fix: { lat, lon, accuracy, timestamp, speed, course }
  // direction.heading: degrees from north, or null. direction.pitch: up/down (aim + pitch only)
});
```

The UI takes care of the start screen (permissions are requested inside the player's tap, as iOS requires), waiting for GPS, blocked permissions with steps for iPhone/Android, missing compass, and a small status bar while playing ("Hold the phone up", "Weak GPS"…). Open the calibration screen from a game button with `ui.showCalibration()`.

### React

Create the kit once, outside components (one per page), and read it with `useSyncExternalStore`:

```js
const kit = new GeoKit({ heading: 'map' });
mountGeoKitUI(kit, { lang: 'sv' });

function useGeo() {
  return useSyncExternalStore(kit.subscribe, kit.getState);
}
```

## 5. Match the project's look

Three levels, from least to most work:

1. **Theme values:** `theme: { … }` or a preset: `themes.light`, `themes.dark`, `themes.terminal`, `themes.parchment` (spread and change: `{ ...themes.dark, accent: '#f0c' }`). Keys: `font, titleFont, titleTransform, titleSpacing, backdrop, surface, text, muted, border, accent, accentText, buttonText, buttonBorder, ok, warn, error, off, radius, buttonRadius, shadow, barBackground, barText, z`.
2. **CSS:** the same values are CSS variables (`--gk-accent`, `--gk-surface`, …) on `.gk-root`, and every part has a `gk-` class (`.gk-card`, `.gk-title`, `.gk-subtitle`, `.gk-btn--primary`, `.gk-link`, `.gk-bar`, `.gk-bar-text`, `.gk-lamp`, `.gk-phone` for the figure on the calibration screen…). New screens and bars fade in over 150 ms with `.gk-enter` (not with reduced motion). Pass `className` to scope project CSS. Project CSS wins over the built-in styles.
3. **Fully custom screens** (e.g. blaster's device look): skip `mountGeoKitUI`. Call `getGuidance(kit.getState(), options)` to get which screen or status message to show and `getTexts(lang, overrides)` for the wording, then draw it yourself. Call `kit.start()` directly in your button's click handler. A tappable bar has `barAction`: `'calibrate'` opens calibration; `'compass'` (since 0.11.0) shows the compass screen again: remove `compass-denied`, `compass-missing` and `compass-no-north` from the `dismissed` set you pass. Replace placeholders with `fill()`, which also handles `{App}`.

All texts can be replaced through `texts`. Write `introBody` for the specific game. `introPrivacy` is empty by default: only fill it in with something the project really guarantees. The default name in the texts is neutral, "this app" / "appen" (since 0.11.0): set `app` to the game's or app's name. Texts can use `{app}`, and `{App}` with a capital first letter at the start of a sentence; `fill()` makes `{App}` from `app` by itself.

## 6. Useful helpers

- `distanceMeters(a, b)`, `bearingDegrees(a, b)`, `relativeBearing(heading, bearing)` (0 = straight ahead, + right, − left).
- `ZoneMonitor` for "has the player arrived?": enters after 3 fixes inside the radius within 3 s, leaves only after 2 s beyond the exit radius, ignores inaccurate or old fixes. Defaults 15 m / 35 m.
- `isFresh(fix, maxAgeMs)` before trusting a position.
- **Pointing at a target direction (F-024)**, e.g. something in the sky, a treetop or a compass direction. Use `heading: 'aim', pitch: true` for targets above or below the horizon.
  - `aimOffset(direction, target)` says how far the phone points from the target: `direction` is `kit.getState().direction`, `target` is `{ heading, pitch }` in degrees (leave `pitch` out to aim by compass direction only). It returns `{ right, up, angle }`, or null without a heading and when the target has a height but the direction has none (pitch off, or the GPS course), since a sky target cannot be found by compass direction alone: `right` is the degrees to turn (+ right, − left, the short way across north), `up` the degrees to tilt (+ higher, − lower; null without pitch), and `angle` the real angle between the two directions. Use `angle` for "how close": near straight up `right` can be large although the phone is almost on the target.
  - `AimMonitor` for "is the player pointing at it?", like `ZoneMonitor` for directions: `new AimMonitor({ target, tolerance, holdMs, exitMargin })`, then `monitor.update(aimableDirection(kit.getState()), performance.now())` on every change **and on a timer of at most a quarter of `holdMs`** (geo-kit sends no change while the reading is steady) gives `{ onTarget, entered, exited, angle, right, up }`. On target when the angle has stayed within `tolerance` (default 5°) for `holdMs` (default 1000); it is left only beyond `tolerance + exitMargin` (default 3°, so 8°), so noise at the edge does not flicker, or when the heading is lost. `aimableDirection(state)` passes only a live compass reading: null while the compass is stale, the pose is unusable (the heading shown is then only held) or the direction is the GPS course, so a frozen or borrowed heading never finds the target. Updates further apart than `maxGapMs` (default the larger of 500 ms and `holdMs`), or a clock going back, restart the hold. The defaults are the owner's decision of 2026-12-09; each project can change them.
  - An arrow that guides the player rotates with the heading, so use `continuousAngle()` for it. The test page's "Sky target" panel is an example.
- **Adaptive smoothing (F-024)**: `new GeoKit({ heading: 'aim', pitch: true, smoothing: 'adaptive' })`. Off by default (`'fixed'`, the `smoothingMs` time constant, 150 ms). In adaptive mode the direction is smoothed heavily (900 ms) while the new reading is within 0.6° of the shown direction (sensor noise while the phone is held still) and lightly (110 ms) when it is 5° or more away (a real turn), sliding between the two; `smoothingMs` is then not used. From noxari (its B-023). In unit tests with modelled noise of ±1.5° or less the shown direction wavers about half as much as with fixed smoothing; with larger noise (±3°) it gives no gain. Trade-off: after a turn the last fraction of a degree settles over about a second. Untested on real phones; compare the two on the test page (Setup → Smoothing) before a game relies on it.
- `accuracyCone(kit.getState().direction)` for an accuracy cone around the heading, like map apps (F-022): `{ from, to, halfAngle }` in degrees, or null. `direction.accuracy` is ± degrees, `direction.accuracySource` says whether the phone reported it (iPhone) or geo-kit estimated it from how much the heading wavers (Android; never below 10°, and it cannot see a compass that is steadily wrong, e.g. near a magnet). The widest value (90°) while the compass is stale. Check it in the project's field test before game rules rely on it.
- `continuousAngle(previous, next)` whenever something on screen rotates with the heading (needle, map, arrow), especially with CSS transitions or animations. Without it, crossing north (359° → 1°) makes the element spin almost a full turn.
- `kit.alignNorth()`, `kit.setHeadingOffset(deg)`, `kit.resetAlignment()` for manual corrections.
- **The compass as a quiet extra (F-033).** When the heading is only an extra (a direction cone on a position dot, not the point of the game), mount the screens with `mountGeoKitUI(kit, { compassUi: false })`: the compass still runs and `direction.heading` is filled, but no compass screens, bars or lamp are shown, the intro does not mention the compass, its start button starts only the GPS, and the GPS bars show as usual. On Android the compass starts by itself at the start tap (no question is needed there). On iPhone, call `kit.startCompass()` inside your own tap (iPhone asks for motion access only then, on every page load); a refusal shows only as `getState().compass.status === 'denied'`, so show your own hint if the cone matters. `requireCompass` has no effect with `compassUi: false`. With your own screens, pass `quietCompass: true` to `getGuidance()`, and call `kit.startCompassSilently()` to start the compass where no question is needed.
- **Resting the GPS to save battery (F-034).** The GPS is the largest battery drain. `kit.standby()` stops it: the last position stays in `getState().location.fix` with its time (`fix.timestamp`, so you can draw it as older), the status is `'standby'`, and no lost-GPS message or waiting screen appears. `kit.wake()` starts it again (`'searching'` until a fresh fix; the old one stays meanwhile). `standby()` called before the GPS has started makes it begin resting (it asks for nothing until `wake()`). Standby rests only the GPS; the compass keeps running while it is on. Wake it when the position matters (a search, the player pressing "show my position", a trip or a round in progress) and rest it a while after. Two options do it by themselves, both off by default so games that need a running GPS are unchanged: `location: { standbyWhenHidden: true }` rests it while the page is hidden and wakes it when the page shows if it was awake, and `location: { idleStandbyMs: 180000 }` rests it when `wake()` (or start) has not been called for that long, but never while the browser may still be asking and never before the first position. With `standbyWhenHidden`, a GPS started while the page is hidden (a background tab) rests until the page shows.
- **The permission card (B-010).** "Getting your location" shows only while the browser may still ask, and only after 300 ms, so it does not flash past when location is already allowed.
- **True north is automatic** (`trueNorth: true`, default): compass headings are corrected with the World Magnetic Model (WMM2025) at the player's position, so they match maps and `bearingDegrees()`. In Uppsala the correction is about +7.7° (2026). Until the first GPS position arrives the heading is magnetic; `direction.north` tells which (`'true'` or `'magnetic'`). Turn it off with `trueNorth: false` only if the game really wants magnetic north. `magneticDeclination(lat, lon)` is exported too. The model is valid until 2030; then the coefficients in `src/wmm.ts` need replacing with WMM2030.
- `kit.downloadReport()` for bug reports from the field (no coordinates included). Give the game a hidden or settings-menu button for it. The report keeps every sensor reading for the last seconds, about one reading per second for the last ten minutes, and every state change, so it still shows how a problem began when it is downloaded minutes later. It also records how far the phone's two orientation streams are apart (`relOffset`); a value that changes while the phone is still means the sensors disagree. Diagnostics never change the reported heading. From 0.5.0 (F-019) it also keeps every reading from just before and after notable moments (the compass going stale or missing, a bad pose, a sudden heading change of 15° or more): `windows`, the first one and the two newest. `kit.markProblem(note)` keeps one for a moment the player marks, e.g. from a "something looks wrong" button next to the report button.
- **Suspected uncalibrated compass on Android (F-023, measured only).** Android browsers give web pages no calibration status (iPhone does; that is `compass.needsCalibration` and the bar "Compass unsure. Tap to calibrate."). With diagnostics on, geo-kit judges it from two signals while the phone is still (the relative gyro stream moves less than 3° over 5 s): the stream offset moves more than 10° (`'offset-drift'`: the compass moves under a steady gyro), or the estimated heading accuracy stays at ±30° or more (`'wide-accuracy'`). `kit.getDiagnostics().calibrationSuspect` is `{ since, reason }` or null; the report has it as the trace column `calSuspect`, as `calibrationSuspect` in the transitions, and as a frozen window when it starts. Signal 1 compares the newest second with the window's oldest second and with the first second of the still period, so a slow drift is caught too, and a lasting step stays suspected while the phone stays still; the still period ends when the phone moves (or the gyro creeps) more than 3°. It measures a *change* while still, not the error itself, so "not suspected" does not mean the compass is right (a steadily wrong compass, e.g. next to a magnet from the start, is not seen). A compass that wanders ±5° or more over several seconds while the phone is still is counted too. Held in a hand, the phone may sway more than 3° and then never counts as still. It ends 5 s after the last signal, when the page is hidden, on the sensor fallback and when the compass goes stale; a frozen window is kept at most once every two minutes. **Nothing is shown to players, `needsCalibration` is not set and the heading is not changed**: how often it fires falsely is checked in the field test first (phase 2 comes after that). Do not build game rules on it yet. It needs the phone's relative orientation stream, and it is not measured on iPhone or with `diagnostics: false`.

## 7. Location and privacy

geo-kit itself keeps positions in the browser: it never sends them anywhere and its diagnostic reports contain no coordinates. The game can still create obligations. Flag these to the owner (per the global agent rules on laws and regulations), with a recommendation:

- **The game sends or saves positions** (a server, a database, high scores with places, analytics, shared multiplayer positions): a player's location is personal data under the GDPR. The game then needs a short privacy notice (what is collected, why, for how long, who gets it) and must not collect more than it needs. Point to the notice from the start screen with `texts.introPrivacy`, e.g. "We save your route for 24 hours to show your score. Read more: example.com/privacy".
- **Positions only stay in the player's browser** (the usual case): no data reaches the owner. A friendly line in `introPrivacy` such as "Your position stays on your phone." is still good practice, but only write it if it is true for the whole game.
- **Storage in the browser** (localStorage, cookies): storage that is needed for something the player asked for (e.g. saving their progress) is generally allowed without consent; storage for analytics or ads needs consent (Swedish Electronic Communications Act, chapter 9, section 28).
- **Children as players**: be extra careful with any location data that leaves the device.

This is not legal advice. Official guidance: https://www.imy.se/ (data protection) and https://www.pts.se/ (cookies and storage). Record the owner's decision in the project's HANDOFF.md.

## 8. Before you finish

- Test on the project's own pages, and ask the owner to try it outdoors on a phone.
- Game coordinates (targets, caches, routes) in client code are project-sensitive information under the shared rules. geo-kit does not protect them; flag them and let the owner choose the protection.
- Try your settings first on the test page: https://geo-kit.trythis.one/demo/

## 9. Choose the features

The rule (owner's decision 2026-12-09, D-017): **a project takes only the features it needs.**

- Every feature can be left out with an option.
- New features that show something to players are off until the project turns them on, so an update never puts something new on the players' screens by itself.
- Screens and helpers are only loaded if the project imports them: geo-kit is ES modules with `sideEffects: false`, so a bundler (Vite, Rollup…) drops what is not imported. Without a build step the browser fetches the files that `index.js` imports, but code that is not called does nothing.
- There are no separate builds per project.

`GeoKit` options go to `new GeoKit({ … })`, UI options to `mountGeoKitUI(kit, { … })`.

| Feature | What it does | Default | How to leave it out |
|---|---|---|---|
| Location (GPS) | Position, accuracy, weak/stale detection | On | `location: false` |
| GPS standby (F-034) | Rest the GPS to save battery, keeping the last fix | Only when the project calls `kit.standby()` | Do not call it |
| Automatic GPS standby (F-034) | Rest the GPS while the page is hidden, or after a time without `wake()` | Off | Leave `standbyWhenHidden` / `idleStandbyMs` out |
| Automatic start | Starts on load when location is already allowed | On | `autoStart: false` |
| Phone direction (compass) | Heading in `'map'` or `'aim'` mode | Off | Leave `heading` out (or `heading: false`) |
| Up/down (pitch) | In aim mode, how far up or down the phone points | Off | Leave `pitch` out |
| True north | Corrects the compass with the World Magnetic Model at the player's position | On | `trueNorth: false` |
| GPS course as a stand-in | The direction of travel when the compass is not available | On in `'map'` mode, off in `'aim'` | `courseFallback: false` |
| Smoothing | Light smoothing of the direction (150 ms) | On | `smoothingMs: 0` |
| Adaptive smoothing (F-024) | Steadier when held still, quick when turning | Off | Leave `smoothing` out (turn on with `smoothing: 'adaptive'`) |
| Diagnostics and report | The log behind `exportReport()` / `downloadReport()`, the session trace and the comparison of the two orientation streams | On (never coordinates, nothing sent, nothing shown) | `diagnostics: false` |
| Frozen windows, `markProblem()` | Dense readings kept around notable moments | On, part of diagnostics | `diagnostics: false`; `markProblem()` does nothing unless the game calls it |
| Calibration suspicion (F-023) | Measures a suspected uncalibrated compass on Android for the report; shows nothing | On, part of diagnostics | `diagnostics: false` |
| Heading accuracy (F-022) | `direction.accuracy` (± degrees) and `direction.accuracySource` | Always computed, shows nothing | Do not read it |
| `accuracyCone()` | The cone to draw around a heading | Not loaded | Do not import it |
| Ready-made screens | Start, waiting, blocked permissions, missing compass, calibration | Not loaded | Do not import `mountGeoKitUI`; draw your own with `getGuidance()` and `getTexts()` (section 5) |
| Status bar | The small bar while playing ("Hold the phone up", "Weak GPS", iPhone's "Compass unsure") | On with the ready-made screens | UI option `showBar: false` |
| Waiting for the first position | Keeps the "finding your position" screen until the first fix | On | UI option `waitForFix: false` |
| "This is north" | The manual alignment on the calibration screen: a small link, then a bar with Undo for 8 s | On when the compass is used | UI option `offerAlignNorth: false` |
| "Continue anyway" while waiting (F-031) | After about 25 s without a position the waiting screen shows tips; this adds a button to go on without one | Off (tips always) | UI option `continueWhileWaiting: true` turns it on |
| Required compass | No way to continue without a compass | Off | Leave `requireCompass` out |
| Compass screens and bars (F-033) | Asking for the compass, its problems, pose hints, calibration bar, the compass lamp | On when the compass is used | UI option `compassUi: false` (the compass still runs; start it with `kit.startCompass()`) |
| Devices without GPS | Warning screen on computers and Wi-Fi tablets | `noGps: 'warn'` | UI option `noGps: 'allow'` (only a small status note), or `'block'` |
| `ZoneMonitor` | "Has the player arrived?" | Not loaded | Do not import it |
| `aimOffset()`, `aimableDirection()`, `AimMonitor` (F-024) | How far from a target direction the phone points, and "on target" | Not loaded | Do not import them |
| Distance, bearing, `continuousAngle()`, `isFresh()` | Small helpers | Not loaded | Do not import them |
| Texts in English and Swedish | The wording of the ready-made screens | English | `lang`, and `texts` to replace any of them |
| Map gestures (F-035) | Google Maps zoom on the project's own Leaflet or MapLibre map | Not loaded | Do not import `geo-kit/map`, or `gestures: false` |
| Map buttons (F-036) | Zoom in and out buttons on the project's own map | Not loaded | Do not import `geo-kit/map`, or `buttons: false` |
| Remembered map zoom (F-037) | The map comes back at its last zoom | On with `geo-kit/map` | `remember: false` |
| Remembered map place (F-037) | The map comes back at its last place | Off | Leave `remember.center` out |
| "My position" button (F-038) | Moves the map to the player, keeping the zoom | Off | Leave `myPosition` out |

For agents changing geo-kit: a new feature follows the same rule. It gets an option or its own export, it is off by default when players would see it, it gets a row here, and its default must not change what existing projects show.

## 10. Map gestures and buttons (optional)

For a project that shows its own map with Leaflet or MapLibre (geo-kit draws no map). A separate part: import it only where it is used, and choose it or your own solution (owner's decision 2026-12-13).

```js
import { attachMapControls } from 'geo-kit/map';                 // npm
// import { attachMapControls } from './vendor/geo-kit/map.js';  // own copy
const controls = attachMapControls(map, {
  lang: 'sv',                                   // labels; or labels: { zoomIn, zoomOut, group, myPosition, searching, unavailable }
  onTap: ({ point, latlng }) => pickPlace(latlng), // a single tap, once a double tap is ruled out
});
// controls.destroy() removes it all and gives the map back its own double-tap zoom and buttons.
```

- **Gestures (F-035)**, as in Google Maps: double tap zooms in one step around the finger; double tap, hold and swipe zooms with one hand (down = in, up = out), stepless while the finger moves (Leaflet keeps its tiles on screen, as in its own pinch) and, on Leaflet, snapped to a whole level when it lifts (MapLibre stays where the finger left it); a two-finger tap zooms out; a mouse double click zooms in (Shift = out). Pinching stays with the map library. geo-kit takes over the library's own double-tap zoom (Leaflet `doubleClickZoom`, MapLibre `doubleClickZoom` and its tap-and-drag zoom) while attached. The model is vilse's F-041.
- **A single tap**: use `onTap` instead of the library's `click` event when a tap picks something, because `click` also fires for the first tap of a double tap. `onTap` comes about 250 ms after the tap (`tapWaitMs`, never shorter; 400 ms for a mouse click, since mouse double clicks are slower), and never for a double tap, a drag, or just after a gesture.
- **Things inside the map**: taps on controls, popups, buttons, links and form fields inside the map container (and anything with `data-gk-map-ignore`) are never gestures or `onTap`. Markers and other clickable shapes (and anything with `data-gk-map-no-tap`) keep their own click: no `onTap` for them, but a double tap on them still zooms.
- **Panning** that the project turned off stays off: a gesture gives it back exactly as it found it. Attach once per map, and call `destroy()` before `map.remove()`.
- **Buttons (F-036)**: zoom in and out, bottom right by default (`position`: `'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'`), 48 px, with a pressed state, keyboard focus ring and labels for screen readers; they turn grey at the map's min and max zoom. Leaflet's own zoom buttons are hidden while they show (`hideLibraryZoomButtons: false` keeps them). `buttons: false` for gestures only, `gestures: false` for buttons only.
- **Look**: CSS variables `--gk-map-*` (size, background, foreground, border, pressed, focus, radius, shadow, gap, inset, inset-bottom, z), set with `theme: { background: '#161a20', foreground: '#eef1f5' }`, on any ancestor (e.g. `:root`), or with the project's own CSS on `.gk-map-controls` and `.gk-map-btn` (project CSS wins). The buttons also carry the shared base design's classes `.tt-map-controls` / `.tt-map-btn` and read its variables `--tt-map-btn-*` and `--tt-map-offset` (trythis-design F-005, preliminary names) when geo-kit's own are not set. The defaults match geo-kit's screens; when the shared base design (trythis-design) has map buttons, its look becomes the default (owner's decision 2026-12-13).
- **Remembered view (F-037)**: by default the map comes back at the zoom it had last time in this browser; the place too only with `remember: { zoom: true, center: true }`; `remember: false` remembers nothing. Kept in `localStorage` under one key per page path and map element id (`storageKey` to choose it; pages that differ only by query string or hash, or maps without an id, share a key unless you give one). It is never applied before the map has its first view, nothing is stored before then, and blocked storage (sandboxed frames, blocked cookies) just means nothing is remembered. With `remember: false` a value kept earlier under the default key is removed, and a place kept earlier is dropped when `center` is off. Attach after setting the map's first view: what is remembered wins. **Privacy**: this is storage on the visitor's device. A zoom level is a display preference with no personal data; a remembered place can show where someone has been, which is why it is off by default. Mention the storage in the project's privacy text (the Swedish rule on storing information on a device, Electronic Communications Act ch. 9 s. 28, and GDPR for a place; see PTS and IMY, and get legal advice when unsure).
- **"My position" button (F-038)**: `myPosition: kit` (a GeoKit) or `myPosition: () => ({ lat, lng })` adds a button above the zoom buttons that moves the map to the player's position and never changes the zoom. With no position yet (or a resting GPS) it starts or wakes the GPS, shows "Söker din position…" / "Finding your position…" and moves when the first position comes (gives up after `positionTimeoutMs`, 30 s). When no position can come (location denied or blocked, an insecure page, no GPS in the source) it stops at once, says "Din position är inte tillgänglig" / "Your position is not available" and calls `onPositionUnavailable(reason)`, so the project can show geo-kit's location screen. With a GeoKit that has not started, the press starts it (inside the tap, so the browser may ask); a GPS rested with `standby()` is woken. The GPS keeps running afterwards: rest it again with `kit.standby()` when the project no longer needs it (F-034). The button is part of the buttons, so `buttons: false` has none. Drawing the position dot stays the project's own.
- **Another library**: pass `adapter` (the `MapAdapter` type lists the few calls needed; `getCenter`, `setView`, `panTo`, `onMoveEnd` and `whenReady` are optional, and without them there is no remembered view or position button).
- The test page has a map page for trying it: https://geo-kit.trythis.one/demo/map.html (Leaflet or MapLibre).
