import type { Source } from './inputs';
import type { MicrophoneProblem } from './microphone';
import type { Palette } from './palettes';
import type { Kind } from './pianos';
import type { Refusal } from './sheet-file';
import type { Mode } from './theory';

export const LANGUAGES = ['en', 'de', 'cs', 'it', 'es', 'fr'] as const;
export type Language = (typeof LANGUAGES)[number];

export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  de: 'Deutsch',
  cs: 'Čeština',
  it: 'Italiano',
  es: 'Español',
  fr: 'Fr*nch',
};

/** Texts placed into the page by `data-text` and `data-label`. */
interface Labels {
  category: string;
  search: string;
  metronome: string;
  calibrate: string;
  record: string;
  /** Whether the computer sounds the keys of a piano connected by USB. */
  keySound: string;
  language: string;
  settings: string;
  close: string;
  myPianos: string;
  editPiano: string;
  pianoName: string;
  pianoKind: string;
  listenThrough: string;
  sources: Record<Source, string>;
  save: string;
  appearance: string;
  colours: string;
  /** What the colours on the piano do when a key is let go. */
  keyColours: string;
  fadeOut: string;
  goOut: string;
  toTop: string;
  light: string;
  dark: string;
  songs: string;
  backToSongs: string;
  scale: string;
  usePiano: string;
  play: string;
  pause: string;
  restart: string;
  correct: string;
  accuracy: string;
  streak: string;
  tempo: string;
  sheet: string;
  piano: string;
  /** The switch between Basic and Pro, whose names are the same in all languages. */
  mode: string;
  onlyPro: string;
  onlyBasic: string;
  /** The two ways to practise in Pro. */
  practice: string;
  correcting: string;
  correctingHint: string;
  freePlay: string;
  freePlayHint: string;
  hands: string;
  left: string;
  both: string;
  right: string;
  /** The row of boxes, one for each bar. */
  place: string;
  barOf: (bar: number, bars: number) => string;
  addSheets: string;
  editSheet: string;
  composer: string;
  nextSong: string;
  previousSong: string;
  skip: string;
  cancel: string;
}

export interface Strings extends Labels {
  all: string;
  favourites: string;
  sheets: string;
  classical: string;
  folk: string;
  christmas: string;
  exercises: string;
  folkSong: string;
  exercise: string;
  randomNotes: string;
  allNotes: string;
  hide: string;
  show: string;
  /** Notes ring on while it is down. */
  pedal: string;
  hidePiano: string;
  showPiano: string;
  addFavourite: string;
  removeFavourite: string;
  /** "song" for each plural form the language has. */
  songCount: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
  noFavourites: string;
  noSheets: string;
  /** In place of the composer, if the sheet names none. */
  ownSheet: string;
  adding: (number: number, count: number) => string;
  added: (count: number) => string;
  already: (count: number) => string;
  refused: (files: string) => string;
  refusals: Record<Refusal, string>;
  drawing: string;
  notDrawn: string;
  removeSheet: string;
  reallyRemoveSheet: string;
  noMatch: (search: string) => string;
  heard: (note: string) => string;
  heardOctave: (note: string) => string;
  tryAgain: string;
  notHeard: (notes: string) => string;
  newSet: string;
  allMatched: (count: number) => string;
  someMatched: (right: number, count: number, missed: string) => string;
  mistake: (expected: string, played: string) => string;
  more: (count: number) => string;
  inUse: string;
  choose: string;
  palettes: Record<Palette, string>;
  addPiano: string;
  removePiano: string;
  reallyRemove: string;
  calibrateAgain: string;
  calibrated: string;
  calibratedOn: (date: string) => string;
  notCalibrated: string;
  /** Instead of `notCalibrated` for a piano on a cable, which over USB needs none. */
  midiCable: string;
  kinds: Record<Kind, string>;
  calibrateTip: string;
  exactKeys: string;
  quietRoom: string;
  playKey: (note: string, number: number, count: number) => string;
  soundedLike: (note: string) => string;
  tooFew: (count: number) => string;
  inTune: string;
  offTune: (cents: number, sharp: boolean) => string;
  microphoneStopped: string;
  cableStopped: string;
  recording: string;
  saved: string;
  downloaded: string;
  microphone: Record<MicrophoneProblem, string>;
  synth: string;
}

