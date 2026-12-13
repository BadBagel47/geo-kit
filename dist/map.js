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
import { MapGestureRecognizer } from './map-gestures.js';
const LABELS = {
    en: { zoomIn: 'Zoom in', zoomOut: 'Zoom out', group: 'Map zoom' },
    sv: { zoomIn: 'Zooma in', zoomOut: 'Zooma ut', group: 'Kartans zoom' },
};
const STYLE_ID = 'gk-map-style';
/** The buttons' CSS. Defaults follow geo-kit's screens; every value is a `--gk-map-*` variable. */
export const MAP_CSS = `
.gk-map-controls{--gk-map-size:48px;--gk-map-background:#ffffff;--gk-map-foreground:#1b1f24;--gk-map-border:rgba(27,31,36,.18);
--gk-map-pressed:#e8ecf2;--gk-map-focus:#1d4ed8;--gk-map-radius:14px;--gk-map-shadow:0 4px 14px rgba(0,0,0,.18);--gk-map-gap:0px;
--gk-map-inset:16px;--gk-map-inset-bottom:28px;--gk-map-z:1000;
position:absolute;z-index:var(--gk-map-z);display:flex;flex-direction:column;gap:var(--gk-map-gap);
border-radius:var(--gk-map-radius);box-shadow:var(--gk-map-shadow);background:var(--gk-map-background);overflow:hidden;
margin:env(safe-area-inset-top,0) env(safe-area-inset-right,0) env(safe-area-inset-bottom,0) env(safe-area-inset-left,0)}
.gk-map-controls--bottom-right{right:var(--gk-map-inset);bottom:var(--gk-map-inset-bottom)}
.gk-map-controls--bottom-left{left:var(--gk-map-inset);bottom:var(--gk-map-inset-bottom)}
.gk-map-controls--top-right{right:var(--gk-map-inset);top:var(--gk-map-inset)}
.gk-map-controls--top-left{left:var(--gk-map-inset);top:var(--gk-map-inset)}
.gk-map-btn{all:unset;box-sizing:border-box;display:grid;place-items:center;width:var(--gk-map-size);height:var(--gk-map-size);
color:var(--gk-map-foreground);background:var(--gk-map-background);cursor:pointer;touch-action:manipulation;
-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.gk-map-btn+.gk-map-btn{border-top:1px solid var(--gk-map-border)}
.gk-map-btn svg{width:22px;height:22px;display:block}
.gk-map-btn:active{background:var(--gk-map-pressed)}
.gk-map-btn:focus-visible{outline:3px solid var(--gk-map-focus);outline-offset:-3px}
.gk-map-btn:disabled{opacity:.4;cursor:default}
@media (hover:hover){.gk-map-btn:not(:disabled):hover{background:var(--gk-map-pressed)}}
@media (forced-colors:active){.gk-map-btn{border:1px solid ButtonText}}
`;
const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>';
const kebab = (s) => s.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
/**
 * Add Google Maps gestures and zoom buttons to a Leaflet or MapLibre map (detected from the
 * map object), or to any map through `options.adapter`. Returns `destroy()`, which removes
 * everything and gives the map back its own double-tap zoom and buttons.
 */
