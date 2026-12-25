import '@fontsource-variable/bricolage-grotesque/wght.css';
import { Audio } from './audio';
import { ColourWheel } from './colour-wheel';
import { Dial } from './dial';
import { isHandheld } from './device';
import { EditPage } from './edit-page';
import { SYMBOLS } from './glyphs';
import { STRINGS } from './i18n';
import { EDITOR } from './i18n-editor';
import { ICONS, SKY } from './icons';
import { ALL_NOTES } from './melodies';
import { Menu, showStar } from './menu';
import { MiniPlayer, type SongPage } from './mini-player';
import { Pedal } from './pedal';
import { Pianos } from './pianos';
import { listenToKeys, PlayKey } from './play-keys';
import { ScaleMenu } from './scale-menu';
import { SettingsMenu } from './settings-menu';
import { loadSettings, saveSettings, TEMPO, type Settings } from './settings';
import { SheetPage } from './sheet-page';
import { Sheets } from './sheets';
import { songById, songOf, type Song } from './songs';
import { loadMusicFont } from './staff';
import { withoutSong } from './tags';
import { Trainer } from './trainer';
import { fitToWindow } from './zoom';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

for (const place of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  place.insertAdjacentHTML('afterbegin', ICONS[place.dataset.icon as keyof typeof ICONS]);
}

for (const place of document.querySelectorAll<HTMLElement>('[data-symbol]')) {
  place.innerHTML = SYMBOLS[place.dataset.symbol as keyof typeof SYMBOLS];
}

fitToWindow();
window.addEventListener('resize', fitToWindow);

const settings = loadSettings();
const audio = new Audio(() => trainer.notice(STRINGS[settings.language].synth));
const pianos = new Pianos();
const pedal = new Pedal(document.querySelectorAll<HTMLButtonElement>('.pedal'), audio);
for (const hide of document.querySelectorAll('.hide')) hide.addEventListener('click', () => pedal.lift());
const proPage = {
  press: (midi: number) => (editPage.isOpen ? editPage : sheetPage).press(midi),
  letGo: (midi: number) => (editPage.isOpen ? editPage : sheetPage).letGo(midi),
  notice: (text: string) => sheetPage.notice(text),
};
const scales = new ScaleMenu($('scale'));
const trainer = new Trainer(settings, pianos, audio, scales, proPage, () => saveSettings(settings));
const sheets = new Sheets((id) => settings.scales[id]);
const wheel = new ColourWheel($<HTMLDialogElement>('wheel'));
const editPage = new EditPage(settings, sheets, audio, wheel, {
  onLeave: () => leaveTo(sheetOf()),
  onRemoved: (id) => {
    if (settings.favourites.includes(id)) toggleFavourite(id);
    delete settings.scales[id];
    saveTags(withoutSong(settings.tags, id));
    location.replace('#/');
  },
  onSettings: () => saveSettings(settings),
  hearPiano: () => trainer.hearPiano(),
});
const sheetPage = new SheetPage(settings, sheets, audio, scales, {
  onScale: (id, scale) => {
    settings.scales[id] = scale;
    saveSettings(settings);
  },
  onOpening: () => {
    if (document.body.dataset.page === 'menu') menu.render();
  },
  onPractice: (practice) => {
    settings.practice = practice;
    saveSettings(settings);
  },
  onTempo: (tempo) => {
    settings.tempo = tempo;
    saveSettings(settings);
    dial.show(tempo);
  },
  onNoteSize: (size) => {
    settings.noteSize = size;
    saveSettings(settings);
  },
  onRepeat: (repeat) => {
    settings.repeat = repeat;
    saveSettings(settings);
  },
});
const menu = new Menu(settings, sheets, wheel, { onStar: toggleFavourite, onTags: saveTags });
const settingsMenu = new SettingsMenu(settings, pianos, {
  onLanguage: (language) => {
    settings.language = language;
    saveSettings(settings);
    showLanguage();
  },
  onPalette: (palette) => {
    settings.palette = palette;
    saveSettings(settings);
    showTheme();
  },
  onKeysFade: (fade) => {
    settings.keysFade = fade;
    saveSettings(settings);
    showTheme();
  },
  onStress: (stress) => {
    settings.stress = stress;
    saveSettings(settings);
    showMetronome();
    void audio.sampleClicks(2);
  },
  onPiano: () => trainer.changePiano(),
  onCalibrate: calibrate,
});
const dial = new Dial($('tempo'), $('bpm'), TEMPO, (tempo) => {
  settings.tempo = tempo;
  saveSettings(settings);
  showTempo();
});

/**
 * The song in the address, such as #/song/twinkle, or one of the player's own
 * sheets, such as #/sheet/sheet-1x2y3z, or #/edit/sheet-1x2y3z to change it.
 * Undefined for the menu.
 */