const en: Strings = {
  category: 'Category',
  search: 'Find a song...',
  metronome: 'Metronome',
  calibrate: 'Calibrate',
  record: 'Record',
  keySound: 'Piano sound from this device',
  language: 'Language',
  settings: 'Settings',
  close: 'Close',
  myPianos: 'My pianos',
  editPiano: 'Edit piano',
  pianoName: 'Name',
  pianoKind: 'Looks like',
  listenThrough: 'Listen through',
  sources: { microphone: 'Microphone', cable: 'Cable' },
  save: 'Save',
  appearance: 'Appearance',
  colours: 'Colours',
  keyColours: 'Piano keys',
  fadeOut: 'Fade out',
  goOut: 'Go out at once',
  toTop: 'Back to top',
  light: 'Light mode',
  dark: 'Dark mode',
  songs: 'Songs',
  backToSongs: 'Back to songs',
  scale: 'Scale',
  usePiano: 'Use my piano',
  play: 'Play',
  pause: 'Pause',
  restart: 'Restart',
  correct: 'Correct',
  accuracy: 'Accuracy',
  streak: 'Streak',
  tempo: 'Tempo',
  sheet: 'Sheet music',
  piano: 'Piano',
  mode: 'Basic or Pro',
  onlyPro: 'Your own sheets are played in Pro',
  onlyBasic: 'Exercises are only in Basic',
  practice: 'Practice',
  correcting: 'Correcting',
  correctingHint: 'Waits until you play the right notes',
  freePlay: 'Free play',
  freePlayHint: 'Never waits. Right notes turn green, wrong and missed ones red',
  hands: 'Hands',
  left: 'Left',
  both: 'Both',
  right: 'Right',
  place: 'Place in the piece',
  barOf: (bar, bars) => `Bar ${bar} of ${bars}`,
  addSheets: 'Add sheets',
  editSheet: 'Edit sheet',
  composer: 'Composer',
  nextSong: 'Next song',
  previousSong: 'Previous song',
  skip: 'Skip note',
  cancel: 'Cancel',
  all: 'All songs',
  favourites: 'Favourites',
  sheets: 'My sheets',
  classical: 'Classical',
  folk: 'Folk songs',
  christmas: 'Christmas',
  exercises: 'Exercises',
  folkSong: 'Folk song',
  exercise: 'Exercise',
  randomNotes: 'Random notes',
  allNotes: 'All notes, A3 to A5',
  hide: 'Hide',
  show: 'Show',
  pedal: 'Sustain pedal',
  hidePiano: 'Hide piano',
  showPiano: 'Show piano',
  addFavourite: 'Add to favourites',
  removeFavourite: 'Remove from favourites',
  songCount: { one: 'song', other: 'songs' },
  noFavourites: 'No favourites yet. Tap the star on a song to keep it here.',
  noSheets: 'No sheets here yet. Press “Add sheets” and choose .mxl or .musicxml files.',
  ownSheet: 'My sheet',
  adding: (number, count) => `Adding sheet ${number} of ${count}...`,
  added: (count) => `Added: ${count}.`,
  already: (count) => `Already here: ${count}.`,
  refused: (files) => `Not added: ${files}.`,
  refusals: { format: 'only .mxl and .musicxml work', damaged: 'damaged file', storage: 'no room in the browser' },
  drawing: 'Drawing the sheet...',
  notDrawn: 'This sheet could not be drawn.',
  removeSheet: 'Delete sheet',
  reallyRemoveSheet: 'Really delete it?',
  noMatch: (search) => `No song matches “${search}”.`,
  heard: (note) => `Heard ${note}.`,
  heardOctave: (note) => `Heard ${note}, the right note in another octave.`,
  tryAgain: 'Try again.',
  notHeard: (notes) => `Not heard: ${notes}. Going on.`,
  newSet: 'Set finished. Here are 16 new notes.',
  allMatched: (count) => `All ${count} notes matched.`,
  someMatched: (right, count, missed) => `${right} of ${count} matched at the first try. Not matched: ${missed}.`,
  mistake: (expected, played) => `${expected} (got ${played})`,
  more: (count) => `and ${count} more`,
  inUse: 'In use',
  choose: 'Choose',
  palettes: {
    original: 'Triton',
    126: 'Honey',
    152: 'Rust',
    167: 'Ocean',
    273: 'Burgundy',
    338: 'Lavender',
    348: 'Pistachio',
  },
  addPiano: 'Add piano',
  removePiano: 'Delete piano',
  reallyRemove: 'Really delete it, with its calibration?',
  calibrateAgain: 'Calibrate again',
  calibrated: 'Calibrated',
  calibratedOn: (date) => `Calibrated ${date}`,
  notCalibrated: 'Not calibrated yet',
  midiCable: 'MIDI cable',
  kinds: {
    upright: 'Upright piano',
    brownUpright: 'Brown upright',
    grand: 'Grand piano',
    whiteGrand: 'White grand',
    harpsichord: 'Harpsichord',
    digital: 'Digital piano',
    stage: 'Stage piano',
    keyboard: 'Keyboard',
    portable: 'Portable keyboard',
    synthesizer: 'Synthesizer',
  },
  calibrateTip: 'Listening. Calibrate once for the best recognition.',
  exactKeys: 'Your piano sends its keys directly. No need to calibrate or record.',
  quietRoom: 'Best done in a quiet room.',
  playKey: (note, number, count) => `Play ${note} on your piano, ${number} of ${count}.`,
  soundedLike: (note) => `That sounded like ${note}.`,
  tooFew: (count) => `Not calibrated: at least ${count} notes are needed.`,
  inTune: 'Calibrated. Your piano is in tune.',
  offTune: (cents, sharp) => `Calibrated. Your piano is ${cents} cents ${sharp ? 'sharp' : 'flat'}, which is now allowed for.`,
  microphoneStopped: 'The microphone stopped.',
  cableStopped: 'The cable was disconnected.',
  recording: 'Recording. Press Record again to save it.',
  saved: 'Recording saved in the recordings folder.',
  downloaded: 'Recording downloaded.',
  microphone: {
    insecure: 'The microphone needs a secure page. Start the site with “npm run dev:https” and open its https address.',
    blocked: 'The browser blocked the microphone. Allow it for this page and try again.',
    missing: 'No microphone was found.',
    noCable: 'No cable was found. Plug it in and try again.',
    noKeys: 'No piano was found on a MIDI cable, which Pro needs. Plug it in, turn the piano on and try again.',
    failed: 'The microphone could not be started. Another app may be using it.',
  },
  synth: 'Piano samples could not be loaded, so a synth is playing.',
};

