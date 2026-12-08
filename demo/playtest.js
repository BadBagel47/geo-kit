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
];

/**
 * Starts Playtest and the Recorder when this browser has a tester link. Returns a function
 * that marks a problem in the recording, or null when Playtest is not running.
 */
export async function startGeoKitPlaytest({ kit, setup, version }) {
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
      return {
        geoKit: { version, mode: setup.mode, north: setup.north, lang: setup.lang, simulated: setup.sim },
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
        },
        ...stats.summary(performance.now()),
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
