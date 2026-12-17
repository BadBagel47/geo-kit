/**
 * Decides what the player should see for a given state. Pure function, shared by the
 * built-in UI and by projects that draw their own screens ("headless" use).
 */
import type { GeoKitState } from './kit.js';

export type ScreenId =
  | 'desktop' | 'intro' | 'compass-tap' | 'requesting' | 'waiting'
  | 'insecure' | 'unsupported' | 'location-denied' | 'location-blocked'
  | 'compass-denied' | 'compass-missing' | 'compass-no-north' | 'calibrate'
  | 'no-gps' | 'no-compass-device';

export type BarId =
  | 'searching' | 'weak' | 'stale' | 'flatter' | 'hold-up' | 'hold-lower'
  | 'compass-stale' | 'calibrate' | 'course' | 'no-compass'
  | 'coarse' | 'no-compass-device';

export type LampState = 'off' | 'busy' | 'ok' | 'warn' | 'error';

/**
 * How to treat devices without GPS or compass (computers, Wi-Fi-only tablets). A project choice:
 * - "warn" (default): explain the problem once, then let the player continue.
 * - "block": the game cannot be played on them; no way past the message.
 * - "allow": the game works without GPS (e.g. it can be played at home); only a small status note.
 */
export type NoGpsPolicy = 'warn' | 'block' | 'allow';

/** On a phone, coarse positions are normal for a while after start; only this long counts as "no GPS". */
export const NO_GPS_GRACE_MS = 30000;

export type GuidanceOptions = {
  /** Devices without GPS or compass. Default "warn". */
  noGps?: NoGpsPolicy;
  /** Current time (epoch ms), for tests. Default Date.now(). */
  now?: number;
  /** The game cannot be played without the compass. Default false (it continues without). */
  requireCompass?: boolean;
  /** Keep the "finding your position" screen until the first fix. Default true. */
  waitForFix?: boolean;
  /** Screens the player has dismissed ("continue anyway"). */
  dismissed?: ReadonlySet<ScreenId>;
  /** Screen opened on purpose by the game, e.g. "calibrate". Shown on top of everything else. */
  forced?: ScreenId | null;
  /**
   * F-033: the compass runs for the project's own use (e.g. a cone on a map) but gets no
   * screens, bars or lamp; GPS guidance is unchanged. Default false.
   */
  quietCompass?: boolean;
};

export type Guidance = {
  /** Blocking screen to show, or null when the game can be played. */
  screen: ScreenId | null;
  /** Small non-blocking message, or null. */
  bar: BarId | null;
  /**
   * What tapping the bar does: "calibrate" opens calibration; "compass" (the "without compass"
   * bar, when there is a compass screen to go back to) shows that screen again. Null: not tappable.
   */
  barAction: 'calibrate' | 'compass' | null;
  lamps: { location: LampState | null; compass: LampState | null };
  /** Values for text placeholders. */
  values: { accuracy: number | null };
};