const de: Strings = {
  category: 'Kategorie',
  search: 'Stück suchen...',
  metronome: 'Metronom',
  calibrate: 'Kalibrieren',
  record: 'Aufnehmen',
  keySound: 'Klavierklang aus diesem Gerät',
  language: 'Sprache',
  settings: 'Einstellungen',
  close: 'Schließen',
  myPianos: 'Meine Klaviere',
  editPiano: 'Klavier bearbeiten',
  pianoName: 'Name',
  pianoKind: 'Aussehen',
  listenThrough: 'Hören über',
  sources: { microphone: 'Mikrofon', cable: 'Kabel' },
  save: 'Speichern',
  appearance: 'Darstellung',
  colours: 'Farben',
  keyColours: 'Klaviertasten',
  fadeOut: 'Langsam verblassen',
  goOut: 'Sofort erlöschen',
  toTop: 'Nach oben',
  light: 'Heller Modus',
  dark: 'Dunkler Modus',
  songs: 'Stücke',
  backToSongs: 'Zurück zu den Stücken',
  scale: 'Tonart',
  usePiano: 'Mein Klavier',
  play: 'Abspielen',
  pause: 'Pause',
  restart: 'Von vorn',
  correct: 'Richtig',
  accuracy: 'Trefferquote',
  streak: 'Serie',
  tempo: 'Tempo',
  sheet: 'Notenblatt',
  piano: 'Klavier',
  mode: 'Basic oder Pro',
  onlyPro: 'Eigene Noten werden in Pro gespielt',
  onlyBasic: 'Übungen gibt es nur in Basic',
  practice: 'Üben',
  correcting: 'Korrektur',
  correctingHint: 'Wartet, bis du die richtigen Noten spielst',
  freePlay: 'Frei',
  freePlayHint: 'Wartet nie. Richtige Noten werden grün, falsche und ausgelassene rot',
  hands: 'Hände',
  left: 'Links',
  both: 'Beide',
  right: 'Rechts',
  place: 'Stelle im Stück',
  barOf: (bar, bars) => `Takt ${bar} von ${bars}`,
  addSheets: 'Noten hinzufügen',
  editSheet: 'Noten bearbeiten',
  composer: 'Komponist',
  nextSong: 'Nächstes Stück',
  previousSong: 'Vorheriges Stück',
  skip: 'Überspringen',
  cancel: 'Abbrechen',
  all: 'Alle Stücke',
  favourites: 'Favoriten',
  sheets: 'Meine Noten',
  classical: 'Klassik',
  folk: 'Volkslieder',
  christmas: 'Weihnachten',
  exercises: 'Übungen',
  folkSong: 'Volkslied',
  exercise: 'Übung',
  randomNotes: 'Zufällige Noten',
  allNotes: 'Alle Töne, A3 bis A5',
  hide: 'Ausblenden',
  show: 'Einblenden',
  pedal: 'Haltepedal',
  hidePiano: 'Klavier ausblenden',
  showPiano: 'Klavier einblenden',
  addFavourite: 'Zu den Favoriten',
  removeFavourite: 'Aus den Favoriten entfernen',
  songCount: { one: 'Stück', other: 'Stücke' },
  noFavourites: 'Noch keine Favoriten. Tippe bei einem Stück auf den Stern, um es hier zu sammeln.',
  noSheets: 'Hier sind noch keine Noten. Drücke „Noten hinzufügen“ und wähle .mxl- oder .musicxml-Dateien.',
  ownSheet: 'Eigene Noten',
  adding: (number, count) => `Noten ${number} von ${count} werden hinzugefügt...`,
  added: (count) => `Hinzugefügt: ${count}.`,
  already: (count) => `Schon vorhanden: ${count}.`,
  refused: (files) => `Nicht hinzugefügt: ${files}.`,
  refusals: { format: 'nur .mxl und .musicxml möglich', damaged: 'Datei beschädigt', storage: 'kein Platz im Browser' },
  drawing: 'Noten werden gezeichnet...',
  notDrawn: 'Diese Noten konnten nicht gezeichnet werden.',
  removeSheet: 'Noten löschen',
  reallyRemoveSheet: 'Wirklich löschen?',
  noMatch: (search) => `Kein Stück passt zu „${search}“.`,
  heard: (note) => `${note} gehört.`,
  heardOctave: (note) => `${note} gehört, der richtige Ton in einer anderen Oktave.`,
  tryAgain: 'Versuch es noch einmal.',
  notHeard: (notes) => `Nicht gehört: ${notes}. Weiter geht’s.`,
  newSet: 'Geschafft. Hier sind 16 neue Noten.',
  allMatched: (count) => `Alle ${count} Töne erkannt.`,
  someMatched: (right, count, missed) => `${right} von ${count} beim ersten Mal erkannt. Nicht erkannt: ${missed}.`,
  mistake: (expected, played) => `${expected} (gehört: ${played})`,
  more: (count) => `und ${count} weitere`,
  inUse: 'Aktiv',
  choose: 'Wählen',
  palettes: {
    original: 'Triton',
    126: 'Honig',
    152: 'Rost',
    167: 'Ozean',
    273: 'Burgund',
    338: 'Lavendel',
    348: 'Pistazie',
  },
  addPiano: 'Klavier hinzufügen',
  removePiano: 'Klavier löschen',
  reallyRemove: 'Wirklich löschen, samt Kalibrierung?',
  calibrateAgain: 'Neu kalibrieren',
  calibrated: 'Kalibriert',
  calibratedOn: (date) => `Kalibriert am ${date}`,
  notCalibrated: 'Noch nicht kalibriert',
  midiCable: 'MIDI-Kabel',
  kinds: {
    upright: 'Klavier',
    brownUpright: 'Braunes Klavier',
    grand: 'Flügel',
    whiteGrand: 'Weißer Flügel',
    harpsichord: 'Cembalo',
    digital: 'Digitalpiano',
    stage: 'Stagepiano',
    keyboard: 'Keyboard',
    portable: 'Tragbares Keyboard',
    synthesizer: 'Synthesizer',
  },
  calibrateTip: 'Ich höre zu. Einmal kalibrieren verbessert die Erkennung.',
  exactKeys: 'Dein Klavier sendet die Tasten direkt. Kalibrieren und Aufnehmen sind unnötig.',
  quietRoom: 'Am besten in einem ruhigen Raum.',
  playKey: (note, number, count) => `Spiele ${note} auf deinem Klavier, ${number} von ${count}.`,
  soundedLike: (note) => `Das klang wie ${note}.`,
  tooFew: (count) => `Nicht kalibriert: Es braucht mindestens ${count} Töne.`,
  inTune: 'Kalibriert. Dein Klavier ist gestimmt.',
  offTune: (cents, sharp) => `Kalibriert. Dein Klavier ist ${cents} Cent zu ${sharp ? 'hoch' : 'tief'}, das wird jetzt berücksichtigt.`,
  microphoneStopped: 'Das Mikrofon wurde beendet.',
  cableStopped: 'Das Kabel wurde getrennt.',
  recording: 'Aufnahme läuft. Zum Speichern noch einmal auf Aufnehmen drücken.',
  saved: 'Aufnahme im Ordner recordings gespeichert.',
  downloaded: 'Aufnahme heruntergeladen.',
  microphone: {
    insecure: 'Das Mikrofon braucht eine sichere Seite. Starte die Seite mit „npm run dev:https“ und öffne die https-Adresse.',
    blocked: 'Der Browser hat das Mikrofon blockiert. Erlaube es für diese Seite und versuche es erneut.',
    missing: 'Es wurde kein Mikrofon gefunden.',
    noCable: 'Es wurde kein Kabel gefunden. Stecke es ein und versuche es erneut.',
    noKeys: 'Kein Klavier am MIDI-Kabel gefunden, das Pro braucht. Stecke es ein, schalte das Klavier an und versuche es erneut.',
    failed: 'Das Mikrofon ließ sich nicht starten. Vielleicht nutzt es eine andere App.',
  },
  synth: 'Die Klavierklänge konnten nicht geladen werden, daher spielt ein Synthesizer.',
};

