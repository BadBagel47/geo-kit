// Map controls test page (F-035, F-036): the project's own map plus geo-kit's gestures and buttons.
import { attachMapControls } from '../dist/map.js';
import { VERSION } from '../dist/version.js';
import { GeoKit } from '../dist/index.js';

document.getElementById('version').textContent = 'v' + VERSION;
const params = new URLSearchParams(location.search);
const setup = { lib: params.get('lib') ?? 'leaflet', pos: params.get('pos') ?? 'bottom-right', look: params.get('look') ?? 'default', remember: params.get('remember') ?? 'zoom', lang: params.get('lang') ?? 'en' };
const form = document.getElementById('setup');
for (const [k, v] of Object.entries(setup)) form[k].value = v;
form.addEventListener('change', () => { location.search = new URLSearchParams(Object.fromEntries([...new FormData(form)])).toString(); });

const LIBS = {
  leaflet: { css: ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='], js: ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='] },
  maplibre: { css: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css', 'sha256-V2sIX92Uh6ZaGSFTKMHghsB85b9toJtmazgG09AI2uk='], js: ['https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha256-vpYzxNhw4m+zfxz+XFp3GBZnEUAD6hYgeseFDY2ordE='] },
};
const load = (tag, [url, integrity]) => new Promise((resolve, reject) => {
  const el = document.createElement(tag);
  if (tag === 'link') { el.rel = 'stylesheet'; el.href = url; } else { el.src = url; }
  el.integrity = integrity; el.crossOrigin = 'anonymous';
  el.onload = resolve; el.onerror = reject;
  document.head.append(el);
});

const readout = document.getElementById('readout');
const state = { zoom: null, tap: '—', taps: 0 };
const render = () => {
  readout.innerHTML = [['Zoom', state.zoom === null ? '—' : state.zoom.toFixed(2)], ['Taps on the map', `${state.taps} (${state.tap})`]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd data-key="${k}">${v}</dd></div>`).join('');
};
render();

const lib = LIBS[setup.lib] ? setup.lib : 'leaflet';
await load('link', LIBS[lib].css);
await load('script', LIBS[lib].js);
const START = { lat: 59.8586, lon: 17.6389, zoom: 13 }; // Uppsala, a fixed demo view
let map;
if (lib === 'leaflet') {
  map = window.L.map('map').setView([START.lat, START.lon], START.zoom);
  window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
  map.on('zoom', () => { state.zoom = map.getZoom(); render(); });
} else {
  map = new window.maplibregl.Map({ container: 'map', style: 'https://demotiles.maplibre.org/style.json', center: [START.lon, START.lat], zoom: 4 });
  map.on('zoom', () => { state.zoom = map.getZoom(); render(); });
}
state.zoom = map.getZoom(); render();

const dark = { background: '#161a20', foreground: '#eef1f5', border: 'rgba(255,255,255,.16)', pressed: '#262d36', focus: '#5b9dff' };
// The "my position" button gets the position from a GeoKit; its GPS starts on the first press.
const kit = new GeoKit({ heading: false, autoStart: false });
const controls = attachMapControls(map, {
  myPosition: kit,
  remember: setup.remember === 'none' ? false : { zoom: true, center: setup.remember === 'center' },
  buttons: setup.pos !== 'none',
  position: setup.pos === 'none' ? undefined : setup.pos,
  lang: setup.lang,
  theme: setup.look === 'dark' ? dark : undefined,
  onTap: () => { state.taps++; state.tap = 'last at ' + new Date().toLocaleTimeString(); render(); },
});
window.geoKitMap = { map, controls, lib, kit };
