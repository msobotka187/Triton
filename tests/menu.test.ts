import { describe, expect, it } from 'vitest';
import { keyLabel, keyName, LANGUAGES, noteName, STRINGS, countSongs } from '../src/i18n';
import { ALL_NOTES, defaultKeyId, MELODIES, melodyById } from '../src/melodies';
import { clicksBetween, pulseOf } from '../src/metronome';
import { parseSettings, type Settings } from '../src/settings';
import { detailsOf, FILTERS, keyOf, nextSong, previousSong, search, songById, songOf, SONGS, songsIn, titleOf } from '../src/songs';
import { betterNames } from '../src/sheets';
import { keyById, KEYS } from '../src/theory';
import { Practice, Stats } from '../src/practice';
import { melodyExercise } from '../src/exercises';

const ids = (songs: { id: string }[]) => songs.map((s) => s.id);
const find = (text: string, language: (typeof LANGUAGES)[number] = 'en') =>
  ids(search([...SONGS], text, {}, language));

describe('songs in the menu', () => {
  it('sorts every melody into a category', () => {
    const counts = Object.fromEntries(FILTERS.map((f) => [f, songsIn(f, ['twinkle', 'random']).length]));
    expect(counts).toEqual({ all: 30, favourites: 2, sheets: 0, classical: 13, folk: 12, christmas: 5, exercises: 2 });
    expect(new Set(ids([...SONGS])).size).toBe(32);
  });

  it('names a composer for classical themes only', () => {
    for (const m of MELODIES) expect(Boolean(m.composer), m.id).toBe(m.category === 'classical');
    expect(ALL_NOTES.category).toBe('exercises');
  });

  it('finds songs without accents, by composer, by key and by several words', () => {
    expect(find('pasli')).toEqual(['pasli-ovce']);
    expect(find('VALAŠI')).toEqual(['pasli-ovce']);
    expect(find('chopin')).toEqual(['nocturne']);
    expect(find('ode beethoven')).toEqual(['ode-to-joy']);
    expect(find('zzz')).toEqual([]);
    expect(find('náhodné', 'cs')).toEqual(['random']);
    expect(find('  ').length).toBe(32);
  });

  it('opens in the default key until a valid one of the same mode is chosen', () => {
    const elise = songById('fur-elise')!;
    const home = defaultKeyId(melodyById('fur-elise'));
    expect(keyOf(elise, {}).id).toBe(home);
    expect(keyOf(elise, { 'fur-elise': 'E-minor' }).id).toBe('E-minor');
    expect(keyOf(elise, { 'fur-elise': 'C-major' }).id).toBe(home);
    expect(keyOf(songById('random')!, { random: 'E-minor' }).id).toBe('E-minor');
  });

  it('describes a song in the chosen language', () => {
    expect(detailsOf(songById('pasli-ovce')!, {}, 'cs')).toBe('Lidová píseň, C dur');
    expect(titleOf(songById('random')!, 'de')).toBe('Zufällige Noten');
    expect(countSongs('cs', 3)).toBe('3 skladby');
    expect(countSongs('cs', 30)).toBe('30 skladeb');
    expect(countSongs('en', 1)).toBe('1 song');
  });
});

describe('the next song', () => {
  const round = (id: string) => {
    const seen: string[] = [];
    for (let song = songById(id)!; !seen.includes(song.id); song = nextSong(song)) seen.push(song.id);
    return seen;
  };
  it("goes through every song in the menu's order, then starts over", () => {
    const all = songsIn('all', []).map(({ id }) => id);
    expect(round(all[0])).toEqual(all);
    expect(nextSong(songById(all.at(-1)!)!).id).toBe(all[0]);
  });
  it('goes from own sheets on to the songs, and round again', () => {
    const sheets = ['a', 'b'].map((id) => songOf({ id, title: id, composer: '', opening: '', added: 0 }));
    const all = songsIn('all', [], sheets);
    expect([sheets[0], sheets[1], all.at(-1)!].map((song) => nextSong(song, all).id)).toEqual(['b', all[2].id, 'a']);
  });
  it('goes back the same way', () => {
    const all = songsIn('all', []);
    for (const song of [...all, ...songsIn('exercises', [])]) expect(previousSong(nextSong(song)).id).toBe(song.id);
    expect(previousSong(all[0]).id).toBe(all.at(-1)!.id);
  });
  it('stays with the exercises after an exercise', () => {
    expect(round('random')).toEqual(songsIn('exercises', []).map(({ id }) => id));
  });
});