function songInAddress(): Song | undefined {
  const [, kind, id] = /^#\/(song|sheet|edit)\/(.*)/.exec(location.hash) ?? [];
  if (kind !== 'sheet' && kind !== 'edit') return id ? songById(id) : undefined;
  const sheet = sheets.byId(id);
  return sheet && songOf(sheet);
}

/** Own sheets are too much for Basic, and random notes have no sheet to play from. */
function modeOf(song: Song | undefined): Settings['mode'] {
  return song?.sheet ? 'pro' : song?.category === 'exercises' ? 'basic' : settings.mode;
}

function showMode() {
  const song = songInAddress();
  const strings = STRINGS[settings.language];
  const fixed = song?.sheet ? strings.onlyPro : song?.category === 'exercises' ? strings.onlyBasic : '';
  for (const button of document.querySelectorAll<HTMLButtonElement>('#mode button')) {
    const on = button.dataset.mode === modeOf(song);
    button.ariaPressed = String(on);
    button.disabled = Boolean(fixed) && !on;
    button.title = button.disabled ? fixed : '';
  }
}

const sheetOf = (address = location.hash) => address.replace('#/edit/', '#/sheet/');

/** The address of the sheet that is being edited, and the one before it. */
let editing = '';
let before = '';

/** Leave the editor, once the player said what to do with changes that are not saved. */
async function leaveTo(address: string) {
  if (!(await editPage.mayLeave())) return;
  // So that going back from the sheet leads to where it was opened from, and not to the editor.
  if (address === before) history.back();
  else location.replace(address);
}

/** The page whose song plays on in the menu, or is paused there. */
let behind: SongPage | null = null;

const mini = new MiniPlayer({
  onPlay: () => (behind?.playing ? behind.pause() : behind?.play()),
  onSkip: () => void skip(1),
  onClose: () => {
    trainer.close();
    sheetPage.close();
    stayBehind(null);
    playKey.leave();
  },
  onOpen: () => {
    // Back to the page where it plays, though the switch may have been moved since.
    const mode = behind === sheetPage ? 'pro' : 'basic';
    const song = behind?.current;
    if (!song || modeOf(song) === mode) return;
    settings.mode = mode;
    saveSettings(settings);
  },
});

function stayBehind(page: SongPage | null) {
  behind = page;
  trainer.behind = page === trainer;
  sheetPage.behind = page === sheetPage;
  // Both pages need their room to draw the next song, even unseen.
  document.body.dataset.behind = page === sheetPage ? 'pro' : page ? 'basic' : '';
  audio.setPractising(!page);
  showMini();
}

function showMini(playing = behind?.playing ?? false) {
  mini.show(behind, playing, settings.language);
}

/** Play the song after or before the one that plays in the menu. */
async function skip(step: 1 | -1) {
  const page = behind;
  const song = page?.beside(step);
  if (!page || !song) return;
  const opened = page.open(song);
  showMini();
  await opened;
  if (behind === page && page.current === song) page.play();
}

/** The page with a song, open or behind the menu. The keyboard plays and pauses it. */
function player(): SongPage | null {
  return [sheetPage, trainer].find(({ current }) => current) ?? null;
}

listenToKeys(player);
const playKey = new PlayKey(player, (button) => {
  if (behind && button !== 'restart') void skip(button === 'forward' ? 1 : -1);
  else $(player() === sheetPage ? `own-${button}` : button).click();
});
audio.onPlaying = (playing) => {
  // A tablet or phone has no such key, and may turn the microphone down while a sound file plays.
  if (!isHandheld()) playKey.show(playing, $('title').textContent!, $('origin').textContent!);
  if (behind) showMini(playing);
};

function showPage() {
  // Going back in the browser has to ask as well.
  if (editPage.dirty && location.hash !== editing) {
    const address = location.hash;
    history.pushState(null, '', editing);
    void leaveTo(address);
    return;
  }
  const song = songInAddress();
  const edit = Boolean(song?.sheet) && location.hash.startsWith('#/edit/');
  const pro = Boolean(song) && modeOf(song) === 'pro';
  const wasOpen = document.body.dataset.page;
  if (wasOpen === 'menu') menu.leave();
  pedal.lift();
  // A song that plays goes on in the menu, and is still there when the player comes back to it.
  const page = edit || !song ? null : pro ? sheetPage : trainer;
  const open = player();
  const stays = song ? behind !== null && page === behind && page.current?.id === song.id : behind !== null || (open?.playing && !open.performing);
  for (const other of [trainer, sheetPage]) if (!stays || other !== open) other.close();
  editPage.close();
  document.body.dataset.page = edit ? 'edit' : song ? 'song' : 'menu';
  document.body.classList.toggle('is-sheet', pro);
  stayBehind(stays && !song ? open : null);
  trainer.usePro(pro);
  showMode();
  if (!edit) before = location.hash;
  editing = edit ? location.hash : '';
  if ((edit || !song) && !behind) playKey.leave();
  if (edit) void editPage.open(song!.sheet!);
  else if (!song) menu.enter();
  else if (stays) page!.comeBack();
  else void page!.open(song);
  if (page === sheetPage) showStarOf(song!.id);
  if (song) playKey.name($('title').textContent!, $('origin').textContent!);
}

