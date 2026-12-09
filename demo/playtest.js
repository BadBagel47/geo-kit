// Playtest on the test page (F-017): network-kit's Playtest panel and Recorder, so the owner's
// phone tests reach geo-kit's agent without files. Only on this test page, never in the
// library. Without a tester link nothing more is loaded and no request is made.
// The panel's texts are Swedish (network-kit), so the test list is Swedish too (owner 2026-12-07).
// Never coordinates: the summary and the recorded rows hold sensor values, statuses and GPS accuracy only.
import { startPlaytest, startRecorder, hasTesterLink } from './vendor/network-kit/client/playtest-entry.js';
import { FieldStats } from './field-stats.js';

/** network-kit's admin page (its trythis.one address; only answers from Sweden). */
export const ADMIN = 'https://nk-admin.trythis.one';

const steg = (...s) => s;
// Shown in the list next to the id, so it stays short; the details are the first step.
const where = 'Utomhus';
const outdoors = 'Stå utomhus en bit från bilar, armerade väggar och metall, med platstjänster på.';

/** The field test D-005 with D-014, as a Playtest list. Each link starts the page in the right setup. */
export const ITEMS = [
  {
    id: 'GK-1', title: 'Kartläge: telefonen platt', where,
    links: [['Öppna i kartläge', './?mode=map&lang=sv']],
    steps: steg(
      outdoors,
      'Tryck Tillåt och starta och svara ja på frågorna.',
      'Håll telefonen platt framför dig, skärmen uppåt.',
      'Vrid dig långsamt ett helt varv. Nålen ska följa med jämnt.',
      'Stanna när toppen av telefonen pekar mot något du vet riktningen till (till exempel en gata på kartan) och jämför med Heading.',
      'Luta telefonen lite framåt, bakåt och åt sidorna. Riktningen ska inte hoppa.',
      'Titta på den skuggade konen runt nålen och på Heading accuracy medan du gör det.',
    ),
    ask: ['Följde nålen med jämnt när du vred dig?', 'Hur många grader fel var den mot det du jämförde med, ungefär?', 'Hoppade riktningen när du lutade telefonen?', 'Låg det rätta hållet inom konen?'],
  },
  {
    id: 'GK-2', title: 'Siktläge: telefonen upprätt', where,
    links: [['Öppna i siktläge', './?mode=aim&lang=sv']],
    steps: steg(
      outdoors,
      'Starta och håll telefonen upprätt framför dig, som när du tar ett foto.',
      'Sikta med baksidan mot något du vet riktningen till och jämför med Heading.',
      'Vrid dig ett varv och luta telefonen lite åt sidorna, som en ratt.',
      'Sänk telefonen tills den ligger platt och se vad skärmen säger. Höj den igen.',
    ),
    ask: ['Hur många grader fel var den mot det du siktade på?', 'Hoppade riktningen när du lutade som en ratt?', 'Var tipset när telefonen låg platt begripligt?'],
  },
  {
    id: 'GK-3', title: 'Siktläge med upp och ner', where,
    links: [['Öppna med upp och ner', './?mode=aim-pitch&lang=sv']],
    steps: steg(
      outdoors,
      'Starta och sikta med baksidan mot horisonten. Up/down ska visa ungefär 0°.',
      'Sikta upp mot himlen och ner mot marken. Markören ska följa med.',
      'Sikta rakt upp en stund och sedan tillbaka mot horisonten. Riktningen ska inte snurra.',
    ),
    ask: ['Stämde upp och ner ungefär?', 'Snurrade eller hoppade riktningen när du siktade rakt upp?'],
  },
  {
    id: 'GK-4', title: 'Snabba rörelser, sedan landmärke', where,
    links: [['Öppna i siktläge', './?mode=aim&lang=sv']],
    steps: steg(
      outdoors,
      'Välj ett landmärke långt bort som du vet riktningen till (kolla på kartan).',
      'Starta och sikta på landmärket. Håll still i 5 sekunder.',
      'Sänk och höj telefonen snabbt några gånger.',
      'Vrid dig snabbt ett halvt varv åt ena hållet och tillbaka.',
      'Sikta på landmärket igen och håll helt still i 10 sekunder medan du tittar på Heading.',
      'Gör det en gång till, och skicka sedan rapporten. Sidan mäter själv hur länge riktningen kryper innan den stannar.',
    ),
    ask: ['Ungefär hur många sekunder tog det innan riktningen stannade?', 'Hur många grader fel var den sedan mot landmärket?'],
  },
  {
    id: 'GK-5', title: 'Håll helt still', where,
    links: [['Öppna i kartläge', './?mode=map&lang=sv']],
    steps: steg(
      outdoors,
      'Starta och lägg telefonen platt på något stadigt (inte en bil eller ett metallbord).',
      'Rör den inte på 30 sekunder.',
      'Titta på Heading och Stream offset en gång i slutet.',
    ),
    ask: ['Ändrades Heading trots att telefonen låg still? Hur mycket?', 'Hur bred var konen (Heading accuracy) när telefonen låg still?'],
  },
  {
    id: 'GK-6', title: 'Måltest', where: 'Utomhus, 40 m fri väg',
    links: [['Öppna i kartläge', './?mode=map&lang=sv']],
    steps: steg(
      'Stå utomhus med fri sikt mot himlen och 40 meter fri väg framför dig.',
      'Starta och vänta tills Accuracy visar under 20 m.',
      'Tryck Target 40 m ahead. Den blå pilen ska peka rakt fram.',
      'Gå mot målet och titta när At target blir yes.',
      'Gå därifrån igen tills At target blir no.',
    ),
    ask: ['Pekade den blå pilen mot målet hela vägen?', 'Blev At target yes på rätt ställe? Hur många meter fel, ungefär?', 'Blev den no igen när du gick därifrån?'],
  },
  {
    id: 'GK-7', title: 'Skärmarna för tillstånd och problem', where: 'Var som helst',
    links: [['Öppna på svenska', './?mode=map&lang=sv']],
    steps: steg(
      'Läs startskärmen. Den ska förklara varför sidan vill ha plats och rörelse.',
      'Under Tools: välj skärmar i Preview a screen och läs några av dem.',
      'Tryck Calibrate screen och följ instruktionen.',
    ),
    ask: ['Var texterna begripliga? Vad var oklart?', 'Fungerade kalibreringen?'],
  },
  {
    id: 'GK-8', title: 'Konen nära metall', where,
    links: [['Öppna i kartläge', './?mode=map&lang=sv']],
    steps: steg(
      outdoors,
      'Starta och håll telefonen platt. Notera Heading och Heading accuracy.',
      'Håll telefonen nära en bil eller ett metallräcke i 10 sekunder, utan att vrida den.',
      'Gå därifrån och håll still igen i 10 sekunder.',
    ),
    ask: ['Ändrades Heading nära metallen? Hur mycket?', 'Blev konen bredare nära metallen?', 'Blev den smal igen efteråt?'],
  },
  {
    id: 'GK-9', title: 'Himmelsmål: sikta, tappa, hitta igen', where,
    links: [['Öppna med upp och ner', './?mode=aim-pitch&lang=sv'], ['Samma, med adaptiv utjämning', './?mode=aim-pitch&lang=sv&smooth=adaptive']],
    steps: steg(
      outdoors,
      'Starta med den första länken och sikta med baksidan mot något högt upp: en trädtopp, en takkant eller månen.',
      'Håll still och tryck Target where I point under Sky target.',
      'Titta bort: vrid dig ett halvt varv och sänk telefonen.',
      'Följ pilen och texten (Turn left/right, tilt up/down) tillbaka tills det står On target.',
      'Titta var telefonen siktar när On target kommer, jämfört med det du siktade på.',
      'Håll still på målet i 10 sekunder och se hur mycket riktningen darrar.',
      'Öppna den andra länken (adaptiv utjämning; målet finns kvar) och gör om det.',
    ),
    ask: ['Ledde pilen åt rätt håll hela vägen, både i sidled och i höjd?', 'Kom On target på rätt ställe? Hur många grader fel, ungefär?', 'Blinkade On target mellan yes och no när du höll still?', 'Var riktningen stadigare med adaptiv utjämning? Kändes den seg när du vred dig?'],
  },
  {
    id: 'GK-10', title: 'Kända riktningar: kompassens fel', where: 'Utomhus, 150 m fri sikt',
    links: [['Öppna i siktläge', './?mode=aim&lang=sv']],
    steps: steg(
      outdoors,
      'Välj en plats med fri sikt, till exempel en korsning, och 3–4 föremål åt olika håll som syns därifrån och ligger minst 150 m bort: en lyktstolpe, ett hörn, en skylt, ett träd.',
      'Gå till varje föremål, vänta tills Accuracy visar under 10 m och tryck Save object here under Known direction.',
      'Gå tillbaka till platsen och vänta tills Accuracy visar under 10 m igen.',
      'Välj Object 1 under Measure against, sikta med baksidan exakt på föremålet, håll still och tryck Measure. Håll still tills det står Measured.',
      'Gör samma sak för de andra föremålen.',
      'Läs raden under knapparna: genomsnittligt fel och hur mycket resten varierar. Skicka rapporten.',
    ),
    ask: ['Var något av föremålen svårt att sikta på exakt? Vilket?', 'Stod du nära bilar, staket eller annan metall när du mätte?'],
  },
  {
    id: 'GK-11', title: 'Lås telefonen, byt app, kom tillbaka', where,
    links: [['Öppna i kartläge', './?mode=map&lang=sv']],
    steps: steg(
      outdoors,
      'Starta och vänta tills både Location och Compass visar ok.',
      'Lås telefonen i 10 sekunder och lås upp igen. Titta på Back after hiding.',
      'Byt till en annan app (till exempel kameran) i 30 sekunder och gå tillbaka.',
      'Lås telefonen i 2 minuter och lås upp igen.',
      'Ladda om sidan och se om den startar igen av sig själv.',
      'Skicka rapporten: sidan har mätt hur snabbt riktning och GPS kom tillbaka varje gång.',
    ),
    ask: ['Kom riktningen och GPS tillbaka av sig själva varje gång?', 'Behövde du trycka på något för att det skulle fungera igen? När?'],
  },
];

