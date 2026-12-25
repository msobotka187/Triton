import { LANGUAGES, type Language } from './i18n';
import { isPalette, type Palette } from './palettes';
import { SIZES } from './sheet-zoom';
import { parseTags, type Tag } from './tags';
import { KEYS } from './theory';

export const TEMPO = { min: 30, max: 190, step: 5, start: 90 };
/** In Pro, where sheets of the player's own can be slower or faster than the built-in songs. */
export const SHEET_TEMPO = { ...TEMPO, min: 20, max: 240 };

export interface Settings {
  /** In Pro: wait for the right notes, let the player go on and only mark them, or keep the tempo and rate it all. */
  practice: 'correct' | 'free' | 'perform';
  /** Basic asks for one note at a time. Pro has whole sheets for both hands. */
  mode: 'basic' | 'pro';
  theme: 'light' | 'dark';
  palette: Palette;
  /** Colours on the piano fade out once a key is let go. */
  keysFade: boolean;
  language: Language;
  metronome: boolean;
  /** A song starts over after its last note. In Pro this can be a part of the sheet. */
  repeat: boolean;
  /** The first beat of a measure clicks higher than the others. */
  stress: boolean;
  /** Sound the keys of a piano connected by USB. */
  keySound: boolean;
  /** Quarter notes per minute. */
  tempo: number;
  /** How large notes are drawn: 1 is the usual size. */
  noteSize: number;
  /** Ids of starred songs. */
  favourites: string[];
  /** Scales chosen by the player, by song id. Songs not listed open in their own. */
  scales: Record<string, string>;
  /** Colours the player added for drawing on sheets, such as #7f3eb8. */
  inks: string[];
  tags: Tag[];
}

const STORE = 'piano-settings';

/** Take what is valid from stored text; anything else keeps its default. */
export function parseSettings(text: string | null, defaults: Settings): Settings {
  let stored: Partial<Record<keyof Settings, unknown>> = {};
  try {
    stored = JSON.parse(text ?? '{}') ?? {};
  } catch {
    // Damaged text counts as nothing stored.
  }
  const { mode, practice, theme, palette, language, metronome, repeat, stress, keySound, tempo, favourites, scales, inks, noteSize, keysFade, tags } = stored;
  return {
    mode: mode === 'basic' || mode === 'pro' ? mode : defaults.mode,
    practice: practice === 'correct' || practice === 'free' || practice === 'perform' ? practice : defaults.practice,
    theme: theme === 'light' || theme === 'dark' ? theme : defaults.theme,
    palette: isPalette(palette) ? palette : defaults.palette,
    keysFade: typeof keysFade === 'boolean' ? keysFade : defaults.keysFade,
    language: LANGUAGES.find((l) => l === language) ?? defaults.language,
    metronome: typeof metronome === 'boolean' ? metronome : defaults.metronome,
    repeat: typeof repeat === 'boolean' ? repeat : defaults.repeat,
    stress: typeof stress === 'boolean' ? stress : defaults.stress,
    keySound: typeof keySound === 'boolean' ? keySound : defaults.keySound,
    tempo:
      typeof tempo === 'number' && tempo >= SHEET_TEMPO.min && tempo <= SHEET_TEMPO.max ? tempo : defaults.tempo,
    noteSize:
      typeof noteSize === 'number' && noteSize >= SIZES.min && noteSize <= SIZES.max ? noteSize : defaults.noteSize,
    favourites: Array.isArray(favourites)
      ? favourites.filter((id) => typeof id === 'string')
      : defaults.favourites,
    scales:
      scales && typeof scales === 'object'
        ? Object.fromEntries(Object.entries(scales).filter(([, id]) => KEYS.some((k) => k.id === id)))
        : defaults.scales,
    inks: Array.isArray(inks) ? inks.filter((ink) => /^#[\da-f]{6}$/.test(ink)) : defaults.inks,
    tags: parseTags(tags),
  };
}

/** Kept in this browser only, separately for each address the site is opened at. */
export function loadSettings(): Settings {
  const browser = navigator.language.slice(0, 2);
  const defaults: Settings = {
    mode: 'basic',
    practice: 'correct',
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    palette: 'original',
    keysFade: true,
    language: LANGUAGES.find((l) => l === browser) ?? 'en',
    metronome: false,
    repeat: false,
    stress: true,
    keySound: true,
    tempo: TEMPO.start,
    noteSize: 1,
    favourites: [],
    scales: {},
    inks: [],
    tags: [],
  };
  try {
    return parseSettings(localStorage.getItem(STORE), defaults);
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(STORE, JSON.stringify(settings));
  } catch {
    // Storage is off or full; the settings then last until the page closes.
  }
}