const cs: Strings = {
  category: 'Kategorie',
  search: 'Najít skladbu...',
  metronome: 'Metronom',
  calibrate: 'Kalibrovat',
  record: 'Nahrát',
  keySound: 'Zvuk piana z tohoto zařízení',
  language: 'Jazyk',
  settings: 'Nastavení',
  close: 'Zavřít',
  myPianos: 'Moje piana',
  editPiano: 'Upravit piano',
  pianoName: 'Název',
  pianoKind: 'Vypadá jako',
  listenThrough: 'Poslouchat přes',
  sources: { microphone: 'Mikrofon', cable: 'Kabel' },
  save: 'Uložit',
  appearance: 'Vzhled',
  colours: 'Barvy',
  keyColours: 'Klávesy piana',
  fadeOut: 'Pomalu zhasnou',
  goOut: 'Zhasnou hned',
  toTop: 'Zpět nahoru',
  light: 'Světlý režim',
  dark: 'Tmavý režim',
  songs: 'Skladby',
  backToSongs: 'Zpět na skladby',
  scale: 'Stupnice',
  usePiano: 'Moje piano',
  play: 'Přehrát',
  pause: 'Pozastavit',
  restart: 'Od začátku',
  correct: 'Správně',
  accuracy: 'Přesnost',
  streak: 'Série',
  tempo: 'Tempo',
  sheet: 'Noty',
  piano: 'Piano',
  mode: 'Basic nebo Pro',
  onlyPro: 'Vlastní noty se hrají v Pro',
  onlyBasic: 'Cvičení jsou jen v Basic',
  practice: 'Cvičení',
  correcting: 'S opravou',
  correctingHint: 'Čeká, dokud nezahraješ správné noty',
  freePlay: 'Volně',
  freePlayHint: 'Nikdy nečeká. Správné noty zezelenají, špatné a vynechané zčervenají',
  hands: 'Ruce',
  left: 'Levá',
  both: 'Obě',
  right: 'Pravá',
  place: 'Místo ve skladbě',
  barOf: (bar, bars) => `Takt ${bar} z ${bars}`,
  addSheets: 'Přidat noty',
  editSheet: 'Upravit noty',
  composer: 'Skladatel',
  nextSong: 'Další skladba',
  previousSong: 'Předchozí skladba',
  skip: 'Přeskočit',
  cancel: 'Zrušit',
  all: 'Všechny skladby',
  favourites: 'Oblíbené',
  sheets: 'Moje noty',
  classical: 'Klasika',
  folk: 'Lidové písně',
  christmas: 'Vánoce',
  exercises: 'Cvičení',
  folkSong: 'Lidová píseň',
  exercise: 'Cvičení',
  randomNotes: 'Náhodné noty',
  allNotes: 'Všechny tóny, A3 až A5',
  hide: 'Skrýt',
  show: 'Zobrazit',
  pedal: 'Pravý pedál',
  hidePiano: 'Skrýt piano',
  showPiano: 'Zobrazit piano',
  addFavourite: 'Přidat k oblíbeným',
  removeFavourite: 'Odebrat z oblíbených',
  songCount: { one: 'skladba', few: 'skladby', other: 'skladeb' },
  noFavourites: 'Zatím nic oblíbeného. Klepni u skladby na hvězdičku a objeví se tady.',
  noSheets: 'Zatím tu nejsou žádné noty. Stiskni „Přidat noty“ a vyber soubory .mxl nebo .musicxml.',
  ownSheet: 'Vlastní noty',
  adding: (number, count) => `Přidávám noty ${number} z ${count}...`,
  added: (count) => `Přidáno: ${count}.`,
  already: (count) => `Už tu jsou: ${count}.`,
  refused: (files) => `Nepřidáno: ${files}.`,
  refusals: { format: 'jde jen .mxl a .musicxml', damaged: 'poškozený soubor', storage: 'v prohlížeči není místo' },
  drawing: 'Kreslím noty...',
  notDrawn: 'Tyto noty se nepodařilo nakreslit.',
  removeSheet: 'Smazat noty',
  reallyRemoveSheet: 'Opravdu smazat?',
  noMatch: (search) => `Hledání „${search}“ neodpovídá žádná skladba.`,
  heard: (note) => `Slyším ${note}.`,
  heardOctave: (note) => `Slyším ${note}, správný tón v jiné oktávě.`,
  tryAgain: 'Zkus to znovu.',
  notHeard: (notes) => `Neslyšel jsem: ${notes}. Jedeme dál.`,
  newSet: 'Hotovo. Tady je 16 nových not.',
  allMatched: (count) => `Všech ${count} tónů sedí.`,
  someMatched: (right, count, missed) => `Napoprvé sedí ${right} z ${count}. Nesedí: ${missed}.`,
  mistake: (expected, played) => `${expected} (slyšeno ${played})`,
  more: (count) => `a další (${count})`,
  inUse: 'Aktivní',
  choose: 'Vybrat',
  palettes: {
    original: 'Triton',
    126: 'Medová',
    152: 'Rezavá',
    167: 'Oceán',
    273: 'Vínová',
    338: 'Levandule',
    348: 'Pistácie',
  },
  addPiano: 'Přidat piano',
  removePiano: 'Smazat piano',
  reallyRemove: 'Opravdu smazat i s kalibrací?',
  calibrateAgain: 'Znovu zkalibrovat',
  calibrated: 'Zkalibrováno',
  calibratedOn: (date) => `Zkalibrováno ${date}`,
  notCalibrated: 'Zatím nezkalibrováno',
  midiCable: 'MIDI kabel',
  kinds: {
    upright: 'Pianino',
    brownUpright: 'Hnědé pianino',
    grand: 'Křídlo',
    whiteGrand: 'Bílé křídlo',
    harpsichord: 'Cembalo',
    digital: 'Digitální piano',
    stage: 'Stage piano',
    keyboard: 'Klávesy',
    portable: 'Přenosné klávesy',
    synthesizer: 'Syntezátor',
  },
  calibrateTip: 'Poslouchám. Pro nejlepší rozpoznávání jednou zkalibruj.',
  exactKeys: 'Piano posílá klávesy přímo. Není třeba kalibrovat ani nahrávat.',
  quietRoom: 'Nejlépe v tiché místnosti.',
  playKey: (note, number, count) => `Zahraj na svém pianu ${note}, ${number} z ${count}.`,
  soundedLike: (note) => `Znělo to jako ${note}.`,
  tooFew: (count) => `Nezkalibrováno: je potřeba alespoň ${count} tónů.`,
  inTune: 'Zkalibrováno. Tvoje piano je naladěné.',
  offTune: (cents, sharp) => `Zkalibrováno. Tvoje piano je o ${cents} centů ${sharp ? 'výš' : 'níž'}, teď se s tím počítá.`,
  microphoneStopped: 'Mikrofon se vypnul.',
  cableStopped: 'Kabel se odpojil.',
  recording: 'Nahrává se. Dalším stiskem Nahrát nahrávku uložíš.',
  saved: 'Nahrávka je uložená ve složce recordings.',
  downloaded: 'Nahrávka je stažená.',
  microphone: {
    insecure: 'Mikrofon potřebuje zabezpečenou stránku. Spusť web pomocí „npm run dev:https“ a otevři jeho adresu https.',
    blocked: 'Prohlížeč zablokoval mikrofon. Povol ho pro tuto stránku a zkus to znovu.',
    missing: 'Nenašel se žádný mikrofon.',
    noCable: 'Nenašel se žádný kabel. Zapoj ho a zkus to znovu.',
    noKeys: 'Pro potřebuje piano na MIDI kabelu a žádné se nenašlo. Zapoj ho, zapni piano a zkus to znovu.',
    failed: 'Mikrofon se nepodařilo spustit. Možná ho používá jiná aplikace.',
  },
  synth: 'Zvuky piana se nepodařilo načíst, hraje místo nich syntezátor.',
};

