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
  lamp: { off: string; busy: string; searching?: string; ok: string; warn: string; error: string };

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
export type FullTexts = Texts & Required<Pick<Texts, NewKeys>> & { lamp: Required<Texts['lamp']> };

export const en: FullTexts = {
  app: 'this app',
  locationLabel: 'Location',
  compassLabel: 'Compass',
  lamp: { off: 'Off', busy: 'Starting…', searching: 'Searching…', ok: 'Ready', warn: 'Weak', error: 'Not working' },

  introTitle: 'Before you start',
  introBody: '{App} is used outdoors and needs this from your phone:',
  introLocation: 'Location, to know where you are.',
  introCompassMap: 'Compass, to turn the map the way you face.',
  introCompassAim: 'Compass, to know where you point the phone.',
  introCompassPitch: 'Motion sensors, to know where you point the phone, up or down.',
  introPrivacy: '',
  introAsk: 'Your phone may ask for permission. If so, choose Allow.',
  introButton: 'Allow and start',
  compassTapTitle: 'Turn on the compass',
  compassTapBody: 'Your browser needs one tap before it shares the compass.',
  compassTapButton: 'Turn on compass',

  requestingTitle: 'Getting your location',
  requestingBody: 'If your browser asks for your location, tap Allow.',
  requestingCompassTitle: 'Turning on the compass',
  requestingCompassBody: 'If your browser asks for motion and orientation, tap Allow.',
  waitingTitle: 'Finding your position',
  waitingBody: 'This can take up to a minute. Stand outdoors with a clear view of the sky.',
  waitingLongBody: 'Still searching. Move away from tall buildings and trees, and keep the phone still for a moment. Check that location is on in the phone’s settings.',

  locationDeniedTitle: 'Location is not allowed',
  locationDeniedBody: '{App} cannot work without your location. Allow it like this, then tap Try again:',
  locationBlockedTitle: 'Location does not work here',
  locationBlockedBody: 'This page is shown inside another page that does not allow location. Open the page directly in your browser.',
  compassDeniedTitle: 'Compass is not allowed',
  compassDeniedBody: 'Allow motion and orientation access like this, then tap Try again:',
  compassDeniedBodyIos: 'Your browser only asks once per visit, so trying again does not help here. Do this:',
  compassMissingTitle: 'No compass signal',
  compassMissingBody: 'Your phone sent no compass data. Try again, and check the settings below.',
  compassNoNorthTitle: 'The compass cannot find north',
  compassNoNorthBody: 'Your browser shares motion, but not which way is north. This often happens when privacy protection blocks sensors.',
  insecureTitle: 'Secure connection needed',
  insecureBody: 'Location and compass only work on pages opened with https://.',
  unsupportedTitle: 'Sensors not available',
  unsupportedBody: 'This browser cannot share location or direction. Try another browser on your phone.',
  desktopTitle: 'Use your phone',
  desktopBody: '{App} is used outdoors with a phone. Open this page on your phone for location and compass.',
  noGpsTitle: 'This device has no GPS',
  noGpsBody: 'It only knows roughly where you are (±{accuracy}\u00a0m), from Wi-Fi or the internet connection. {App} needs a phone with GPS.',
  noCompassDeviceTitle: 'This device has no compass',
  noCompassDeviceBody: '{App} needs to know which way you point. Open this page on a phone.',

  stepsLocationIos: [
    'Tap “aA” (or the page icon) in the address bar.',
    'Choose Website Settings → Location → Allow.',
    'If that does not help: Settings → Privacy & Security → Location Services must be on, and your browser must be allowed “While Using”.',
  ],
  stepsLocationAndroid: [
    'Tap the icon to the left of the web address.',
    'Open Permissions (or Site settings) → Location → Allow.',
    'Check that Location is turned on in the phone’s quick settings.',
  ],
  stepsLocationOther: [
    'Open this site’s settings in your browser.',
    'Allow Location, and check that location is on in the phone’s settings.',
  ],
  stepsCompassIos: [
    'Close this tab.',
    'Open the page again and tap Allow when asked about motion and orientation.',
    'If it does not ask: close the browser completely and open the page again.',
  ],
  stepsCompassIosRetry: [
    'Tap Try again.',
    'If that does not help: close this tab, open the page again and tap Allow if asked about motion and orientation.',
    'If it still does not ask: close the browser completely and open the page again.',
  ],
  stepsCompassAndroid: [
    'Tap the icon to the left of the web address.',
    'Open Permissions (or Site settings) → Motion sensors → Allow.',
    'If your browser has privacy protection or a shield for this site, turn it off.',
  ],
  stepsCompassOther: [
    'Open this site’s settings in your browser and allow motion sensors.',
    'If your browser has privacy protection for this site, turn it off.',
  ],

  calibrateTitle: 'Calibrate the compass',
  calibrateBody: 'Draw a large figure eight in the air with the phone, a few times. Stay away from metal, cars and other electronics.',
  calibrateUnsure: 'The compass is still unsure. Keep going.',
  calibrateGood: 'The compass looks good (±{degrees}°).',
  alignTitle: 'Point at north',
  alignBody: 'Only if you know exactly where north is: point the phone that way and tap the link.',

  tryAgain: 'Try again',
  continueAnyway: 'Continue anyway',
  continueWithoutCompass: 'Continue without compass',
  done: 'Done',
  calibrateButton: 'Calibrate',
  alignButton: 'This is north',
  close: 'Close',

  barSearching: 'Searching for GPS…',
  barWeak: 'Weak GPS (±{accuracy}\u00a0m). Move to an open spot.',
  barStale: 'Lost the GPS signal. Waiting for a new position…',
  barFlatter: 'Hold the phone flat, like a tray.',
  barHoldUp: 'Hold the phone up in front of you.',
  barHoldLower: 'Lower the phone a little.',
  barCompassStale: 'Compass paused. Move the phone a little.',
  barCalibrate: 'Compass unsure. Tap to calibrate.',
  barCourse: 'Direction follows the way you walk (no compass).',
  barNoCompass: 'Without compass.',
  barNoCompassLong: 'Without compass. Tap for help.',
  barCoarse: 'Rough position only (±{accuracy}\u00a0m). This device has no GPS.',
  barNoCompassDevice: 'This device has no compass.',
  barAligned: 'North is set. Tap to undo.',
};

