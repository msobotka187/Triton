import { randomExercise, melodyExercise, type Exercise } from './exercises';
import { keyName, STRINGS, type Language } from './i18n';
import { ALL_NOTES, defaultKeyId, MELODIES, type Category, type Melody } from './melodies';
import type { Settings } from './settings';
import type { Sheet } from './sheets';
import { tagsOf, type Tag } from './tags';
import { keyById, type Key } from './theory';

export const RANDOM = 'random';

/** What the menu lists: every melody, random notes, which have none, and the player's own sheets. */
export interface Song {
  id: string;
  category: Category | 'sheets';
  melody: Melody | null;
  sheet?: Sheet;
}

const entry = (melody: Melody): Song => ({ id: melody.id, category: melody.category, melody });

export const SONGS: readonly Song[] = [
  ...MELODIES.map(entry),
  { id: RANDOM, category: 'exercises', melody: null },
  entry(ALL_NOTES),
];

export const songOf = (sheet: Sheet): Song => ({ id: sheet.id, category: 'sheets', melody: null, sheet });

export const songById = (id: string) => SONGS.find((song) => song.id === id);

export const FILTERS = ['all', 'favourites', 'sheets', 'classical', 'folk', 'christmas', 'exercises'] as const;
export type Filter = (typeof FILTERS)[number];

/** Random notes and all notes are exercises, so "All songs" leaves them out. */
export function songsIn(filter: Filter, favourites: readonly string[], sheets: readonly Song[] = []): Song[] {
  const songs = [...sheets, ...SONGS];
  if (filter === 'all') return songs.filter((s) => s.category !== 'exercises');
  if (filter === 'favourites') return songs.filter((s) => favourites.includes(s.id));
  return songs.filter((s) => s.category === filter);
}

export const songsWith = (tag: Tag, sheets: readonly Song[] = []) =>
  [...sheets, ...SONGS].filter(({ id }) => tag.songs.includes(id));

/** The next song in the menu, or the next exercise after one, starting over after the last. */
export function nextSong(current: Song, songs = around(current)): Song {
  return songs[(songs.findIndex(({ id }) => id === current.id) + 1) % songs.length];
}

export const previousSong = (current: Song, songs = around(current)): Song => nextSong(current, [...songs].reverse());

const around = ({ category }: Song) => songsIn(category === 'exercises' ? 'exercises' : 'all', []);

export const addressOf = ({ id, sheet }: Song) => `#/${sheet ? 'sheet' : 'song'}/${id}`;

/** The scale the player chose for a song, or the one it comes in. */
export function keyOf({ id, melody }: Song, scales: Settings['scales']): Key {
  const chosen = scales[id] ? keyById(scales[id]) : null;
  if (!melody) return chosen ?? keyById('C-major');
  return chosen?.mode === melody.mode ? chosen : keyById(defaultKeyId(melody));
}

export const exerciseOf = ({ melody }: Song, key: Key): Exercise =>
  melody ? melodyExercise(melody, key) : randomExercise(key);

export function titleOf({ id, melody, sheet }: Song, language: Language): string {
  if (sheet) return sheet.title;
  if (id === RANDOM) return STRINGS[language].randomNotes;
  if (id === ALL_NOTES.id) return STRINGS[language].allNotes;
  return melody!.title;
}

/** Composer, or the kind of song. */
export function originOf({ category, melody, sheet }: Song, language: Language): string {
  const { folkSong, christmas, exercise, ownSheet } = STRINGS[language];
  if (sheet) return sheet.composer || ownSheet;
  if (melody?.composer) return melody.composer;
  return category === 'folk' ? folkSong : category === 'christmas' ? christmas : exercise;
}

export const detailsOf = (song: Song, scales: Settings['scales'], language: Language) =>
  song.sheet ? originOf(song, language) : `${originOf(song, language)}, ${keyName(keyOf(song, scales), language)}`;

/** Lower case without accents, so "pasli" finds "Pásli". */
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').replaceAll('♯', '#').replaceAll('♭', 'b').toLowerCase();

/** Songs with every word of the search in their title, details or tags. */
export function search(
  songs: Song[],
  text: string,
  scales: Settings['scales'],
  language: Language,
  tags: readonly Tag[] = [],
): Song[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return songs.filter((song) => {
    const names = tagsOf(song.id, tags).map(({ name }) => name);
    const where = plain([titleOf(song, language), detailsOf(song, scales, language), ...names].join(' '));
    return words.every((word) => where.includes(word));
  });
}

