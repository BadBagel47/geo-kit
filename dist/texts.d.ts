/**
 * All player-facing text. Projects can override any string (and add a new language)
 * by passing `texts` to the UI or to getTexts().
 * Placeholders: {accuracy} (metres), {degrees} (compass accuracy), {app} (project name) and
 * {App} (the same with a capital first letter, for the start of a sentence).
 */
export type Texts = {
    app: string;
    locationLabel: string;
    compassLabel: string;
    /** `searching` is the location lamp while it looks for a position; `busy` is the compass starting. */
    lamp: {
        off: string;
        busy: string;
        searching?: string;
        ok: string;
        warn: string;
        error: string;
    };
    introTitle: string;
    /** What the game uses location/direction for. Projects should replace this. */
    introBody: string;
    introLocation: string;
    introCompassMap: string;
    introCompassAim: string;
    introCompassPitch: string;
    /** Optional privacy sentence. Empty by default: only state what the project guarantees. */
    introPrivacy: string;
    /** Warns that the phone asks next, above the start button. */
    introAsk?: string;
    introButton: string;
    compassTapTitle: string;
    compassTapBody: string;
    compassTapButton: string;
    requestingTitle: string;
    requestingBody: string;
    /** The same card when only the compass (motion access) is being asked for. */
    requestingCompassTitle?: string;
    requestingCompassBody?: string;
    waitingTitle: string;
    waitingBody: string;
    /** Second stage of the waiting screen, after about 25 seconds. */
    waitingLongBody?: string;
    locationDeniedTitle: string;
    locationDeniedBody: string;
    locationBlockedTitle: string;
    locationBlockedBody: string;
    compassDeniedTitle: string;
    compassDeniedBody: string;
    /** iPhone: the browser asks only once per visit, so Try again cannot help. */
    compassDeniedBodyIos?: string;
    compassMissingTitle: string;
    compassMissingBody: string;
    compassNoNorthTitle: string;
    compassNoNorthBody: string;
    insecureTitle: string;
    insecureBody: string;
    unsupportedTitle: string;
    unsupportedBody: string;
    desktopTitle: string;
    desktopBody: string;
    noGpsTitle: string;
    noGpsBody: string;
    noCompassDeviceTitle: string;
    noCompassDeviceBody: string;
    stepsLocationIos: string[];
    stepsLocationAndroid: string[];
    stepsLocationOther: string[];
    stepsCompassIos: string[];
    /** iPhone steps for "no compass signal" and "cannot find north", where Try again can help. */
    stepsCompassIosRetry?: string[];
    stepsCompassAndroid: string[];
    stepsCompassOther: string[];
    calibrateTitle: string;
    calibrateBody: string;
    /** Live feedback on the calibration screen. */
    calibrateUnsure?: string;
    calibrateGood?: string;
    alignTitle: string;
    alignBody: string;
    tryAgain: string;
    continueAnyway: string;
    continueWithoutCompass: string;
    done: string;
    calibrateButton: string;
    alignButton: string;
    close: string;
    barSearching: string;
    barWeak: string;
    barStale: string;
    barFlatter: string;
    barHoldUp: string;
    barHoldLower: string;
    barCompassStale: string;
    barCalibrate: string;
    barCourse: string;
    barNoCompass: string;
    /** The "without compass" bar during its first seconds, when it can be tapped for help. */
    barNoCompassLong?: string;
    barCoarse: string;
    barNoCompassDevice: string;
    /** Shown for a few seconds after "This is north"; tapping it undoes the alignment. */
    barAligned?: string;
};
/** Keys added in 0.11.0. Optional in `Texts` so older custom languages keep working; `getTexts()` fills them in. */
type NewKeys = 'introAsk' | 'waitingLongBody' | 'compassDeniedBodyIos' | 'stepsCompassIosRetry' | 'calibrateUnsure' | 'calibrateGood' | 'barNoCompassLong' | 'barAligned';
/** Texts with every key present, as `getTexts()` returns them. */
export type FullTexts = Texts & Required<Pick<Texts, NewKeys>> & {
    lamp: Required<Texts['lamp']>;
};
export declare const en: FullTexts;
export declare const sv: FullTexts;
export declare const languages: Record<string, Texts>;
type DeepPartial<T> = {
    [K in keyof T]?: T[K] extends string[] ? string[] : T[K] extends object ? Partial<T[K]> : T[K];
};
export type TextOverrides = DeepPartial<Texts>;
/** Texts for a language ("en" default), with project overrides applied. */
export declare function getTexts(lang?: string, overrides?: TextOverrides): FullTexts;
/**
 * Replace {placeholders}. Unless given itself, {App} is {app}, with a capital first letter
 * only for a built-in default name ("this app" → "This app"); a project's own name is kept
 * as written ("eBird").
 */
export declare const fill: (text: string, values: Record<string, string | number>) => string;
export {};
