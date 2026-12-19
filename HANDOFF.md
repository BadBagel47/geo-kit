# geo-kit – Handoff

- **Rules version:** adapted to agent rules v1.16 (2026-12-13; web basics from WEB.md wait under Pending adaptation).
- Inventory: 2026-11-11
- **Publishing:** GitHub Pages from `main`, folder `/`, custom domain `geo-kit.trythis.one` (the `CNAME` file; DNS by trythis-infra, DNS only, open to all; since 2026-12-13, D-019; the old badbagel47.github.io address redirects) (root `index.html` redirects to `demo/`): https://geo-kit.trythis.one/demo/. Every push to `main` publishes. Other projects use the library through a git tag (see [docs/INTEGRATION.md](docs/INTEGRATION.md)).
- **Project language:** English (README, code, docs). The player-facing texts ship in English and Swedish; each game picks its language.
- **Last updated:** 2026-12-19

## Current state

Version 0.12.0 is built and tested automatically (66 unit tests, 22 browser checks with simulated sensors; the map checks load Leaflet and MapLibre from unpkg, so the browser test needs network). 0.11.0 makes the ready-made screens clearer (F-026: status bar, buttons, contrast, neutral wording, the iPhone compass screen) and polishes them (F-031: waiting tips, calibration with live feedback, "This is north" as a link with Undo); 0.12.0 shortens the status bar texts to one line (F-039, from vilse). 0.9.0 added the optional map part `geo-kit/map` (F-035 gestures, F-036 buttons); 0.10.0 makes the map remember its zoom (F-037) and adds a "my position" button (F-038). 0.8.0: the permission card no longer flashes and has softer wording (B-010), a quiet compass for apps (F-033) and GPS standby to save battery (F-034), all for vilse. The test page also measures the compass's real error against known directions (F-025) and how fast direction and GPS come back after the phone was locked (D-018 item 1). 0.7.0 adds pointing at targets in the sky and on the ground (F-024: `aimOffset`, `aimableDirection`, `AimMonitor`, optional adaptive smoothing), measures a suspected uncalibrated compass on Android without showing it (F-023 phase 1), and writes down that projects choose their features (D-017). 0.6.0 added the accuracy cone (F-022) and updates for projects (D-016). Releases are created automatically by `.github/workflows/release.yml` from CHANGELOG.md. The library has **not yet been fully tested on real phones outdoors** (D-005); the iPhone handling, the Android accuracy estimate, the calibration suspicion, sky targets and Playtest on a real phone are untested.

## Projects that use geo-kit

