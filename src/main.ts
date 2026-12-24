import '@fontsource-variable/bricolage-grotesque/wght.css';
import { Audio } from './audio';
import { Dial } from './dial';
import { STRINGS } from './i18n';
import { ICONS, SKY } from './icons';
import { ALL_NOTES } from './melodies';
import { Menu, showStar } from './menu';
import { Pianos } from './pianos';
import { SettingsMenu } from './settings-menu';
import { loadSettings, saveSettings, TEMPO, type Settings } from './settings';
import { SheetPage } from './sheet-page';
import { Sheets } from './sheets';
import { songById, songOf, type Song } from './songs';
import { loadMusicFont } from './staff';
import { Trainer } from './trainer';
import { fitToWindow } from './zoom';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

for (const place of document.querySelectorAll<HTMLElement>('[data-icon]')) {
  place.insertAdjacentHTML('afterbegin', ICONS[place.dataset.icon as keyof typeof ICONS]);
}

fitToWindow();
window.addEventListener('resize', fitToWindow);

const settings = loadSettings();
const audio = new Audio(() => trainer.notice(STRINGS[settings.language].synth));
const pianos = new Pianos();
const proPage = {
  press: (midi: number) => sheetPage.press(midi),
  letGo: (midi: number) => sheetPage.letGo(midi),
  notice: (text: string) => sheetPage.notice(text),
};
const trainer = new Trainer(settings, pianos, audio, proPage, () => saveSettings(settings));
const sheets = new Sheets();
const sheetPage = new SheetPage(settings, sheets, audio, {
  onRemoved: (id) => {
    if (settings.favourites.includes(id)) toggleFavourite(id);
    location.hash = '#/';
  },
  onPractice: (practice) => {
    settings.practice = practice;
    saveSettings(settings);
  },
  onTempo: (tempo) => {
    settings.tempo = tempo;
    saveSettings(settings);
    dial.show(tempo);
    $('bpm').textContent = `${tempo} bpm`;
  },
});
const menu = new Menu(settings, sheets, toggleFavourite);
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
  onPiano: () => trainer.changePiano(),
  onCalibrate: calibrate,
});
const dial = new Dial($('tempo'), TEMPO, (tempo) => {
  settings.tempo = tempo;
  saveSettings(settings);
  showTempo();
});

/**
 * The song in the address, such as #/song/twinkle, or one of the player's own
 * sheets, such as #/sheet/sheet-1x2y3z. Undefined for the menu.
 */
function songInAddress(): Song | undefined {
  const [, kind, id] = /^#\/(song|sheet)\/(.*)/.exec(location.hash) ?? [];
  if (kind !== 'sheet') return id ? songById(id) : undefined;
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

function showPage() {
  const song = songInAddress();
  const wasOpen = document.body.dataset.page;
  if (wasOpen === 'menu') menu.leave();
  trainer.close();
  sheetPage.close();
  const pro = Boolean(song) && modeOf(song) === 'pro';
  document.body.dataset.page = song ? 'song' : 'menu';
  document.body.classList.toggle('is-sheet', pro);
  trainer.usePro(pro);
  showMode();
  if (!song) menu.enter();
  else if (pro) {
    void sheetPage.open(song);
    showStarOf(song.id);
  } else trainer.open(song);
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
  const strings = STRINGS[language];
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
  $<HTMLInputElement>('search').placeholder = strings.search;
  settingsMenu.render();
  trainer.relabel();
  sheetPage.relabel();
  showMode();
  menu.render();
}

function showTheme() {
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.palette = settings.palette;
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
  $('bpm').textContent = `${settings.tempo} bpm`;
}

function showMetronome() {
  audio.setMetronome(settings.metronome);
  $('metronome').setAttribute('aria-pressed', String(settings.metronome));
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
  if (settings.metronome && !songInAddress()) void audio.sampleClick();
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
