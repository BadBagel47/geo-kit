# geo-kit

GPS position and phone direction for location-based web games, with ready-made, themable screens that explain permissions and problems to players.

- **Location:** fast first fix, continuous watch, auto start when already allowed, weak/stale detection.
- **Direction**, in one fixed mode per game:
  - `map`: phone held flat, heading of the screen's top edge.
  - `aim`: phone held up, direction the back of the phone points; optional **up/down (pitch)** for sky and ground.
- Same behaviour on Android and iPhone, with fallbacks, timeouts and restarts.
- Headings relative to true north (like maps), corrected with the World Magnetic Model at the player's position.
- Screens in English and Swedish (start, waiting, blocked permission with phone-specific steps, missing compass, calibration) plus a status bar. Restyle with theme values, CSS variables, or draw your own.
- Heading accuracy for an accuracy cone: reported by iPhones, estimated on Android.
- Pointing at a target direction in the sky or on the ground: how far off the phone points (left/right, up/down) and a noise-tolerant "on target" check; optional adaptive smoothing that is steadier when the phone is held still.
- Helpers: distance, bearing, noise-tolerant arrival detection.
- Optional map gestures and zoom buttons like Google Maps for a project's own Leaflet or MapLibre map (`geo-kit/map`).
- Every feature can be left out: options for what runs, and screens and helpers are only loaded when imported.
- No dependencies. Plain JS, Vite or React.

**Test page:** https://geo-kit.trythis.one/demo/ (open it on a phone, outdoors).

**How to use it in a project:** [docs/INTEGRATION.md](docs/INTEGRATION.md) (also how to keep an own copy for offline apps, and how updates reach projects). What changed per version: [CHANGELOG.md](CHANGELOG.md).

```js
import { GeoKit, mountGeoKitUI } from 'https://cdn.jsdelivr.net/gh/BadBagel47/geo-kit@v0.10.0/dist/index.js';

const kit = new GeoKit({ heading: 'aim', pitch: true });
mountGeoKitUI(kit, { lang: 'sv', texts: { app: 'Stjärnjakten' } });
kit.subscribe(() => console.log(kit.getState().direction));
```

## Development

```sh
npm install
npm test              # build + unit tests
npm run test:browser  # demo page in Chromium with simulated sensors
```

`dist/` is committed so projects can use the library without building. See [HANDOFF.md](HANDOFF.md) for the current state and design decisions.