| Project | Version | How | Status |
|---|---|---|---|
| `BadBagel47/vilse` (Vilse) | v0.12.0 | jsDelivr CDN link pinned to the tag (no own copy, so no update workflow; a new version is taken by changing the tag) | In use (reported by vilse's session 2026-12-10; not checked here, the repository is not readable from this session). Overrides some texts; reported B-010, asked for F-033 and F-034, told on 2026-12-12 that 0.8.0 has them; told on 2026-12-17 that 0.11.0 has its text and status bar proposals (F-026), and on 2026-12-19 that 0.12.0 has its one-line bar texts (F-039). Vilse reported 2026-12-19: on v0.12.0 (its F-104), its own bar texts and bar CSS removed, geo-kit's defaults used as they are; its dark mode sets `--gk-button-border`; it does not use `getGuidance()` |
| `BadBagel47/gc-pocket-brain` (Pocket Brain) | – | Own copy in `vendor/geo-kit` (its Content Security Policy and offline use) | Planned (its F-027, 2026-12-08): navigation page, `map` mode; the accuracy cone from 0.6.0. The map part (`geo-kit/map`) was offered 2026-12-13; the owner parked it there (its F-042) and pocket-brain builds the gestures itself (its F-043) |

## Next steps

1. D-005 with D-014 (field test): the owner opens a tester link for the test page (see One-time actions) and runs the Playtest list GK-1 to GK-11 outdoors (GK-8 and questions in GK-1/GK-5 check the accuracy cone, GK-9 sky targets and smoothing, GK-10 the real error against known directions, GK-11 coming back after locking the phone). Round 1 first: GK-10 and GK-11 are the most valuable new ones (D-018). Read `measured.calSuspect*` in the summaries to see how often the calibration suspicion fires (F-023 phase 2). The agent then reads the reports with network-kit's workflow *Playtest reports* (`game: geo-kit`, `what: both`; network-kit's docs/INTEGRATION.md section 11), which needs `BadBagel47/network-kit` added to the session with write access. Read the summary first (`measured`, `settles`, `changes`, `frozenWindows`), then the recorded rows.
2. D-010 (licence): owner's choice.
3. gc-pocket-brain takes geo-kit in its own run (its F-027, by its own session). When it does, update *Projects that use geo-kit*. Whether geo-kit goes into blaster, wacka or noxari is decided later (decision 2026-11-15).
4. network-kit B-173 (reported 2026-12-09, owner's go; fixed in its 0.23.0 on `develop` 2026-12-09, released with the owner's "Publicera" there): the Playtest panel's test buttons shrink and cut their titles when the list is long (fix: `flex-shrink: 0` on the list's rows). Update the copy in `demo/vendor/network-kit` when network-kit releases the fix. F-018 (scripted tests) waits for network-kit 0.23.0 on its `main`; then update the copy in `demo/vendor/network-kit` (Way of working). F-021 waits for the owner's phone test of noxari.

## Pending adaptation

Shown to the owner 2026-12-06 (item 1.1) and 2026-12-13 (updated for rules v1.16), not yet approved:

- **1 – Web basics (WEB.md in agent-rules, points 1–8)**
  - 1.1 On the test pages (`demo/`) and in the library's ready-made screens and map buttons: no blue tap highlight, a pressed state on buttons, the focus ring only for keyboard users (point 1); an own arrow in the test page's dropdown menus (point 2); symbols centred on the text (point 4); numbers and units kept together (point 5); mobile basics such as no zoom when tapping text fields and the browser bar colour (point 6); accessibility basics (point 7); the professional UI quality bar (point 8). Partly done in 0.11.0 as part of F-026 (pressed state on the screens' buttons and bar, numbers and units kept together, the focus box gone from titles). The rest is offered with proposal D in docs/BACKLOG.md. Changes the product, so it needs the owner's go-ahead.
- **2 – Security settings (rules v1.15)**
  - 2.1 Checked 2026-12-13: Dependabot alerts on (no open alerts), secret scanning and push protection on. CodeQL default setup could not be read from this environment: the owner checks it once at https://github.com/BadBagel47/geo-kit/settings/security_analysis (Code scanning → CodeQL analysis → Set up → Default, if not on).

## Decisions

- **geo-kit is developed separately (2026-11-15):** owner's decision. geo-kit keeps being developed on its own. Whether it goes into one or more existing projects (blaster, wacka, noxari) or is only used in new ones is decided later, based on how the work goes. Checked the same day: no project uses geo-kit yet, and every general GPS/compass fix made in the three games after 2026-11-11 already exists in geo-kit (blaster's 20 s GPS outage rule, wacka B-036 = geo-kit B-009, noxari B-001 findings in docs/FINDINGS.md). D-016 is parked until a project uses geo-kit.
- **Updates to projects (2026-11-15, D-016):** approved by the owner. Bug-fix releases reach the projects that use geo-kit as automatic update proposals, taken in only when the project's tests pass; fixes are always made in geo-kit first. Same model as network-kit D-009.