export const sv: FullTexts = {
  app: 'appen',
  locationLabel: 'Plats',
  compassLabel: 'Kompass',
  lamp: { off: 'Av', busy: 'Startar…', searching: 'Söker…', ok: 'Klar', warn: 'Svag', error: 'Fungerar inte' },

  introTitle: 'Innan du börjar',
  introBody: '{App} används utomhus och behöver det här från telefonen:',
  introLocation: 'Plats, för att veta var du är.',
  introCompassMap: 'Kompass, för att vrida kartan åt det håll du tittar.',
  introCompassAim: 'Kompass, för att veta vart du pekar med telefonen.',
  introCompassPitch: 'Rörelsesensorer, för att veta vart du pekar, uppåt eller nedåt.',
  introPrivacy: '',
  introAsk: 'Telefonen kan fråga om lov. Välj då Tillåt.',
  introButton: 'Tillåt och starta',
  compassTapTitle: 'Slå på kompassen',
  compassTapBody: 'Webbläsaren behöver ett tryck innan den delar kompassen.',
  compassTapButton: 'Slå på kompassen',

  requestingTitle: 'Hämtar din plats',
  requestingBody: 'Om webbläsaren frågar om din plats, tryck på Tillåt.',
  requestingCompassTitle: 'Slår på kompassen',
  requestingCompassBody: 'Om webbläsaren frågar om rörelse och orientering, tryck på Tillåt.',
  waitingTitle: 'Söker din position',
  waitingBody: 'Det kan ta upp till en minut. Stå utomhus med fri sikt mot himlen.',
  waitingLongBody: 'Söker fortfarande. Gå bort från höga hus och träd och håll telefonen still en stund. Kontrollera att platstjänster är på i telefonens inställningar.',

  locationDeniedTitle: 'Platsen är inte tillåten',
  locationDeniedBody: '{App} fungerar inte utan din plats. Tillåt den så här och tryck sedan på Försök igen:',
  locationBlockedTitle: 'Platsen fungerar inte här',
  locationBlockedBody: 'Sidan visas inuti en annan sida som inte tillåter plats. Öppna sidan direkt i webbläsaren.',
  compassDeniedTitle: 'Kompassen är inte tillåten',
  compassDeniedBody: 'Tillåt rörelse och orientering så här och tryck sedan på Försök igen:',
  compassDeniedBodyIos: 'Webbläsaren frågar bara en gång per besök, så det hjälper inte att försöka igen här. Gör så här:',
  compassMissingTitle: 'Ingen kompassignal',
  compassMissingBody: 'Telefonen skickade ingen kompassdata. Försök igen och kontrollera inställningarna nedan.',
  compassNoNorthTitle: 'Kompassen hittar inte norr',
  compassNoNorthBody: 'Webbläsaren delar rörelser men inte var norr är. Det händer ofta när ett integritetsskydd blockerar sensorer.',
  insecureTitle: 'Säker anslutning krävs',
  insecureBody: 'Plats och kompass fungerar bara på sidor som öppnas med https://.',
  unsupportedTitle: 'Sensorer saknas',
  unsupportedBody: 'Den här webbläsaren kan inte dela plats eller riktning. Prova en annan webbläsare i telefonen.',
  desktopTitle: 'Använd telefonen',
  desktopBody: '{App} används utomhus med en telefon. Öppna sidan i telefonen för plats och kompass.',
  noGpsTitle: 'Enheten saknar GPS',
  noGpsBody: 'Den vet bara ungefär var du är (±{accuracy}\u00a0m), utifrån wifi eller internetanslutningen. {App} behöver en telefon med GPS.',
  noCompassDeviceTitle: 'Enheten saknar kompass',
  noCompassDeviceBody: '{App} behöver veta åt vilket håll du pekar. Öppna sidan i en telefon.',

  stepsLocationIos: [
    'Tryck på ”aA” (eller sidikonen) i adressfältet.',
    'Välj Webbplatsinställningar → Plats → Tillåt.',
    'Hjälper inte det: Inställningar → Integritet och säkerhet → Platstjänster ska vara på, och webbläsaren ska ha ”När appen används”.',
  ],
  stepsLocationAndroid: [
    'Tryck på ikonen till vänster om webbadressen.',
    'Öppna Behörigheter (eller Webbplatsinställningar) → Plats → Tillåt.',
    'Kontrollera att Plats är påslaget i telefonens snabbinställningar.',
  ],
  stepsLocationOther: [
    'Öppna webbläsarens inställningar för den här sidan.',
    'Tillåt Plats och kontrollera att platstjänster är på i telefonen.',
  ],
  stepsCompassIos: [
    'Stäng fliken.',
    'Öppna sidan igen och tryck på Tillåt när den frågar om rörelse och orientering.',
    'Frågar den inte: stäng webbläsaren helt och öppna sidan igen.',
  ],
  stepsCompassIosRetry: [
    'Tryck på Försök igen.',
    'Hjälper inte det: stäng fliken, öppna sidan igen och tryck på Tillåt om den frågar om rörelse och orientering.',
    'Frågar den fortfarande inte: stäng webbläsaren helt och öppna sidan igen.',
  ],
  stepsCompassAndroid: [
    'Tryck på ikonen till vänster om webbadressen.',
    'Öppna Behörigheter (eller Webbplatsinställningar) → Rörelsesensorer → Tillåt.',
    'Om webbläsaren har ett integritetsskydd för sidan: stäng av det.',
  ],
  stepsCompassOther: [
    'Öppna webbläsarens inställningar för sidan och tillåt rörelsesensorer.',
    'Om webbläsaren har ett integritetsskydd för sidan: stäng av det.',
  ],

  calibrateTitle: 'Kalibrera kompassen',
  calibrateBody: 'Rita en stor åtta i luften med telefonen, några gånger. Håll dig borta från metall, bilar och annan elektronik.',
  calibrateUnsure: 'Kompassen är fortfarande osäker. Fortsätt.',
  calibrateGood: 'Kompassen ser bra ut (±{degrees}°).',
  alignTitle: 'Peka mot norr',
  alignBody: 'Bara om du vet exakt var norr är: rikta telefonen dit och tryck på länken.',

  tryAgain: 'Försök igen',
  continueAnyway: 'Fortsätt ändå',
  continueWithoutCompass: 'Fortsätt utan kompass',
  done: 'Klar',
  calibrateButton: 'Kalibrera',
  alignButton: 'Här är norr',
  close: 'Stäng',

  barSearching: 'Söker GPS…',
  barWeak: 'Svag GPS (±{accuracy}\u00a0m). Gå till en öppen plats.',
  barStale: 'Tappade GPS-signalen. Väntar på ny position…',
  barFlatter: 'Håll telefonen plant, som en bricka.',
  barHoldUp: 'Håll upp telefonen framför dig.',
  barHoldLower: 'Sänk telefonen lite.',
  barCompassStale: 'Kompassen pausad. Rör telefonen lite.',
  barCalibrate: 'Kompassen osäker. Tryck för att kalibrera.',
  barCourse: 'Riktningen följer hur du går (ingen kompass).',
  barNoCompass: 'Utan kompass.',
  barNoCompassLong: 'Utan kompass. Tryck för hjälp.',
  barCoarse: 'Bara ungefärlig position (±{accuracy}\u00a0m). Enheten saknar GPS.',
  barNoCompassDevice: 'Enheten saknar kompass.',
  barAligned: 'Norr är inställt. Tryck för att ångra.',
};