const it: Strings = {
  category: 'Categoria',
  search: 'Cerca un brano...',
  metronome: 'Metronomo',
  calibrate: 'Calibra',
  record: 'Registra',
  keySound: 'Suono del piano da questo dispositivo',
  language: 'Lingua',
  settings: 'Impostazioni',
  close: 'Chiudi',
  myPianos: 'I miei pianoforti',
  editPiano: 'Modifica piano',
  pianoName: 'Nome',
  pianoKind: 'Aspetto',
  listenThrough: 'Ascolta tramite',
  sources: { microphone: 'Microfono', cable: 'Cavo' },
  save: 'Salva',
  appearance: 'Tema',
  colours: 'Colori',
  keyColours: 'Tasti del piano',
  fadeOut: 'Sfumano',
  goOut: 'Si spengono subito',
  toTop: 'Torna su',
  light: 'Modalità chiara',
  dark: 'Modalità scura',
  songs: 'Brani',
  backToSongs: 'Torna ai brani',
  scale: 'Tonalità',
  usePiano: 'Il mio piano',
  play: 'Riproduci',
  pause: 'Pausa',
  restart: 'Ricomincia',
  correct: 'Corrette',
  accuracy: 'Precisione',
  streak: 'Serie',
  tempo: 'Tempo',
  sheet: 'Spartito',
  piano: 'Pianoforte',
  mode: 'Basic o Pro',
  onlyPro: 'I tuoi spartiti si suonano in Pro',
  onlyBasic: 'Gli esercizi sono solo in Basic',
  practice: 'Esercizio',
  correcting: 'Correzione',
  correctingHint: 'Aspetta finché non suoni le note giuste',
  freePlay: 'Libero',
  freePlayHint: 'Non aspetta mai. Le note giuste diventano verdi, quelle sbagliate o saltate rosse',
  hands: 'Mani',
  left: 'Sinistra',
  both: 'Entrambe',
  right: 'Destra',
  place: 'Punto del brano',
  barOf: (bar, bars) => `Battuta ${bar} di ${bars}`,
  addSheets: 'Aggiungi spartiti',
  editSheet: 'Modifica spartito',
  composer: 'Compositore',
  nextSong: 'Brano successivo',
  previousSong: 'Brano precedente',
  skip: 'Salta',
  cancel: 'Annulla',
  all: 'Tutti i brani',
  favourites: 'Preferiti',
  sheets: 'I miei spartiti',
  classical: 'Classica',
  folk: 'Canti popolari',
  christmas: 'Natale',
  exercises: 'Esercizi',
  folkSong: 'Canto popolare',
  exercise: 'Esercizio',
  randomNotes: 'Note casuali',
  allNotes: 'Tutte le note, La3–La5',
  hide: 'Nascondi',
  show: 'Mostra',
  pedal: 'Pedale di risonanza',
  hidePiano: 'Nascondi il pianoforte',
  showPiano: 'Mostra il pianoforte',
  addFavourite: 'Aggiungi ai preferiti',
  removeFavourite: 'Togli dai preferiti',
  songCount: { one: 'brano', other: 'brani' },
  noFavourites: 'Ancora nessun preferito. Tocca la stella di un brano per tenerlo qui.',
  noSheets: 'Ancora nessuno spartito. Premi “Aggiungi spartiti” e scegli file .mxl o .musicxml.',
  ownSheet: 'Spartito mio',
  adding: (number, count) => `Aggiungo lo spartito ${number} di ${count}...`,
  added: (count) => `Aggiunti: ${count}.`,
  already: (count) => `Già presenti: ${count}.`,
  refused: (files) => `Non aggiunti: ${files}.`,
  refusals: { format: 'solo .mxl e .musicxml', damaged: 'file danneggiato', storage: 'niente spazio nel browser' },
  drawing: 'Disegno lo spartito...',
  notDrawn: 'Non è stato possibile disegnare lo spartito.',
  removeSheet: 'Elimina spartito',
  reallyRemoveSheet: 'Eliminarlo davvero?',
  noMatch: (search) => `Nessun brano corrisponde a “${search}”.`,
  heard: (note) => `Ho sentito ${note}.`,
  heardOctave: (note) => `Ho sentito ${note}, la nota giusta in un’altra ottava.`,
  tryAgain: 'Riprova.',
  notHeard: (notes) => `Non sentito: ${notes}. Si continua.`,
  newSet: 'Serie finita. Ecco 16 note nuove.',
  allMatched: (count) => `Tutte le ${count} note riconosciute.`,
  someMatched: (right, count, missed) => `${right} su ${count} riconosciute al primo tentativo. Non riconosciute: ${missed}.`,
  mistake: (expected, played) => `${expected} (sentito ${played})`,
  more: (count) => `e altre ${count}`,
  inUse: 'In uso',
  choose: 'Scegli',
  palettes: {
    original: 'Triton',
    126: 'Miele',
    152: 'Ruggine',
    167: 'Oceano',
    273: 'Bordeaux',
    338: 'Lavanda',
    348: 'Pistacchio',
  },
  addPiano: 'Aggiungi piano',
  removePiano: 'Elimina piano',
  reallyRemove: 'Eliminarlo davvero, con la calibrazione?',
  calibrateAgain: 'Calibra di nuovo',
  calibrated: 'Calibrato',
  calibratedOn: (date) => `Calibrato il ${date}`,
  notCalibrated: 'Non ancora calibrato',
  midiCable: 'Cavo MIDI',
  kinds: {
    upright: 'Pianoforte verticale',
    brownUpright: 'Verticale marrone',
    grand: 'Pianoforte a coda',
    whiteGrand: 'Coda bianco',
    harpsichord: 'Clavicembalo',
    digital: 'Piano digitale',
    stage: 'Stage piano',
    keyboard: 'Tastiera',
    portable: 'Tastiera portatile',
    synthesizer: 'Sintetizzatore',
  },
  calibrateTip: 'Ti ascolto. Calibra una volta per il miglior riconoscimento.',
  exactKeys: 'Il piano invia i tasti direttamente. Non serve calibrare né registrare.',
  quietRoom: 'Meglio in una stanza silenziosa.',
  playKey: (note, number, count) => `Suona ${note} sul tuo pianoforte, ${number} di ${count}.`,
  soundedLike: (note) => `Sembrava ${note}.`,
  tooFew: (count) => `Non calibrato: servono almeno ${count} note.`,
  inTune: 'Calibrato. Il tuo pianoforte è accordato.',
  offTune: (cents, sharp) => `Calibrato. Il tuo pianoforte è ${sharp ? 'crescente' : 'calante'} di ${cents} cent, ora se ne tiene conto.`,
  microphoneStopped: 'Il microfono si è fermato.',
  cableStopped: 'Il cavo è stato scollegato.',
  recording: 'Registrazione in corso. Premi di nuovo Registra per salvarla.',
  saved: 'Registrazione salvata nella cartella recordings.',
  downloaded: 'Registrazione scaricata.',
  microphone: {
    insecure: 'Il microfono richiede una pagina sicura. Avvia il sito con “npm run dev:https” e apri il suo indirizzo https.',
    blocked: 'Il browser ha bloccato il microfono. Consentilo per questa pagina e riprova.',
    missing: 'Nessun microfono trovato.',
    noCable: 'Nessun cavo trovato. Collegalo e riprova.',
    noKeys: 'Nessun pianoforte trovato sul cavo MIDI, necessario per Pro. Collegalo, accendilo e riprova.',
    failed: 'Impossibile avviare il microfono. Forse lo sta usando un’altra app.',
  },
  synth: 'I suoni del pianoforte non si sono caricati, quindi suona un sintetizzatore.',
};