/** The trainer shows the star of its songs by itself. */
function showStarOf(id: string) {
  showStar($('star'), settings.favourites.includes(id), STRINGS[settings.language]);
}

function calibrate() {
  // Calibrating goes through all notes, which are then ready to try out.
  if (!songInAddress() || modeOf(songInAddress()) === 'pro') {
    history.pushState(null, '', `#/song/${ALL_NOTES.id}`);
    showPage();
  }
  void trainer.startCalibration();
}

function showLanguage() {
  const { language } = settings;
  const strings = { ...EDITOR[language], ...STRINGS[language] };
  document.documentElement.lang = language;
  const text = (name: string) => strings[name as 'play'];
  for (const place of document.querySelectorAll<HTMLElement>('[data-text]')) {
    place.textContent = text(place.dataset.text!);
  }
  for (const place of document.querySelectorAll<HTMLElement>('[data-label]')) {
    place.ariaLabel = text(place.dataset.label!);
    if (place instanceof HTMLButtonElement || place.id === 'back') place.title = text(place.dataset.label!);
  }
  for (const place of document.querySelectorAll<HTMLElement>('[data-hint]')) place.title = text(place.dataset.hint!);
  for (const field of document.querySelectorAll<HTMLInputElement>('[data-placeholder]')) {
    field.placeholder = text(field.dataset.placeholder!);
  }
  $<HTMLInputElement>('search').placeholder = strings.search;
  settingsMenu.render();
  trainer.relabel();
  sheetPage.relabel();
  editPage.relabel();
  showMode();
  menu.render();
  showMini();
}

function showTheme() {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.palette = settings.palette;
  document.documentElement.classList.toggle('keys-fade', settings.keysFade);
  for (const theme of ['light', 'dark'] as const) {
    const on = settings.theme === theme;
    $(theme).innerHTML = SKY[theme][on ? 'on' : 'off'];
    $(theme).setAttribute('aria-pressed', String(on));
  }
}

function chooseTheme(theme: Settings['theme']) {
  settings.theme = theme;
  saveSettings(settings);
  showTheme();
}

function showTempo() {
  audio.setTempo(settings.tempo);
  dial.show(settings.tempo);
}

function showMetronome() {
  audio.setMetronome(settings.metronome);
  audio.setStress(settings.stress);
  $('metronome').setAttribute('aria-pressed', String(settings.metronome));
}

function saveTags(tags: Settings['tags']) {
  settings.tags = tags;
  saveSettings(settings);
}

function toggleFavourite(id: string) {
  const { favourites } = settings;
  settings.favourites = favourites.includes(id) ? favourites.filter((f) => f !== id) : [...favourites, id];
  saveSettings(settings);
  trainer.relabel();
  const song = songInAddress();
  if (song) showStarOf(song.id);
  menu.render();
}

$('metronome').addEventListener('click', () => {
  settings.metronome = !settings.metronome;
  saveSettings(settings);
  showMetronome();
  // Nothing plays in the menu, so one click shows what was turned on.
  if (settings.metronome && !songInAddress()) void audio.sampleClicks(1);
});
$('mode').addEventListener('click', ({ target }) => {
  const mode = (target as Element).closest<HTMLElement>('[data-mode]')?.dataset.mode as Settings['mode'] | undefined;
  if (!mode || mode === settings.mode) return;
  settings.mode = mode;
  saveSettings(settings);
  if (songInAddress()) showPage();
  else showMode();
});
$('light').addEventListener('click', () => chooseTheme('light'));
$('dark').addEventListener('click', () => chooseTheme('dark'));
$('star').addEventListener('click', () => toggleFavourite(songInAddress()!.id));
window.addEventListener('hashchange', showPage);
// Touch only counts as a user gesture on release, so cover every kind of click.
for (const type of ['pointerdown', 'pointerup', 'keydown']) {
  document.addEventListener(type, () => void audio.start(), { capture: true });
}

showTheme();
await Promise.all([loadMusicFont(), sheets.load()]);
showLanguage();
showTempo();
showMetronome();
showPage();