export function getGuidance(fullState: GeoKitState, options: GuidanceOptions = {}): Guidance {
  // A quiet compass is guided as if there were none.
  const state: GeoKitState = options.quietCompass ? { ...fullState, compass: null } : fullState;
  const { location: loc, compass, device } = state;
  const dismissed = options.dismissed ?? new Set<ScreenId>();
  const requireCompass = options.requireCompass === true;
  const waitForFix = options.waitForFix !== false;
  const policy: NoGpsPolicy = options.noGps ?? 'warn';
  const now = options.now ?? Date.now();
  // A position that stays coarse means the device estimates it from Wi-Fi or the network.
  const noGps = !!loc?.fix && loc.coarseSince != null
    && (!device.mobile || now - loc.coarseSince >= NO_GPS_GRACE_MS);
  // Computers have no compass; troubleshooting steps for phones would not help there.
  const noCompassDevice = !!compass && !device.mobile && ['missing', 'no-north', 'unsupported'].includes(compass.status);

  const lamps = {
    location: loc ? locationLamp(loc.status) : null,
    compass: compass ? compassLamp(compass.status) : null,
  };
  const accuracy = loc?.fix ? Math.round(loc.fix.accuracy) : null;
  // The "without compass" bar leads back to the compass screen the player dismissed.
  const compassHelp = (bar: BarId | null) => bar === 'no-compass' && !!compass && ['denied', 'missing', 'no-north'].includes(compass.status);
  const result = (screen: ScreenId | null, bar: BarId | null = null): Guidance =>
    ({ screen, bar, barAction: bar === 'calibrate' ? 'calibrate' : compassHelp(bar) ? 'compass' : null, lamps, values: { accuracy } });

  if (options.forced) return result(options.forced);

  const block = (id: ScreenId) => !dismissed.has(id);
  if (!device.mobile && !state.started && policy !== 'allow' && (policy === 'block' || block('desktop'))) return result('desktop');
  if (!state.started) return result('intro');

  // Problems that stop everything.
  if (loc?.status === 'insecure' || compass?.status === 'insecure') return result('insecure');
  if (loc?.status === 'unsupported') return result('unsupported');
  if (loc?.status === 'blocked') return result('location-blocked');
  if (loc?.status === 'denied') return result('location-denied');

  // Devices without GPS / compass, handled by the project's policy.
  if (noGps && policy !== 'allow' && (policy === 'block' || block('no-gps'))) return result('no-gps');
  if (noCompassDevice && (requireCompass || policy === 'block')) return result('no-compass-device');

  // Compass problems: blocking when required, otherwise shown once and then dismissible.
  const compassScreen: ScreenId | null = !compass || noCompassDevice ? null
    : compass.needsGesture && compass.status === 'off' ? 'compass-tap'
    : compass.status === 'denied' ? 'compass-denied'
    : compass.status === 'missing' ? 'compass-missing'
    : compass.status === 'no-north' ? 'compass-no-north'
    : compass.status === 'unsupported' ? (requireCompass ? 'unsupported' : null)
    : null;
  if (compassScreen && (requireCompass || block(compassScreen))) return result(compassScreen);

  if (loc?.status === 'requesting' || compass?.status === 'requesting') return result('requesting');
  // A GPS resting on purpose (F-034) is never waited for.
  if (loc && waitForFix && !loc.fix && loc.status !== 'standby' && block('waiting')) return result('waiting');

  return result(null, pickBar(state, noGps));
}

function pickBar(state: GeoKitState, noGps: boolean): BarId | null {
  const { location: loc, compass, direction } = state;
  if (loc) {
    if (loc.status === 'stale') return 'stale';
    if (!loc.fix && (loc.status === 'searching' || loc.status === 'requesting')) return 'searching';
  }
  if (compass) {
    if (compass.status === 'pose') return compass.hint === 'hold-up' ? 'hold-up' : compass.hint === 'hold-lower' ? 'hold-lower' : 'flatter';
    if (compass.needsCalibration && compass.status === 'ok') return 'calibrate';
    if (compass.status === 'stale') return direction.source === 'course' ? 'course' : 'compass-stale';
    if (['denied', 'missing', 'no-north', 'unsupported'].includes(compass.status)) {
      if (direction.source === 'course') return 'course';
      return state.device.mobile ? 'no-compass' : 'no-compass-device';
    }
  }
  if (noGps) return 'coarse';
  if (loc?.status === 'weak') return 'weak';
  return null;
}

function locationLamp(status: string): LampState {
  switch (status) {
    case 'ok': return 'ok';
    case 'weak': case 'stale': return 'warn';
    case 'requesting': case 'searching': return 'busy';
    case 'off': case 'standby': return 'off';
    default: return 'error';
  }
}

function compassLamp(status: string): LampState {
  switch (status) {
    case 'ok': return 'ok';
    case 'pose': case 'stale': return 'warn';
    case 'requesting': case 'waiting': return 'busy';
    case 'off': return 'off';
    default: return 'error';
  }
}