const es: Strings = {
  category: 'Categoría',
  search: 'Buscar una canción...',
  metronome: 'Metrónomo',
  calibrate: 'Calibrar',
  record: 'Grabar',
  keySound: 'Sonido del piano en este dispositivo',
  language: 'Idioma',
  settings: 'Ajustes',
  close: 'Cerrar',
  myPianos: 'Mis pianos',
  editPiano: 'Editar piano',
  pianoName: 'Nombre',
  pianoKind: 'Se parece a',
  listenThrough: 'Escuchar por',
  sources: { microphone: 'Micrófono', cable: 'Cable' },
  save: 'Guardar',
  appearance: 'Apariencia',
  colours: 'Colores',
  keyColours: 'Teclas del piano',
  fadeOut: 'Se desvanecen',
  goOut: 'Se apagan al instante',
  toTop: 'Volver arriba',
  light: 'Modo claro',
  dark: 'Modo oscuro',
  songs: 'Canciones',
  backToSongs: 'Volver a las canciones',
  scale: 'Tonalidad',
  usePiano: 'Mi piano',
  play: 'Reproducir',
  pause: 'Pausa',
  restart: 'Reiniciar',
  correct: 'Correctas',
  accuracy: 'Precisión',
  streak: 'Racha',
  tempo: 'Tempo',
  sheet: 'Partitura',
  piano: 'Piano',
  mode: 'Basic o Pro',
  onlyPro: 'Tus partituras se tocan en Pro',
  onlyBasic: 'Los ejercicios solo están en Basic',
  practice: 'Práctica',
  correcting: 'Corregir',
  correctingHint: 'Espera hasta que toques las notas correctas',
  freePlay: 'Libre',
  freePlayHint: 'Nunca espera. Las notas correctas se ponen verdes; las erróneas u omitidas, rojas',
  hands: 'Manos',
  left: 'Izquierda',
  both: 'Ambas',
  right: 'Derecha',
  place: 'Punto de la pieza',
  barOf: (bar, bars) => `Compás ${bar} de ${bars}`,
  addSheets: 'Añadir partituras',
  editSheet: 'Editar partitura',
  composer: 'Compositor',
  nextSong: 'Siguiente canción',
  previousSong: 'Canción anterior',
  skip: 'Saltar',
  cancel: 'Cancelar',
  all: 'Todas las canciones',
  favourites: 'Favoritas',
  sheets: 'Mis partituras',
  classical: 'Clásica',
  folk: 'Populares',
  christmas: 'Navidad',
  exercises: 'Ejercicios',
  folkSong: 'Canción popular',
  exercise: 'Ejercicio',
  randomNotes: 'Notas al azar',
  allNotes: 'Todas las notas, La3–La5',
  hide: 'Ocultar',
  show: 'Mostrar',
  pedal: 'Pedal de resonancia',
  hidePiano: 'Ocultar el piano',
  showPiano: 'Mostrar el piano',
  addFavourite: 'Añadir a favoritas',
  removeFavourite: 'Quitar de favoritas',
  songCount: { one: 'canción', other: 'canciones' },
  noFavourites: 'Aún no hay favoritas. Toca la estrella de una canción para guardarla aquí.',
  noSheets: 'Aún no hay partituras. Pulsa «Añadir partituras» y elige archivos .mxl o .musicxml.',
  ownSheet: 'Partitura propia',
  adding: (number, count) => `Añadiendo la partitura ${number} de ${count}...`,
  added: (count) => `Añadidas: ${count}.`,
  already: (count) => `Ya estaban: ${count}.`,
  refused: (files) => `No añadidas: ${files}.`,
  refusals: { format: 'solo .mxl y .musicxml', damaged: 'archivo dañado', storage: 'no hay espacio en el navegador' },
  drawing: 'Dibujando la partitura...',
  notDrawn: 'No se pudo dibujar esta partitura.',
  removeSheet: 'Eliminar partitura',
  reallyRemoveSheet: '¿Eliminarla de verdad?',
  noMatch: (search) => `Ninguna canción coincide con «${search}».`,
  heard: (note) => `He oído ${note}.`,
  heardOctave: (note) => `He oído ${note}, la nota correcta en otra octava.`,
  tryAgain: 'Inténtalo de nuevo.',
  notHeard: (notes) => `No se oyó: ${notes}. Seguimos.`,
  newSet: 'Serie terminada. Aquí tienes 16 notas nuevas.',
  allMatched: (count) => `Las ${count} notas reconocidas.`,
  someMatched: (right, count, missed) => `${right} de ${count} reconocidas a la primera. No reconocidas: ${missed}.`,
  mistake: (expected, played) => `${expected} (oí ${played})`,
  more: (count) => `y ${count} más`,
  inUse: 'En uso',
  choose: 'Elegir',
  palettes: {
    original: 'Triton',
    126: 'Miel',
    152: 'Óxido',
    167: 'Océano',
    273: 'Burdeos',
    338: 'Lavanda',
    348: 'Pistacho',
  },
  addPiano: 'Añadir piano',
  removePiano: 'Eliminar piano',
  reallyRemove: '¿Eliminarlo de verdad, con su calibración?',
  calibrateAgain: 'Calibrar de nuevo',
  calibrated: 'Calibrado',
  calibratedOn: (date) => `Calibrado el ${date}`,
  notCalibrated: 'Aún sin calibrar',
  midiCable: 'Cable MIDI',
  kinds: {
    upright: 'Piano vertical',
    brownUpright: 'Vertical marrón',
    grand: 'Piano de cola',
    whiteGrand: 'Cola blanco',
    harpsichord: 'Clavecín',
    digital: 'Piano digital',
    stage: 'Piano de escenario',
    keyboard: 'Teclado',
    portable: 'Teclado portátil',
    synthesizer: 'Sintetizador',
  },
  calibrateTip: 'Te escucho. Calibra una vez para reconocer mejor las notas.',
  exactKeys: 'Tu piano envía las teclas directamente. No hace falta calibrar ni grabar.',
  quietRoom: 'Mejor en una sala silenciosa.',
  playKey: (note, number, count) => `Toca ${note} en tu piano, ${number} de ${count}.`,
  soundedLike: (note) => `Sonó como ${note}.`,
  tooFew: (count) => `Sin calibrar: hacen falta al menos ${count} notas.`,
  inTune: 'Calibrado. Tu piano está afinado.',
  offTune: (cents, sharp) => `Calibrado. Tu piano está ${cents} cents ${sharp ? 'alto' : 'bajo'}, y ya se tiene en cuenta.`,
  microphoneStopped: 'El micrófono se ha detenido.',
  cableStopped: 'El cable se ha desconectado.',
  recording: 'Grabando. Pulsa Grabar otra vez para guardar.',
  saved: 'Grabación guardada en la carpeta recordings.',
  downloaded: 'Grabación descargada.',
  microphone: {
    insecure: 'El micrófono necesita una página segura. Inicia el sitio con «npm run dev:https» y abre su dirección https.',
    blocked: 'El navegador bloqueó el micrófono. Permítelo en esta página e inténtalo de nuevo.',
    missing: 'No se encontró ningún micrófono.',
    noCable: 'No se encontró ningún cable. Conéctalo e inténtalo de nuevo.',
    noKeys: 'No se encontró ningún piano en el cable MIDI, que Pro necesita. Conéctalo, enciéndelo e inténtalo de nuevo.',
    failed: 'No se pudo iniciar el micrófono. Puede que lo esté usando otra aplicación.',
  },
  synth: 'No se pudieron cargar los sonidos de piano, así que suena un sintetizador.',
};