- **Playtest on the test page (2026-12-07, F-017, owner's "rek"):** the test list is in Swedish, like network-kit's panel. **Changed 2026-12-13 (owner, network-kit Q45, "rek"):** the test page moves to its own address under trythis.one, so its tester link does not share storage with other pages on badbagel47.github.io; the address is added from trythis-infra (DNS only, so not behind the Sweden-only rule; trythis-infra's recommendation). Name and hosting: D-019.

- **Base design or own design (WEB.md point 9, 2026-12-13):** geo-kit already has its own design (themable screens with presets), so it keeps it and is not asked; per the owner's decision below, its screens and map buttons take trythis-design's base design as their default when v1 is published, and projects can still restyle them.
- **Map buttons before the base design (2026-12-13, owner):** build the map buttons now with replaceable looks; switch their default (and the screens') to trythis-design's base design when its v1 is published. A map-button component was proposed to the design session the same day.
- **Screen texts and polish (2026-12-17, F-026 and F-031, owner's "rek"):** the text changes from the design review and vilse are approved; default texts are neutral ("appen" / "this app", "Fortsätt utan kompass"); the weak-GPS bar says "Svag GPS (±{accuracy} m). Gå till en öppen plats."; "Här är norr" becomes a small link with an Undo afterwards, still on by default. Web basics point 1.1 is not part of this run. Done in 0.11.0.
- **Short status bar texts (2026-12-19, F-039, owner):** vilse's one-line texts are approved as defaults ("Osäker position (±{accuracy} m)", "Söker GPS igen…", "Ungefärlig position (±{accuracy} m)", English the same way); they replace "Gå till en öppen plats" from 2026-12-17. No longer explanation opens when the bar is tapped: superfluous.
- **Map memory and position button (2026-12-13, owner, "rek"):** gestures zoom where they are made, buttons around the centre; the map remembers its zoom between visits by default (a display preference with no personal data; projects mention the storage in their privacy text), the place only when a project turns it on; the "my position" button moves the map without changing the zoom, and with no position yet starts the GPS and moves when it comes ("Söker din position…").
- **Map controls in geo-kit (2026-12-13, owner):** map gestures (F-035) and standard map buttons (F-036) live in geo-kit as a separate, optional part, loaded only by projects that import it; each project chooses geo-kit's map controls or its own. The buttons use geo-kit's default theme and can be restyled by the project like the screens. geo-kit still draws no maps (the projects keep their map library).
- **GPS standby (2026-12-12, F-034, owner's "rek"):** automatic standby while the page is hidden and after a time without use are options, off by default, so games that need a running GPS are unchanged.
- **Softer wording for the permission card (2026-12-12, owner):** "Svara på frågan" sounds aggressive and is replaced (with B-010). Proposed: "Hämtar din plats" / "Om webbläsaren frågar om din plats, tryck på Tillåt." and "Getting your location" / "If your browser asks for your location, tap Allow." (vilse's wording, with "på"), unless the owner chooses other words.
- **Talking to other sessions (2026-12-10, owner's decision):** geo-kit's agent may answer other sessions of the owner when they ask, and may ask other sessions for information it needs. Changes in another repository are still made only by that repository's own session.
- **Fable for checks (2026-12-09, owner's decision):** Fable reviews changes where errors are hard to spot or expensive to fix (sensor maths, warnings and thresholds, privacy such as coordinates in reports, security, things hard to undo). Whoever built a change does not review it alone: when another model built it, the building agent's own model reviews too. Not used for small text or documentation changes. In saved documents write "a different strong model" when the model name does not matter.
- **Projects choose their features (2026-12-09, D-017, owner's "rek"):** every feature can be left out with an option; new features that show something to players are off until the project turns them on; screens and helpers are only loaded if the project imports them. No separate builds per project.
- **Field test against known directions (2026-12-09, F-025, owner's "rek"):** the known direction comes from the GPS target (stand at the object, "Target here", walk at least 150 m away and aim); a typed direction stays possible.
- **Pointing and calibration (2026-12-09, owner's "rek"):** F-024 "on target" defaults to within 5° for 1 second, changeable per project. F-023 phase 1 only measures and records a suspected uncalibrated compass; players see nothing until the field test has shown that false alarms are rare.
- **gc-pocket-brain as the first user (2026-12-08, owner's "rek"):** D-016 is brought back from Parked. F-022: Android shows an estimated accuracy cone, marked as estimated and never narrower than about 10°, checked in the field test before games rely on it.

- 2026-11-11 – The owner wants one shared module for new projects. Existing games (blaster, wacka, noxari) are **not** switched over to geo-kit; they get targeted fixes and improvement notes instead, because a full replacement risks new bugs.
- 2026-11-11 – Up/down (pitch) from noxari is included as an option for aim mode.
- 2026-11-12 – Devices without GPS or compass are a **project choice** (`noGps: 'warn' | 'block' | 'allow'`). The agent that adds geo-kit to a project asks the owner with a recommendation for that project (docs/INTEGRATION.md section 1).
- 2026-11-14 – D-015: large corrections of the iPhone offset glide instead of stepping; "align to north" stays immediate because the player asks for it.
- Technical decisions (D-001):
  - **Fixed pointing mode per project, never automatic switching.** blaster switches between top edge and back of phone at about 76° tilt; with the phone rolled sideways the heading jumps by the roll angle (10–25° measured) and flips 180° past upright. geo-kit has `map` (top edge, phone flat) and `aim` (back of phone, held up) and shows a hint when the pose does not fit.
  - **Follow the north-referenced stream directly** (as blaster and wacka do, confirmed on the owner's Pixel). noxari follows the relative gyro stream with a stored offset, which can drift away from north; a likely (not proven) cause of its paused bug B-001. A wrong compass (magnets, no calibration) can still give a wrong heading; the calibration screen and "align to north" cover that. Light vector smoothing is used.
  - **iPhone:** `alpha` has an arbitrary zero; `webkitCompassHeading` is the north-referenced equivalent. geo-kit learns the offset between them and then uses the same 3D maths as Android. Untested on a device.
  - **Headings are true north by default** (F-006): the phones report magnetic north, and geo-kit adds the declination from the World Magnetic Model WMM2025 (NOAA/BGS, public-domain coefficients in `src/wmm.ts`, verified against all 100 official test values) at the player's GPS position. About +7.7° in Uppsala in 2026. Until the first fix, headings are magnetic (`direction.north` says which). WMM2025 is valid until 2030.
  - **Diagnostic reports never contain coordinates**, only sensor values and GPS accuracy.
  - **Diagnostics never change the reported heading.** The relative orientation stream is only compared with the north-referenced one for the report (F-013).

The design draws on the owner's three projects (analysis 2026-11-11): wacka (GPS start flow, permission check, desktop hint, optional compass, top-edge maths), blaster (absolute-only compass, iOS permission in the tap, Android sensor fallback, stale/resume handling, GPS course fallback, arrival rule 15 m / 35 m / 2 s), noxari (back-of-phone direction with pitch, listener restarts, missing-data timeout, align to north, report download).

## Goals

- One proven way to get GPS position and phone direction in the owner's location-based web games, so new projects stop solving it from scratch.
- Clear, friendly screens that explain permissions and problems to players, easy to restyle per project.
- Works in any project: plain JS, Vite, React. No runtime dependencies.
- Not a goal: drawing maps (geo-kit only offers optional map gestures and buttons for a project's own map, F-035, F-036), routing, game rules, or protecting game coordinates (each project decides that, per the global rules on project-sensitive information).

## Way of working

These are the project rules (linked from AGENTS.md).

- Source is TypeScript in `src/`. `dist/` is **committed** so projects can use the library without a build step. Always run `npm run build` and commit `dist/` together with source changes.
- `npm test` builds and runs the unit tests. `npm run test:browser` runs the demo page in Chromium with simulated sensors (set `CHROME_PATH` to use an installed Chrome).
- To release: write the version's section in `CHANGELOG.md` (what changed and its kind: bug fix, new feature or breaking change; it becomes the release note), bump `version` in both `package.json` and `src/version.ts` and push to `main`. The Release workflow then creates the tag and GitHub release `vX.Y.Z` (it fails if the two versions differ). Do not move existing tags. It can also be started by hand under Actions → Release → Run workflow.
- Player-facing texts live in `src/texts.ts` (English and Swedish). Keep both languages complete; a unit test checks that.
- Anything on screen that rotates with a heading uses `continuousAngle()` (B-009).
- No runtime dependencies.
- New features can be left out (D-017): every feature gets an option or its own export; one that shows something to players is off until the project turns it on; screens and helpers are only loaded if the project imports them (ES modules, `sideEffects: false`); no separate builds per project. Each feature has a row in the table in docs/INTEGRATION.md section 9.
- `demo/vendor/network-kit` is a client-only copy of network-kit (test page only, never the library). Never edit it: fix network-kit first. Update it from a network-kit checkout at the wanted tag with `node scripts/vendor.mjs <geo-kit>/demo/vendor/network-kit --client-only`, then run the browser test. The test page's Playtest code is `demo/playtest.js` (test list, report summary, recorded rows) and `demo/field-stats.js` (measurements); never coordinates.
- `npm run test:browser` needs the `playwright` package: where installs are blocked, link the global one (`ln -s "$(npm root -g)/playwright" node_modules/playwright`).

## Environment limitations (2026-11-12, Claude Code on the web)

- Pushing to `main` works. Pushing tags is refused (HTTP 403).
- Package installs are blocked (no network for npm); the existing global TypeScript, Playwright and Chrome were used.
- The published site (`badbagel47.github.io`) cannot be reached from the environment, so publishing could not be verified by the agent.
- Some GitHub API paths (e.g. Pages build status) are refused through the proxy; repo, issue, PR and release reads work.
- 2026-12-06: `BadBagel47/network-kit` is readable but not attached to the session, so its workflows (e.g. *Playtest reports*) cannot be started until it is added with write access.
- 2026-12-13: security alerts: Dependabot alerts are readable (none open); code scanning (403) and secret scanning alerts (blocked by the proxy) cannot be read from this environment; the repository's security settings can be read.
- 2026-12-07: `BadBagel47/network-kit` can be read by cloning (public), but its workflows cannot be started from a geo-kit session unless it is added with write access.
- 2026-12-06: deleting remote branches is refused in this environment. The session branch `ccr-5eda4121-0t0dto` is fully merged (the same commit as `main` on 2026-11-15) and was left in place.

## One-time actions

- Done 2026-12-13 (D-019): custom domain geo-kit.trythis.one with Enforce HTTPS (http and the old github.io address redirect to https; checked). Pending (owner): a new Playtest tester link for https://geo-kit.trythis.one/demo/.
- Done 2026-11-12: GitHub Pages enabled (owner).
- Pending 2026-12-07 (owner): a tester link for the test page. On network-kit's admin page (https://nk-admin.trythis.one, from Sweden), *Länkar och meddelanden → Testarlänkar*: game `geo-kit`, page `https://geo-kit.trythis.one/demo/`. Open the link on the phone once; it is kept there. From network-kit 0.23.0 the agent can make links itself (workflow *Playtest link*).
- Pending 2026-12-07 (owner): add `BadBagel47/network-kit` with write access to the geo-kit session that reads the Playtest reports, so the agent can start network-kit's workflow *Playtest reports*.
- Done 2026-11-12: automatic releases (`.github/workflows/release.yml`), approved by the owner as adaptation item 1.1.

## Documentation map

| Path | Content |
|---|---|
| `README.md` | What geo-kit is, quick start. |
| `docs/INTEGRATION.md` | How to use geo-kit in a project (for agents), incl. the questions to ask the owner. |
| `docs/BACKLOG.md` | Bugs, features, design items and proposed runs. |
| `docs/reviews/` | Reviews by a different model: the design review of 2026-12-09 (source of F-026 to F-032). |
| `docs/FINDINGS.md` | Field findings from the owner's other projects that matter for geo-kit (aggregate measurements only). |

## File map

| Path | Content |
|---|---|
| `src/wmm.ts` | World Magnetic Model (declination for true north). |
| `src/math.ts` | Angles, rotation matrices, distance, bearing, `continuousAngle`. |
| `src/orientation.ts` | Pure heading/pitch tracker for `map` and `aim` modes, iOS offset, smoothing, pose hints. |
| `src/heading.ts` | Browser wiring for direction: permission, listeners, fallbacks, timeouts. |
| `src/location.ts` | Browser wiring for GPS, coarse-position detection. |
| `src/zone.ts` | Noise-tolerant arrival detection. |
| `src/diagnostics.ts` | Session trace and stream comparison for the diagnostic report. |
| `src/kit.ts` | `GeoKit`: combines everything, state store, report. |
| `src/guidance.ts` | Which screen/status bar to show for a state (shared by built-in UI and custom UIs). |
| `src/texts.ts` | All player-facing text, English and Swedish. |
| `src/ui.ts` | Ready-made themable screens, CSS and theme presets. |
| `CHANGELOG.md` | What changed per version and its kind; the release notes (D-016). |
| `scripts/vendor.mjs` | Copies `dist/` into a project that keeps its own copy. |
| `templates/update-geo-kit.yml` | Update proposals for projects with a copy (installed in the project). |
| `src/map.ts`, `src/map-gestures.ts` | Optional map part `geo-kit/map`: gestures and buttons for a project's own Leaflet or MapLibre map (F-035, F-036). |
| `demo/map.html`, `demo/map-demo.js` | Map controls test page. |
| `src/accuracy.ts` | Heading accuracy estimate and `accuracyCone()` (F-022). |
| `src/aim.ts` | Pointing at a target direction: `aimOffset()` and `AimMonitor` (F-024). |
| `src/calibration.ts` | Suspected uncalibrated compass on Android, measured only (F-023). |
| `demo/` | Test page. |
| `demo/playtest.js`, `demo/field-stats.js` | Playtest on the test page: test list, summary measured on the phone, recorded rows (F-017). |
| `demo/known-direction.js`, `demo/resume-stats.js` | Test page measurements: error against known directions (F-025), coming back after hiding (D-018). |
| `demo/vendor/network-kit/` | Client-only copy of network-kit (never edit). |
| `test/` | Unit tests and browser test. |

## Latest entries

- 2026-12-16 – D-044 (path-mapping tool on geo-kit and network-kit, for wacka's park map) proposed and then moved to the owner's ideas repository at the owner's request; parked here. Documentation only.
- 2026-12-13 – Version 0.10.0: the map remembers its zoom (place optional) and a "my position" button that keeps the zoom (F-037, F-038), reviewed by Fable.
- 2026-12-13 – Version 0.9.0: optional map gestures and zoom buttons for all map projects (F-035, F-036), reviewed by Fable; test page moved to geo-kit.trythis.one (D-019, waits for the owner's Pages setting).
- 2026-12-12 – Version 0.8.0 for vilse: no flashing permission card and softer wording (B-010), quiet compass (F-033), GPS standby (F-034). Reviewed by Fable; fixes made.
- 2026-12-09 – Test page: the compass's real error against known directions (F-025) and coming back after locking the phone (D-018 item 1), field tests GK-10 and GK-11. Reviewed by Fable; fixes made.
- 2026-12-09 – Version 0.7.0: sky and ground targets (F-024), calibration suspicion measured on Android (F-023 phase 1), projects choose their features (D-017). Built by Fable, independently reviewed by Fable and by the session's model; findings fixed. Owner's decision: Fable for checks.