export const languages: Record<string, Texts> = { en, sv };

type DeepPartial<T> = { [K in keyof T]?: T[K] extends string[] ? string[] : T[K] extends object ? Partial<T[K]> : T[K] };
export type TextOverrides = DeepPartial<Texts>;

/** Texts for a language ("en" default), with project overrides applied. */
export function getTexts(lang = 'en', overrides: TextOverrides = {}): FullTexts {
  const base = languages[lang] ?? en;
  // Keys added later fall back to English, so an older custom language keeps working.
  const added = Object.fromEntries(NEW_KEYS.map(key => [key, en[key]]));
  return { ...added, ...base, ...overrides, lamp: { searching: base.lamp.busy, ...base.lamp, ...(overrides.lamp ?? {}) } } as FullTexts;
}

const NEW_KEYS: NewKeys[] = ['introAsk', 'waitingLongBody', 'compassDeniedBodyIos', 'stepsCompassIosRetry', 'calibrateUnsure', 'calibrateGood', 'barNoCompassLong', 'barAligned'];

/**
 * Replace {placeholders}. Unless given itself, {App} is {app}, with a capital first letter
 * only for a built-in default name ("this app" → "This app"); a project's own name is kept
 * as written ("eBird").
 */
export const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (key in values) return String(values[key]);
    if (key === 'App' && 'app' in values) {
      const app = String(values.app);
      return Object.values(languages).some(l => l.app === app) ? app.charAt(0).toUpperCase() + app.slice(1) : app;
    }
    return match;
  });