const fr: Strings = {
  category: 'Catégorie',
  search: 'Chercher un morceau...',
  metronome: 'Métronome',
  calibrate: 'Calibrer',
  record: 'Enregistrer',
  keySound: 'Son du piano sur cet appareil',
  language: 'Langue',
  settings: 'Réglages',
  close: 'Fermer',
  myPianos: 'Mes pianos',
  editPiano: 'Modifier le piano',
  pianoName: 'Nom',
  pianoKind: 'Ressemble à',
  listenThrough: 'Écouter par',
  sources: { microphone: 'Micro', cable: 'Câble' },
  save: 'Enregistrer',
  appearance: 'Apparence',
  colours: 'Couleurs',
  keyColours: 'Touches du piano',
  fadeOut: 'S’estompent',
  goOut: 'S’éteignent aussitôt',
  toTop: 'Haut de page',
  light: 'Mode clair',
  dark: 'Mode sombre',
  songs: 'Morceaux',
  backToSongs: 'Retour aux morceaux',
  scale: 'Tonalité',
  usePiano: 'Mon piano',
  play: 'Lecture',
  pause: 'Pause',
  restart: 'Recommencer',
  correct: 'Justes',
  accuracy: 'Précision',
  streak: 'Série',
  tempo: 'Tempo',
  sheet: 'Partition',
  piano: 'Piano',
  mode: 'Basic ou Pro',
  onlyPro: 'Vos partitions se jouent en Pro',
  onlyBasic: 'Les exercices sont seulement en Basic',
  practice: 'Travail',
  correcting: 'Correction',
  correctingHint: 'Attend que vous jouiez les bonnes notes',
  freePlay: 'Libre',
  freePlayHint: 'N’attend jamais. Les notes justes deviennent vertes, les fausses et les oubliées rouges',
  hands: 'Mains',
  left: 'Gauche',
  both: 'Les deux',
  right: 'Droite',
  place: 'Position dans le morceau',
  barOf: (bar, bars) => `Mesure ${bar} sur ${bars}`,
  addSheets: 'Ajouter partitions',
  editSheet: 'Modifier la partition',
  composer: 'Compositeur',
  nextSong: 'Morceau suivant',
  previousSong: 'Morceau précédent',
  skip: 'Passer',
  cancel: 'Annuler',
  all: 'Tous les morceaux',
  favourites: 'Favoris',
  sheets: 'Mes partitions',
  classical: 'Classique',
  folk: 'Chansons populaires',
  christmas: 'Noël',
  exercises: 'Exercices',
  folkSong: 'Chanson populaire',
  exercise: 'Exercice',
  randomNotes: 'Notes au hasard',
  allNotes: 'Toutes les notes, La3–La5',
  hide: 'Masquer',
  show: 'Afficher',
  pedal: 'Pédale forte',
  hidePiano: 'Masquer le piano',
  showPiano: 'Afficher le piano',
  addFavourite: 'Ajouter aux favoris',
  removeFavourite: 'Retirer des favoris',
  songCount: { one: 'morceau', other: 'morceaux' },
  noFavourites: 'Pas encore de favoris. Touchez l’étoile d’un morceau pour le garder ici.',
  noSheets: 'Aucune partition pour l’instant. Appuyez sur « Ajouter partitions » et choisissez des fichiers .mxl ou .musicxml.',
  ownSheet: 'Ma partition',
  adding: (number, count) => `Ajout de la partition ${number} sur ${count}...`,
  added: (count) => `Ajoutées : ${count}.`,
  already: (count) => `Déjà présentes : ${count}.`,
  refused: (files) => `Non ajoutées : ${files}.`,
  refusals: { format: 'seulement .mxl et .musicxml', damaged: 'fichier endommagé', storage: 'plus de place dans le navigateur' },
  drawing: 'Dessin de la partition...',
  notDrawn: 'Impossible de dessiner cette partition.',
  removeSheet: 'Supprimer la partition',
  reallyRemoveSheet: 'Vraiment la supprimer ?',
  noMatch: (search) => `Aucun morceau ne correspond à « ${search} ».`,
  heard: (note) => `${note} entendu.`,
  heardOctave: (note) => `${note} entendu, la bonne note dans une autre octave.`,
  tryAgain: 'Réessayez.',
  notHeard: (notes) => `Pas entendu : ${notes}. On continue.`,
  newSet: 'Série terminée. Voici 16 nouvelles notes.',
  allMatched: (count) => `Les ${count} notes sont reconnues.`,
  someMatched: (right, count, missed) => `${right} sur ${count} reconnues du premier coup. Non reconnues : ${missed}.`,
  mistake: (expected, played) => `${expected} (entendu ${played})`,
  more: (count) => `et ${count} de plus`,
  inUse: 'Actif',
  choose: 'Choisir',
  palettes: {
    original: 'Triton',
    126: 'Miel',
    152: 'Rouille',
    167: 'Océan',
    273: 'Bordeaux',
    338: 'Lavande',
    348: 'Pistache',
  },
  addPiano: 'Ajouter un piano',
  removePiano: 'Supprimer le piano',
  reallyRemove: 'Vraiment le supprimer, avec son calibrage ?',
  calibrateAgain: 'Calibrer à nouveau',
  calibrated: 'Calibré',
  calibratedOn: (date) => `Calibré le ${date}`,
  notCalibrated: 'Pas encore calibré',
  midiCable: 'Câble MIDI',
  kinds: {
    upright: 'Piano droit',
    brownUpright: 'Piano droit brun',
    grand: 'Piano à queue',
    whiteGrand: 'Queue blanc',
    harpsichord: 'Clavecin',
    digital: 'Piano numérique',
    stage: 'Piano de scène',
    keyboard: 'Clavier',
    portable: 'Clavier portable',
    synthesizer: 'Synthétiseur',
  },
  calibrateTip: 'J’écoute. Calibrez une fois pour une meilleure reconnaissance.',
  exactKeys: 'Votre piano envoie ses touches directement. Inutile de calibrer ou d’enregistrer.',
  quietRoom: 'De préférence dans une pièce calme.',
  playKey: (note, number, count) => `Jouez ${note} sur votre piano, ${number} sur ${count}.`,
  soundedLike: (note) => `Cela ressemblait à ${note}.`,
  tooFew: (count) => `Non calibré : il faut au moins ${count} notes.`,
  inTune: 'Calibré. Votre piano est accordé.',
  offTune: (cents, sharp) => `Calibré. Votre piano est ${cents} cents trop ${sharp ? 'haut' : 'bas'}, c’est maintenant pris en compte.`,
  microphoneStopped: 'Le micro s’est arrêté.',
  cableStopped: 'Le câble a été débranché.',
  recording: 'Enregistrement en cours. Appuie encore sur Enregistrer pour le sauvegarder.',
  saved: 'Enregistrement sauvegardé dans le dossier recordings.',
  downloaded: 'Enregistrement téléchargé.',
  microphone: {
    insecure: 'Le micro exige une page sécurisée. Lancez le site avec « npm run dev:https » et ouvrez son adresse https.',
    blocked: 'Le navigateur a bloqué le micro. Autorisez-le pour cette page et réessayez.',
    missing: 'Aucun micro trouvé.',
    noCable: 'Aucun câble trouvé. Branchez-le et réessayez.',
    noKeys: 'Aucun piano trouvé sur le câble MIDI, nécessaire pour Pro. Branchez-le, allumez-le et réessayez.',
    failed: 'Le micro n’a pas pu démarrer. Une autre application l’utilise peut-être.',
  },
  synth: 'Les sons de piano n’ont pas pu être chargés, un synthétiseur les remplace.',
};

