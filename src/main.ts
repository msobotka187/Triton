import '@fontsource-variable/bricolage-grotesque/wght.css';
import { Audio } from './audio';
import { Dial } from './dial';
import { STRINGS } from './i18n';
import { ICONS, SKY } from './icons';
import { ALL_NOTES } from './melodies';
import { Menu } from './menu';
import { Pianos } from './pianos';
import { SettingsMenu } from './settings-menu';
import { loadSettings, saveSettings, TEMPO, type Settings } from './settings';
import { songById } from './songs';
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
const trainer = new Trainer(settings, pianos, audio, () => saveSettings(settings));
const menu = new Menu(settings, toggleFavourite);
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

/** The song in the address, such as #/song/twinkle, or undefined for the menu. */
const songInAddress = () => songById(location.hash.replace(/^#\/song\//, ''));

function showPage() {
  const song = songInAddress();
  const wasOpen = document.body.dataset.page;
  if (wasOpen === 'menu') menu.leave();
  trainer.close();
  document.body.dataset.page = song ? 'song' : 'menu';
  if (song) trainer.open(song);
  else menu.enter();
}

function calibrate() {
  // Calibrating goes through all notes, which are then ready to try out.
  if (!songInAddress()) {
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
  $<HTMLInputElement>('search').placeholder = strings.search;
  settingsMenu.render();
  trainer.relabel();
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
  menu.render();
}

$('metronome').addEventListener('click', () => {
  settings.metronome = !settings.metronome;
  saveSettings(settings);
  showMetronome();
  // Nothing plays in the menu, so one click shows what was turned on.
  if (settings.metronome && !songInAddress()) void audio.sampleClick();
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
await loadMusicFont();
showLanguage();
showTempo();
showMetronome();
showPage();
