# Changelog

What changed in each geo-kit release, and who it affects (D-016). Each release says what kind it is:

- **Bug fix** (0.6.0 → 0.6.1): safe to take; nothing changes for the project. Projects with an update proposal workflow get it automatically.
- **New feature** (0.5 → 0.6): the project's code keeps working; new options or values can be used.
- **Breaking change**: the project must adapt; the entry has a short guide.

The release workflow uses the section of a version as its release note, so write it before raising the version.

## v0.12.0 – 2026-12-19

New feature (old code keeps working). One change players see: shorter status bar texts that fit on one line, proposed by vilse (F-039). Projects that override these texts keep theirs.

- Weak GPS: "Position uncertain (±12 m)" / "Osäker position (±12 m)" (was "Weak GPS (±12 m). Move to an open spot." / "Svag GPS (±12 m). Gå till en öppen plats.").
- Lost GPS: "Searching for GPS again…" / "Söker GPS igen…".
- Rough position only: "Approximate position (±900 m)" / "Ungefärlig position (±900 m)" (no longer claims the device has no GPS, which is not always true).

## v0.11.0 – 2026-12-17

New feature, with changes players see on the ready-made screens. Projects that override texts keep their texts. One small breaking change for projects that draw their own screens with `getGuidance()` (see `barAction` below); projects that style the screens with their own CSS should check the CSS point. Reviewed by Fable before release.

- Clearer screens (F-026, from the design review of 2026-12-09): a larger status bar that uses the screen's width and shows when it can be tapped; bigger buttons (54 px) with more space and a pressed state; stronger contrast in sunlight (darker blue, visible borders on secondary buttons, status words in full text colour, darker backdrop, lamp colours for the parchment and dark looks, new theme value `buttonBorder`); no focus box on titles; the intro says the phone may ask for permission (on phones).
- New default wording in English and Swedish: neutral names ("this app" / "appen", "Continue without compass" / "Fortsätt utan kompass", "Without compass." / "Utan kompass."), "not allowed" instead of "blocked", "Weak GPS (±12 m). Move to an open spot." / "Gå till en öppen plats.", and more natural Swedish. A number and its unit no longer split across lines. Texts can use `{App}`: the built-in name with a capital first letter ("This app", "Appen"); a project's own name is kept as written. Own screens that replace placeholders themselves should use `fill()` or also replace `{App}`. Custom languages without the new texts keep working: the new keys fall back to English (`FullTexts` is the type with every key).
- iPhone: when motion access was refused, the screen no longer offers a Try again that cannot work; it explains how to reload, with "Continue without compass" as the button. Own iPhone steps for "no compass signal" and "cannot find north".
- Polish (F-031): after 25 s without a position the waiting screen gives tips (the new UI option `continueWhileWaiting: true` also offers "Continue anyway"; off by default); the calibration screen has a moving phone and says live whether the compass looks good; "This is north" is a small link followed by an Undo bar that restores the earlier correction (also shown with `showBar: false`; new `kit.getHeadingOffset()`); the "Without compass" bar can be tapped to see the compass help again and gets shorter after a few seconds; screens fade in, bars stay at least 1.5 s and hints about holding the phone wait 0.6 s so they do not flicker.
- **Breaking for own screens** (`getGuidance()`): `barAction` can now be `'compass'`: the "without compass" bar leads back to the compass screen (remove `compass-denied`, `compass-missing` and `compass-no-north` from your `dismissed` set). Code that opens calibration for any non-null `barAction` must check for `'calibrate'`. The location lamp's busy word has its own text, `lamp.searching`.
- CSS: the calibration figure's class `.gk-dot` is now `.gk-phone`; `.gk-bar` is centred without `transform`; secondary buttons take their border from `--gk-button-border` (theme `buttonBorder`), not `--gk-border`; new classes `.gk-subtitle`, `.gk-link`, `.gk-bar-text`, `.gk-enter`.

## v0.10.0 – 2026-12-13

