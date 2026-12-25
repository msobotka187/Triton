import { describe, expect, it } from 'vitest';
import { search, SONGS, songsWith } from '../src/songs';
import { freeColour, isPale, isTaken, makeTag, parseTags, TAG_COLOURS, tagsOf, toggleTag, withoutSong, type Tag } from '../src/tags';

const rock: Tag = { id: 'tag-1', name: 'Rock', colour: TAG_COLOURS.green, songs: ['twinkle', 'sheet-1'] };
const game: Tag = { id: 'tag-2', name: 'Pásmo', colour: TAG_COLOURS.teal, songs: ['korobeiniki', 'random'] };
const tags = [rock, game];

describe('own tags', () => {
  it('are given to songs and taken away', () => {
    expect(tagsOf('twinkle', tags)).toEqual([rock]);
    const both = toggleTag(tags, 'tag-2', 'twinkle');
    expect(tagsOf('twinkle', both).map(({ id }) => id)).toEqual(['tag-1', 'tag-2']);
    expect(toggleTag(both, 'tag-2', 'twinkle')).toEqual(tags);
    expect(withoutSong(both, 'twinkle').map(({ songs }) => songs)).toEqual([['sheet-1'], ['korobeiniki', 'random']]);
  });

  it('find their songs, exercises too, and leave out sheets that are gone', () => {
    expect(songsWith(rock).map(({ id }) => id)).toEqual(['twinkle']);
    expect(songsWith(game).map(({ id }) => id).sort()).toEqual(['korobeiniki', 'random']);
    expect(search([...SONGS], 'pasmo', {}, 'en', tags).map(({ id }) => id).sort()).toEqual(['korobeiniki', 'random']);
    expect(search([...SONGS], 'pasmo', {}, 'en')).toEqual([]);
  });

  it('have ids and names of their own', () => {
    const made = [...tags];
    for (let i = 0; i < 5; i++) made.push(makeTag(made, `New ${i}`, '#123456'));
    expect(new Set(made.map(({ id }) => id)).size).toBe(7);
    expect(isTaken(tags, 'rock')).toBe(true);
    expect(isTaken(tags, 'rock', 'tag-1')).toBe(false);
  });

  it('start with a colour that is still free', () => {
    expect(freeColour([])).toBe(TAG_COLOURS.green);
    expect(freeColour(tags)).toBe(TAG_COLOURS.blue);
    const all = Object.values(TAG_COLOURS).map((colour, i) => ({ ...rock, id: `tag-${i}`, colour }));
    expect(freeColour(all)).toBe(TAG_COLOURS.green);
    for (const colour of Object.values(TAG_COLOURS)) expect(isPale(colour), colour).toBe(false);
    expect(isPale('#ffe680')).toBe(true);
  });

  it('are read back from storage without what is damaged', () => {
    expect(parseTags(JSON.parse(JSON.stringify(tags)))).toEqual(tags);
    for (const odd of [undefined, null, 'a', {}, 3]) expect(parseTags(odd)).toEqual([]);
    const damaged = [null, 4, { ...rock, colour: 'red;x' }, { ...rock, name: ' ' }, { ...rock, id: 'all' }, rock, rock, { ...game, songs: ['a', 1] }];
    expect(parseTags(damaged)).toEqual([rock, { ...game, songs: ['a'] }]);
  });
});