describe('names in each language', () => {
  it('spells notes the local way', () => {
    const row = (name: string) => LANGUAGES.map((l) => noteName(name, l));
    expect(row('B')).toEqual(['B', 'H', 'H', 'Si', 'Si', 'Si']);
    expect(row('Bb')).toEqual(['B♭', 'B', 'B', 'Si♭', 'Si♭', 'Si♭']);
    expect(row('Eb')).toEqual(['E♭', 'E♭', 'E♭', 'Mi♭', 'Mi♭', 'Mi♭']);
    expect(row('Ab')).toEqual(['A♭', 'A♭', 'A♭', 'La♭', 'La♭', 'La♭']);
    expect(row('F#')).toEqual(['F♯', 'F♯', 'F♯', 'Fa♯', 'Fa♯', 'Fa♯']);
    expect(row('D')).toEqual(['D', 'D', 'D', 'Re', 'Re', 'Ré']);
  });

  it('spells keys the local way', () => {
    expect(keyName(keyById('F#-minor'), 'de')).toBe('f♯-Moll');
    expect(keyName(keyById('Bb-major'), 'cs')).toBe('B dur');
    expect(keyLabel(keyById('E-major'), 'en')).toBe('E major (4♯)');
    for (const l of LANGUAGES) expect(new Set(KEYS.map((k) => keyLabel(k, l))).size, l).toBe(30);
  });

  it('has a text for everything', () => {
    const shape = (o: object): string[] =>
      Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && k !== 'songCount' ? shape(v) : [k]));
    for (const l of LANGUAGES) {
      expect(shape(STRINGS[l]).sort(), l).toEqual(shape(STRINGS.en).sort());
      for (const [k, v] of Object.entries(STRINGS[l])) if (typeof v === 'string') expect(v, `${l} ${k}`).not.toBe('');
    }
  });
});

describe('stored settings', () => {
  const defaults: Settings = {
    mode: 'basic', practice: 'correct',
    theme: 'light', palette: 'original', language: 'en', metronome: false, repeat: false, stress: true, keySound: true, tempo: 90, favourites: [], scales: {}, inks: [], noteSize: 1, keysFade: true, tags: [],
  };
  it('reads back what was stored', () => {
    const stored: Settings = {
      mode: 'pro', practice: 'free',
      theme: 'dark', palette: '167', language: 'cs', metronome: true, repeat: true, stress: false, keySound: false, tempo: 120, favourites: ['twinkle'], scales: { twinkle: 'G-major' }, inks: ['#7f3eb8'], noteSize: 1.5, keysFade: false,
      tags: [{ id: 'tag-1', name: 'Rock', colour: '#c2452d', songs: ['twinkle'] }],
    };
    expect(parseSettings(JSON.stringify(stored), defaults)).toEqual(stored);
  });
  it('falls back on damaged or unknown values', () => {
    for (const text of [null, '', 'null', '{oops', '[]', '3']) expect(parseSettings(text, defaults)).toEqual(defaults);
    const odd = { theme: 'pink', palette: 'toString', language: 'xx', metronome: 'yes', keySound: 'no', tempo: 9999, favourites: 'a', scales: { a: 'H-major' } };
    expect(parseSettings(JSON.stringify(odd), defaults)).toEqual(defaults);
  });
});

describe('metronome', () => {
  const pulse = (id: string) => {
    const m = melodyById(id);
    return pulseOf(melodyExercise(m, keyById(defaultKeyId(m))));
  };
  it('counts quarters, dotted quarters or eighths, as the meter asks', () => {
    expect(pulse('twinkle')).toEqual({ beat: 1, bar: 4, pickup: 0 });
    expect(pulse('o-come-emmanuel')).toEqual({ beat: 1, bar: 4, pickup: 1 });
    for (const m of MELODIES) {
      const { beat, bar, pickup } = pulse(m.id);
      const [n, unit] = m.meter;
      expect(beat, m.id).toBe(n === 6 && unit === 8 ? 1.5 : 4 / unit);
      expect(bar % beat, m.id).toBe(0);
      expect(pickup, m.id).toBeLessThan(bar);
    }
    expect(pulseOf({ meter: null, lines: [] })).toEqual({ beat: 1, bar: 0, pickup: 0 });
  });
  it('stresses the first beat of each full measure', () => {
    const clicks = clicksBetween({ beat: 1, bar: 4, pickup: 1 }, 0, 10);
    expect(clicks.map((c) => c.at)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(clicks.filter((c) => c.stressed).map((c) => c.at)).toEqual([1, 5, 9]);
    expect(clicksBetween({ beat: 1.5, bar: 3, pickup: 0 }, 1, 6).map((c) => c.at)).toEqual([1.5, 3, 4.5]);
    expect(clicksBetween({ beat: 1, bar: 0, pickup: 0 }, 0, 3).some((c) => c.stressed)).toBe(false);
  });
});

describe('taking over from playback', () => {
  it('continues at the note where it paused, as a first attempt', () => {
    const { notes } = melodyExercise(melodyById('twinkle'), keyById('C-major'));
    const stats = new Stats();
    const practice = new Practice(notes, stats);
    practice.answer(50);
    practice.moveTo(2);
    expect(practice.answer(notes[2].midi)).toMatchObject({ correct: true });
    expect(practice.index).toBe(3);
    expect(stats.correct).toBe(1);
  });
});

describe('better names for own sheets', () => {
  const renames = [{ from: ['arcade song', ''] as [string, string], title: 'Arcade', composer: 'Somebody' }];
  it('replaces only what the file came with', () => {
    expect(betterNames({ id: 'a', title: 'arcade song', composer: '' }, renames)).toEqual({ id: 'a', title: 'Arcade', composer: 'Somebody' });
    const chosen = { id: 'a', title: 'arcade song', composer: 'Me' };
    expect(betterNames(chosen, renames)).toBe(chosen);
    const alike = [
      { id: 'a', from: ['Imagine', ''] as [string, string], title: 'First', composer: '' },
      { id: 'b', from: ['Imagine', ''] as [string, string], title: 'Second', composer: '' },
    ];
    expect(['a', 'b', 'c'].map((id) => betterNames({ id, title: 'Imagine', composer: '' }, alike).title)).toEqual(['First', 'Second', 'Imagine']);
  });
});
