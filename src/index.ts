export { GeoKit } from './kit.js';
export type { GeoKitOptions, GeoKitState, DeviceInfo, DirectionState } from './kit.js';
export type { HeadingState, HeadingStatus, HeadingTiming, HeadingDiagnostics } from './heading.js';
export { aimOffset, aimableDirection, AimMonitor, AIM_TOLERANCE_DEGREES, AIM_HOLD_MS, AIM_EXIT_MARGIN_DEGREES } from './aim.js';
export type { AimDirection, AimTarget, AimOffset, AimOptions, AimResult } from './aim.js';
export {
  CalibrationSuspicion, SUSPECT_WINDOW_MS, SUSPECT_STILL_DEGREES, SUSPECT_OFFSET_DRIFT_DEGREES,
  SUSPECT_WIDE_ACCURACY_DEGREES, SUSPECT_CLEAR_MS,
} from './calibration.js';
export type { CalibrationSuspect, CalibrationSuspectReason, CalibrationReading } from './calibration.js';
export { SessionTrace, StreamComparison, FrozenWindows } from './diagnostics.js';
export type { TraceExport, TraceValue, Transition, StreamDifference, FrozenWindow, DenseSample } from './diagnostics.js';
export type { LocationState, LocationStatus, LocationOptions, Fix } from './location.js';
export { isFresh } from './location.js';
export {
  OrientationTracker, POOR_COMPASS_ACCURACY, adaptiveSmoothingMs,
  ADAPTIVE_REST_MS, ADAPTIVE_REST_DEGREES, ADAPTIVE_MOVE_MS, ADAPTIVE_MOVE_DEGREES,
} from './orientation.js';
export type { SmoothingMode, PointingMode, PoseHint, OrientationOptions, OrientationOutput, EulerSample } from './orientation.js';
export { ZoneMonitor } from './zone.js';
export type { ZoneOptions, ZoneResult } from './zone.js';
export { distanceMeters, bearingDegrees, relativeBearing, angleDelta, normalizeDegrees, continuousAngle } from './math.js';
export type { LatLon } from './math.js';
export { getGuidance, NO_GPS_GRACE_MS } from './guidance.js';
export type { Guidance, GuidanceOptions, ScreenId, BarId, LampState, NoGpsPolicy } from './guidance.js';
export { getTexts, fill, en, sv, languages } from './texts.js';
export type { Texts, FullTexts, TextOverrides } from './texts.js';
export { mountGeoKitUI, applyTheme, themes, CSS } from './ui.js';
export type { UIOptions, GeoKitUI, Theme } from './ui.js';
export { VERSION } from './version.js';
export { accuracyCone, HeadingAccuracyEstimator, ESTIMATE_MIN_DEGREES, ACCURACY_MAX_DEGREES } from './accuracy.js';
export type { AccuracyCone } from './accuracy.js';
export { magneticDeclination, decimalYear, WMM_MODEL, WMM_VALID_UNTIL } from './wmm.js';