export const STRINGS: Record<Language, Strings> = { en, de, cs, it, es, fr };

export const countSongs = (language: Language, count: number) => {
  const { songCount } = STRINGS[language];
  return `${count} ${songCount[new Intl.PluralRules(language).select(count)] ?? songCount.other}`;
};

const SOLFEGE: Record<string, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

/**
 * A note as the language names it. `name` is a letter, then "#", "b" or nothing, or one of them twice.
 * German and Czech keep their H and B, but write signs instead of "Fis" and "Ges".
 */
export function noteName(name: string, language: Language): string {
  const letter = name[0];
  const sign = name.slice(1);
  const symbol = sign.replace(/#/g, '♯').replace(/b/g, '♭');
  if (language === 'en') return letter + symbol;
  if (language === 'de' || language === 'cs') return name === 'Bb' ? 'B' : (letter === 'B' ? 'H' : letter) + symbol;
  return (language === 'fr' && letter === 'D' ? 'Ré' : SOLFEGE[letter]) + symbol;
}

const MODES: Record<Language, Record<Mode, string>> = {
  en: { major: ' major', minor: ' minor' },
  de: { major: '-Dur', minor: '-Moll' },
  cs: { major: ' dur', minor: ' moll' },
  it: { major: ' maggiore', minor: ' minore' },
  es: { major: ' mayor', minor: ' menor' },
  fr: { major: ' majeur', minor: ' mineur' },
};

/** e.g. "F♯ minor", "f♯-Moll", "Fa♯ minore". */
export function keyName({ tonic, mode }: { tonic: string; mode: Mode }, language: Language): string {
  const name = noteName(tonic, language);
  const small = mode === 'minor' && (language === 'de' || language === 'cs');
  return (small ? name.toLowerCase() : name) + MODES[language][mode];
}

/** The key with its sharps or flats, e.g. "E major (4♯)". */
export function keyLabel(key: { tonic: string; mode: Mode; signature: number }, language: Language): string {
  const { signature } = key;
  const count = signature ? ` (${Math.abs(signature)}${signature > 0 ? '♯' : '♭'})` : '';
  return keyName(key, language) + count;
}
