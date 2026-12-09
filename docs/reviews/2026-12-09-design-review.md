# Design review of the ready-made screens, 2026-12-09

Independent review by a different strong model (the decision "Fable for checks"), read-only, from screenshots of every screen in the four themes (390×780 phone) and from `src/ui.ts`, `src/texts.ts`, `src/guidance.ts`. Not checked: real phones, real screen readers, sunlight. Swedish menu names on phones need a check on a device. The backlog items F-026 to F-032 come from this review; the codes below (A1, B2 …) are the review's own.

## Keep (already good)

One idea per screen with a plain title and one primary button; platform-specific numbered steps on blocked screens; "Play without compass" as a quiet way out; the intro says why each sensor is used; the waiting text sets an expectation; strong body-text contrast in all themes; reduced motion handled; lamps on screens have text labels; game CSS wins over the built-in styles; safe-area insets; permission requests inside the tap; the headless path (`getGuidance()` + `getTexts()`); the dark and terminal presets look finished.

## (a) Player-facing screens and texts

- **A1 (small):** the status bar is centred with `left:50%` + `translateX(-50%)`, which limits it to half the screen: a short message wraps into a tall lozenge. Centre with `left/right:12px; margin-inline:auto; width:fit-content` and a normal radius when it wraps.
- **A2 (small):** the bar is too small and quiet for walking in sunlight (14.4 px, normal weight, about 39 px tall, tappable without showing it). 1rem, weight 600, min-height 48 px, a chevron or underline on the tappable bar, a pressed state; consider bottom as a position.
- **A3 (small text, medium logic):** a phone with "approximate location" chosen is told it has no GPS. On mobile show "Only approximate location" with steps to turn on exact location, and retry; keep the current text for non-phones.
- **A4 (small):** iPhone "compass blocked": the body says tap Try again, the steps say close the tab, and Try again cannot work. Own body for iPhone, "Play without compass" as the only button (or "Copy link"); own iPhone steps for missing and no-north.
- **A5 (medium):** nothing happens when Try again does not help on a permanent block. A short busy state, then "Still blocked. Follow the steps above first." with a small highlight (none under reduced motion). Supports the pending web basics (pressed state).
- **A6 (small):** the intro does not warn that the phone will ask. Add "Your phone will ask for permission next. Choose Allow." Simpler Swedish body ("{app} spelas utomhus och behöver två saker från telefonen:").
- **A7 (small):** the default app name ("spelet", "this game") starts sentences in lowercase, and "Öppna det" only agrees with "spelet". Capitalise `{app}` at a sentence start; "Öppna sidan i en telefon".
- **A8 (small):** Swedish wording: "Tryck på Tillåt", "tryck sedan på Försök igen"; "Gå till en öppen plats" (not "Gå ut i det fria"); "Tappade GPS-signalen. Väntar på ny position…"; "Riktningen följer hur du går (ingen kompass)." / "Direction follows the way you walk (no compass)."; "Håll telefonen plant, som en bricka." / "Hold the phone flat, like a tray."; "Rita en stor åtta i luften med telefonen, några gånger."; check "När appen används" on an iPhone; "Söker…" for the GPS lamp; "Kompassen hittar inte norr" as a title.
- **A9 (small each; in-app browsers medium):** dead-end screens without an action: location-blocked → "Open in the browser"; insecure → "Open the secure page"; unsupported and desktop → "Copy link". Missing: a screen for in-app browsers (Messenger, Instagram, Snapchat), where location often fails.
- **A10 (medium):** waiting has no second stage. After 20–30 s show tips and, where the game allows, "Continue anyway"; drop or reduce the lamps here; a short "Position found, ±6 m" in the bar.
- **A11 (medium):** calibration: a larger, recognisable, tilting phone in the figure-eight (hidden where `offset-path` is unsupported); live feedback when the compass improves (iPhone); "This is north" is an equal second button that can offset the compass for the whole session with no undo: default off, or a small link plus "Undo".
- **A12 (small):** sunlight contrast: primary button 5.2:1 (darker blue for about 7:1); the secondary button's border 1.3–1.7:1 (needs 3:1); lamp colours on parchment 2.1–2.7:1 (the preset does not set them); green and amber equally bright, so put the status word in full text colour; backdrop .55 → about .75.
- **A13 (small):** buttons 46 px with an 8 px gap → 52–56 px and 12 px, `touch-action:manipulation`; "Continue anyway" is primary on one screen and secondary on another.
- **A14 (small):** "Playing without compass." stays for the whole session with no way back: make it tappable to reopen the compass screen and let it shrink after a few seconds.
- **A15 (small):** no motion between states, and pose hints can flash while walking: a 150 ms fade (none under reduced motion), a minimum display time of about 1.5 s, a short delay before pose hints.
- **A16 (medium):** returning players see the full intro every visit: an option to skip it when permission is already granted.

## (b) Accessibility

- **B1 (medium):** every change redraws the whole screen, so focus is lost and animations restart. Build each screen once and update lamps and numbers in place.
- **B2 (medium):** no focus trap: Tab leaves the dialog; focus is not returned when a screen closes; Escape does not close calibration. `inert` on the host content (or a trap), restore focus, Escape closes calibration.
- **B3 (medium):** the status bar is not reliably announced (a live region inserted already filled; the tappable bar is a `role="button"` with no announcement). One persistent visually hidden `role="status"`; the tappable bar a real `<button>`; round or throttle the ± metres.
- **B4 (small):** titles get a focus box on screens without a primary button; on desktop the only (secondary) button is skipped. No outline on the title; focus the first button of any kind.
- **B5 (small):** at 200 % text, steps and buttons stay small (they inherit the host's size). A `--gk-font-size` base and `em` inside; the card width in `rem`; keep the buttons visible at the bottom of the card.
- **B6 (small):** a fixed id `gk-title` can collide; reduced motion leaves a frozen ring (use a slow pulse); lamps vanish in forced-colours mode (add a border); a small icon per bar kind would help colour-blind players.

## (c) Restyling for games

- **C1 (medium):** no hook per screen and no place for the game's own art: `data-gk-screen` on the overlay, `data-gk-bar` on the bar, and a slot (e.g. `media: { intro: element }`) above the title.
- **C2 (small):** theme variables designers reach for first: font size, secondary button border and background, bar radius, card padding and max width, bottom-sheet alignment, backdrop blur; button text transform separate from the title's.
- **C3 (small):** the "Point to north" heading reuses `gk-title` with an inline size: own class `gk-subtitle`.
- **C4 (small):** parchment needs its own lamp colours; dark a lighter error red; consider an `auto` theme following the phone's dark mode.
- **C5 (small):** INTEGRATION.md lists keys and classes in a sentence: a table of classes with a screenshot and a ten-line "make it yours" example.

## (d) Test page (owner only)

- **D1:** previews show "Off" lamps and "±? m": feed sample values; the library should omit "(±? m)" when the accuracy is unknown.
- **D2:** the live readout is below the fold: collapse Setup after start or put Live first.
- **D3:** the status bar covers the page title: use the bottom position on the test page.
- **D4:** 42 px controls and long small-print explanations: 48 px, explanations behind "More".
- **D5:** add a "Preview a bar" menu, and bar states in the design screenshots.

## Suggested order (the reviewer's)

1. Quick, high-impact: A1, A2, A4, A6, A7, A8, B4, A12, A13. 2. Wrong or missing guidance: A3, A5, A9. 3. Accessibility rebuild: B1–B3. 4. Restyling hooks: C1–C3. 5. Polish: A10, A11, A14–A16, then the test page.