New feature. One change in behaviour for projects that use `geo-kit/map`: the map now comes back at its last zoom by default (`remember: false` turns it off). The remembered zoom wins over a first view the project computes (fit to content, a zoom from a link, MapLibre's `hash`); such projects turn it off. Pages that differ only by query string or hash share one remembered view unless the project gives `storageKey`. Custom `MapAdapter`s from 0.9.0 keep working (the new members are optional).

- The map remembers its zoom between visits in the browser, by default; the place only when the project turns it on (`remember: { center: true }`) (F-037).
- A "my position" button (`myPosition: kit` or a function) that moves the map to the player without changing the zoom, and starts or wakes the GPS when there is no position yet (F-038).

## v0.9.0 – 2026-12-13

New feature (old code keeps working). Nothing changes for projects that do not import the new part.

- Map gestures and buttons for a project's own Leaflet or MapLibre map, as a separate optional part `geo-kit/map` (`dist/map.js`): `attachMapControls(map, options)` gives Google Maps zoom (double tap; double tap, hold and swipe; two-finger tap; mouse double click), a single-tap callback that waits until a double tap is ruled out (F-035, from vilse F-041), and zoom in and out buttons in a replaceable look that also follows the shared base design's map-button variables when they exist (F-036). Reviewed by Fable before release.

## v0.8.0 – 2026-12-12

New feature (old code keeps working). One change players see: the permission card's wording.

- The card while the browser asks for permission no longer flashes past when location is already allowed, and shows only after 300 ms (B-010). Its wording is softer: "Getting your location" / "If your browser asks for your location, tap Allow." (Swedish "Hämtar din plats"), and its own text when only the compass is asked for ("Turning on the compass"). Projects that overrode `requestingTitle` / `requestingBody` keep their texts.
- A quiet compass (F-033): the UI option `compassUi: false` keeps the compass running for the project's own use but shows no compass screens, bars or lamp, and the GPS bars as usual; `kit.startCompass()` starts the compass from the project's own tap; `getGuidance(state, { quietCompass: true })` for own screens.
- GPS standby to save battery (F-034): `kit.standby()` and `kit.wake()`, the status `'standby'` (the last fix is kept with its time, no lost-GPS message), and the location options `standbyWhenHidden` and `idleStandbyMs` (both off by default).
- `kit.startCompassSilently()` starts the compass where no question is needed (Android).
- For TypeScript projects: `LocationStatus` has the new value `'standby'` (it appears only when standby is used), and `Texts` has two new optional keys (`requestingCompassTitle`, `requestingCompassBody`).

## v0.7.0 – 2026-12-09

New feature (old code keeps working).

- Pointing at a target direction, e.g. in the sky or on the ground (F-024): `aimOffset(direction, target)` gives how far the phone points from it (`right`, `up` and the real `angle` between them), and `AimMonitor` says when the player is on target: within 5° for 1 second by default, left only beyond 8° so it does not flicker; all three values can be changed per project. Feed it `aimableDirection(kit.getState())`, so only live compass readings count.
- Adaptive smoothing as an option (F-024): `smoothing: 'adaptive'` is steadier while the phone is held still and quick when it turns (from noxari). Off by default, so directions behave as before.
- Suspected uncalibrated compass on Android, measured only (F-023): `kit.getDiagnostics().calibrationSuspect` (`{ since, reason }` or null), in the report's trace (`calSuspect`), transitions and frozen windows. Nothing is shown to players, `needsCalibration` and the heading are unchanged; not measured with `diagnostics: false` or on iPhone.
- Projects choose their features (D-017): the rule and a table of every feature, its default and how to leave it out, in docs/INTEGRATION.md section 9.
- Test page: a "Sky target" panel with a guiding arrow, a "Smoothing" choice, a "Calibration suspect" row and a "Compass disturbance" slider for simulated sensors; field test GK-9 and the new values in the Playtest summary.

## v0.6.0 – 2026-12-08

New feature (old code keeps working).

- Heading accuracy for an accuracy cone (F-022): `direction.accuracy` (± degrees) with `direction.accuracySource` (`'reported'` on iPhone, `'estimated'` on Android, from how much the heading wavers), and `accuracyCone(direction)` for drawing it. The estimate is never narrower than 10°. Shown as a cone on the test page.
- Projects that must not load code from a CDN can take a copy with `scripts/vendor.mjs`, and get bug-fix updates as proposals with `templates/update-geo-kit.yml` (D-016, docs/INTEGRATION.md section 3).

## v0.5.0 – 2026-12-07

New feature (old code keeps working).

- The diagnostic report keeps the dense readings around notable moments (report version 3, `windows`), and `kit.markProblem(note)` keeps one for a moment the player marks (F-019).
- A regression test guards that the heading never follows the drifting gyro stream (F-020).
- The test page has network-kit's Playtest panel with the field test list (F-017); test page only.

## v0.4.0 – 2026-11-14

New feature (old code keeps working).

- The report keeps a sparse trace of the whole session and every state change (F-012), and the difference between the phone's two orientation streams, for diagnostics only (F-013).
- Large iPhone offset corrections glide instead of stepping (D-015).

## v0.3.0 – 2026-11-12

New feature (old code keeps working).

- Headings are relative to true north by default, with the World Magnetic Model WMM2025 (F-006); `trueNorth: false` keeps magnetic north.

## v0.2.0 – 2026-11-12

New feature (old code keeps working).

- Devices without GPS or compass: `noGps: 'warn' | 'block' | 'allow'` and their own texts (F-008).
- `continuousAngle()` for anything on screen that rotates with a heading (B-009).

## v0.1.0 – 2026-11-11

First version: GPS flow, compass with fallbacks, `map`/`aim` modes with optional pitch, ready-made screens in English and Swedish, zone monitor, diagnostic report (F-002, F-003, F-004). Not released as a tag.