/** Flat parts for the report (Playtest keeps three levels): the numbers, then one line each. */
function knownParts(k) {
  if (!k) return {};
  const { list, ...numbers } = k;
  return { knownDirection: numbers, knownDirections: list };
}
function resumeParts(r) {
  if (!r) return {};
  const { list, ...numbers } = r;
  return { resume: numbers, resumes: list };
}

/**
 * Starts Playtest and the Recorder when this browser has a tester link. Returns a function
 * that marks a problem in the recording, or null when Playtest is not running.
 */
export async function startGeoKitPlaytest({ kit, setup, version, sky = () => null, known = () => null, resume = () => null }) {
  // The light entry loads nothing more without a tester link.
  if (!hasTesterLink()) return null;
  const stats = new FieldStats(performance.now());
  const feed = () => stats.update(performance.now(), kit.getState(), kit.getDiagnostics());
  kit.subscribe(feed);
  setInterval(feed, 1000);
  feed();

  const panel = await startPlaytest({
    admin: ADMIN,
    items: ITEMS,
    version,
    // What the page measured on the phone, added to every report. No coordinates.
    context: () => {
      const s = kit.getState();
      const report = kit.exportReport();
      const skyNow = sky();
      return {
        geoKit: { version, mode: setup.mode, north: setup.north, lang: setup.lang, smoothing: setup.smooth, simulated: setup.sim },
        now: {
          location: s.location?.status ?? null,
          gpsAccuracy: s.location?.fix ? Math.round(s.location.fix.accuracy) : null,
          compass: s.compass?.status ?? null,
          hint: s.compass?.hint ?? null,
          source: s.direction.source,
          heading: s.direction.heading,
          pitch: s.direction.pitch,
          north: s.direction.north,
          accuracy: s.direction.accuracy,
          accuracySource: s.direction.accuracySource,
          calibration: s.compass?.needsCalibration ?? null,
          aligned: s.compass?.aligned ?? null,
          // F-023: measured only, nothing is shown to players.
          calibrationSuspect: kit.getDiagnostics()?.calibrationSuspect?.reason ?? null,
          // F-024: the sky target as "direction, height", whether the phone is on it, degrees off
          // and how many times it was found.
          skyTarget: skyNow?.target ?? null,
          onTarget: skyNow?.onTarget ?? null,
          aimAngle: skyNow?.angle ?? null,
          targetFound: skyNow?.found ?? null,
        },
        ...stats.summary(performance.now()),
        // F-025: the compass's real error against known directions (directions only).
        ...knownParts(known()),
        // D-018 (1): coming back after the phone was locked or another app was used.
        ...resumeParts(resume()),
        frozenWindows: (report.windows ?? []).map(w => `${Math.round(w.t / 100) / 10} s ${w.reason}${w.also.length ? ` (+${w.also.length} more)` : ''}, ${w.before.length}+${w.after.length} readings`),
      };
    },
  });
  const recorder = await startRecorder({ admin: ADMIN, version });
  if (recorder) {
    // The session's outline, about one row a second, so the agent sees how a problem began.
    setInterval(() => {
      const s = kit.getState();
      const d = kit.getDiagnostics();
      recorder.record('row', {
        l: s.location?.status ?? null,
        acc: s.location?.fix ? Math.round(s.location.fix.accuracy) : null,
        c: s.compass?.status ?? null,
        hint: s.compass?.hint ?? null,
        src: s.direction.source,
        h: s.direction.heading,
        p: s.direction.pitch,
        off: d?.offset ?? null,
        cs: d?.calibrationSuspect?.reason ?? null,
        on: sky()?.onTarget ?? null,
        ang: sky()?.angle ?? null,
        hidden: document.hidden,
      });
    }, 1000);
  }
  return {
    panel,
    recorder,
    mark(note) { recorder?.record('mark', { note: note ?? null }); },
  };
}