export function attachMapControls(map, options = {}) {
    const adapter = options.adapter ?? adapterFor(map);
    const cleanups = [];
    const container = adapter.container;
    // ---- Gestures (F-035) ----
    if (options.gestures !== false) {
        const g = new MapGestureRecognizer({ tapWaitMs: options.tapWaitMs });
        let timer = null;
        const rect = () => container.getBoundingClientRect();
        const local = (t) => { const r = rect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; };
        const run = (actions) => {
            for (const a of actions) {
                if (a.type === 'hold')
                    adapter.setPanning(false);
                else if (a.type === 'release')
                    adapter.setPanning(true);
                else if (a.type === 'zoomTo')
                    adapter.zoomAround(clamp(a.zoom, adapter.minZoom(), adapter.maxZoom()), a.around, false);
                else if (a.type === 'zoomBy')
                    adapter.zoomAround(clamp(Math.round(adapter.getZoom()) + a.delta, adapter.minZoom(), adapter.maxZoom()), a.around, true);
                else if (a.type === 'snap')
                    adapter.zoomAround(clamp(Math.round(adapter.getZoom()), adapter.minZoom(), adapter.maxZoom()), a.around, true);
                else if (a.type === 'tap')
                    options.onTap?.({ point: a.at, latlng: adapter.pointToLatLng(a.at) });
            }
            schedule();
        };
        const schedule = () => {
            if (timer) {
                clearTimeout(timer);
                timer = null;
            }
            const due = g.tapDue;
            if (due !== null)
                timer = setTimeout(() => { timer = null; run(g.poll(performance.now())); }, Math.max(0, due - performance.now()) + 5);
        };
        // Touches on geo-kit's own buttons are presses of the buttons, not map gestures.
        const onButtons = (e) => !!e.target?.closest?.('.gk-map-controls');
        let fingers = 0;
        let lastTwo = { x: 0, y: 0 };
        const onStart = (e) => {
            if (onButtons(e))
                return;
            fingers = e.touches.length;
            if (fingers === 1) {
                const actions = g.down(local(e.touches[0]), performance.now(), adapter.getZoom());
                // The second tap of a double tap belongs to geo-kit, not to the map's panning.
                if (actions.some(a => a.type === 'hold')) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                run(actions);
            }
            else if (fingers === 2) {
                const [a, b] = [local(e.touches[0]), local(e.touches[1])];
                lastTwo = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                run(g.twoFingersDown(performance.now()));
            }
        };
        const onMove = (e) => {
            if (onButtons(e))
                return;
            if (e.touches.length >= 2) {
                g.twoFingersMoved();
                return;
            }
            const actions = g.move(local(e.touches[0]));
            if (actions.some(a => a.type === 'zoomTo')) {
                e.preventDefault();
                e.stopPropagation();
            }
            run(actions);
        };
        const onEnd = (e) => {
            if (onButtons(e))
                return;
            const now = performance.now();
            if (fingers >= 2) {
                if (e.touches.length === 0) {
                    fingers = 0;
                    run(g.twoFingersUp(now, lastTwo));
                }
                return;
            }
            fingers = e.touches.length;
            const t = e.changedTouches[0];
            const actions = g.up(local(t), now);
            // Stops the browser's own double-tap zoom and the synthetic mouse clicks after a gesture.
            if (actions.some(a => a.type === 'release')) {
                e.preventDefault();
                e.stopPropagation();
            }
            run(actions);
        };
        const onCancel = () => { fingers = 0; g.reset(); adapter.setPanning(true); schedule(); };
        // A mouse: double click zooms in around the pointer; a single click waits like a tap.
        let clickTimer = null;
        let lastTouch = -Infinity;
        const onTouchAny = () => { lastTouch = performance.now(); };
        const onClick = (e) => {
            if (performance.now() - lastTouch < 800 || !options.onTap)
                return; // a touch's synthetic click
            if (e.target?.closest?.('.gk-map-controls'))
                return;
            const at = local(e);
            if (clickTimer)
                clearTimeout(clickTimer);
            clickTimer = setTimeout(() => { clickTimer = null; options.onTap?.({ point: at, latlng: adapter.pointToLatLng(at) }); }, Math.max(250, options.tapWaitMs ?? 250));
        };
        const onDblClick = (e) => {
            if (performance.now() - lastTouch < 800)
                return;
            if (e.target?.closest?.('.gk-map-controls'))
                return;
            if (clickTimer) {
                clearTimeout(clickTimer);
                clickTimer = null;
            }
            e.preventDefault();
            const at = local(e);
            adapter.zoomAround(clamp(Math.round(adapter.getZoom()) + (e.shiftKey ? -1 : 1), adapter.minZoom(), adapter.maxZoom()), at, true);
        };
        const capture = { capture: true, passive: false };
        container.addEventListener('touchstart', onStart, capture);
        container.addEventListener('touchmove', onMove, capture);
        container.addEventListener('touchend', onEnd, capture);
        container.addEventListener('touchcancel', onCancel, capture);
        container.addEventListener('touchstart', onTouchAny, { capture: true, passive: true });
        container.addEventListener('click', onClick);
        container.addEventListener('dblclick', onDblClick, true);
        cleanups.push(adapter.takeOverDoubleTap());
        cleanups.push(() => {
            if (timer)
                clearTimeout(timer);
            if (clickTimer)
                clearTimeout(clickTimer);
            container.removeEventListener('touchstart', onStart, capture);
            container.removeEventListener('touchmove', onMove, capture);
            container.removeEventListener('touchend', onEnd, capture);
            container.removeEventListener('touchcancel', onCancel, capture);
            container.removeEventListener('touchstart', onTouchAny, { capture: true });
            container.removeEventListener('click', onClick);
            container.removeEventListener('dblclick', onDblClick, true);
            adapter.setPanning(true);
        });
    }
    // ---- Buttons (F-036) ----
    let element = null;
    if (options.buttons !== false && typeof document !== 'undefined') {
        if (!document.getElementById(STYLE_ID)) {
            const style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = MAP_CSS;
            document.head.prepend(style); // Prepended so project CSS wins on equal specificity.
        }
        const labels = { ...(LABELS[options.lang ?? 'en'] ?? LABELS.en), ...options.labels };
        const el = document.createElement('div');
        el.className = `gk-map-controls gk-map-controls--${options.position ?? 'bottom-right'}${options.className ? ' ' + options.className : ''}`;
        el.setAttribute('role', 'group');
        el.setAttribute('aria-label', labels.group);
        for (const [key, value] of Object.entries(options.theme ?? {}))
            if (value)
                el.style.setProperty(`--gk-map-${kebab(key)}`, value);
        const button = (label, icon, delta) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'gk-map-btn';
            b.setAttribute('aria-label', label);
            b.title = label;
            b.innerHTML = icon;
            b.addEventListener('click', e => {
                e.stopPropagation();
                const r = container.getBoundingClientRect();
                adapter.zoomAround(clamp(Math.round(adapter.getZoom()) + delta, adapter.minZoom(), adapter.maxZoom()), { x: r.width / 2, y: r.height / 2 }, true);
            });
            // Taps on the buttons never reach the map (no panning, no tap on the map).
            for (const type of ['touchstart', 'touchend', 'pointerdown', 'mousedown', 'dblclick', 'wheel'])
                b.addEventListener(type, ev => ev.stopPropagation());
            return b;
        };
        const zoomIn = button(labels.zoomIn, PLUS, 1);
        const zoomOut = button(labels.zoomOut, MINUS, -1);
        el.append(zoomIn, zoomOut);
        container.append(el);
        const update = () => {
            const z = adapter.getZoom();
            zoomIn.disabled = z >= adapter.maxZoom() - 1e-6;
            zoomOut.disabled = z <= adapter.minZoom() + 1e-6;
        };
        update();
        cleanups.push(adapter.onZoom(update));
        if (options.hideLibraryZoomButtons !== false)
            cleanups.push(adapter.hideOwnZoomButtons());
        cleanups.push(() => el.remove());
        element = el;
    }
    return { element, destroy() { while (cleanups.length) {
            try {
                cleanups.pop()();
            }
            catch { /* keep cleaning */ }
        } } };
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** The adapter for a Leaflet or MapLibre map object. */
export function adapterFor(map) {
    const m = map;
    if (m && typeof m.getContainer === 'function' && typeof m.containerPointToLatLng === 'function')
        return leafletAdapter(m);
    if (m && typeof m.getContainer === 'function' && typeof m.unproject === 'function' && typeof m.zoomTo === 'function')
        return maplibreAdapter(m);
    throw new Error('geo-kit map controls: not a Leaflet or MapLibre map; pass options.adapter');
}
function leafletAdapter(map) {
    return {
        library: 'leaflet',
        container: map.getContainer(),
        getZoom: () => map.getZoom(),
        minZoom: () => map.getMinZoom(),
        maxZoom: () => map.getMaxZoom(),
        zoomAround(zoom, around, animate) {
            const latlng = map.containerPointToLatLng([around.x, around.y]);
            if (animate) {
                map.setZoomAround(latlng, zoom, { animate: true });
                return;
            }
            // Stepless while the finger moves: Leaflet would round to its zoomSnap otherwise.
            const snap = map.options.zoomSnap;
            map.options.zoomSnap = 0;
            map.setZoomAround(latlng, zoom, { animate: false });
            map.options.zoomSnap = snap;
        },
        pointToLatLng: p => map.containerPointToLatLng([p.x, p.y]),
        setPanning(enabled) { if (map.dragging) {
            if (enabled)
                map.dragging.enable();
            else
                map.dragging.disable();
        } },
        takeOverDoubleTap() {
            const was = map.doubleClickZoom?.enabled?.();
            map.doubleClickZoom?.disable?.();
            return () => { if (was)
                map.doubleClickZoom?.enable?.(); };
        },
        hideOwnZoomButtons() {
            const control = map.zoomControl;
            if (!control || !control._map)
                return () => { };
            control.remove();
            return () => { control.addTo(map); };
        },
        onZoom(listener) { map.on('zoomend', listener); return () => map.off('zoomend', listener); },
    };
}
function maplibreAdapter(map) {
    return {
        library: 'maplibre',
        container: map.getContainer(),
        getZoom: () => map.getZoom(),
        minZoom: () => map.getMinZoom(),
        maxZoom: () => map.getMaxZoom(),
        zoomAround(zoom, around, animate) { map.zoomTo(zoom, { around: map.unproject([around.x, around.y]), duration: animate ? 250 : 0 }); },
        pointToLatLng: p => map.unproject([p.x, p.y]),
        setPanning(enabled) { if (map.dragPan) {
            if (enabled)
                map.dragPan.enable();
            else
                map.dragPan.disable();
        } },
        takeOverDoubleTap() {
            // MapLibre's double-click zoom also handles double taps; its own tap-and-drag zoom, where
            // present, is replaced so the two do not both zoom.
            const handlers = [map.doubleClickZoom, map.tapDragZoom].filter(h => h && typeof h.disable === 'function');
            const was = handlers.map(h => (typeof h.isEnabled === 'function' ? h.isEnabled() : true));
            handlers.forEach(h => h.disable());
            return () => handlers.forEach((h, i) => { if (was[i])
                h.enable(); });
        },
        hideOwnZoomButtons: () => () => { }, // MapLibre shows none unless the project adds a NavigationControl.
        onZoom(listener) { map.on('zoomend', listener); return () => map.off('zoomend', listener); },
    };
}
export { MapGestureRecognizer, DOUBLE_TAP_MS, PX_PER_ZOOM_LEVEL } from './map-gestures.js';
