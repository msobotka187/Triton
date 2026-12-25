import { expect, test } from 'vitest';
import { namesIn, textOf, withRoom } from '../src/note-names';

const note = (id: string, step: string, name = '', more = '') =>
  `<note id="${id}"${name && ` data-name="${name}"`}>${more}<pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration></note>`;

test('finds the names that are written into a sheet', () => {
  const names = namesIn(note('a', 'C', 'under') + note('b', 'D') + note('c', 'E', 'row'));
  expect([...names].map(([id, { pitch, style }]) => [id, pitch.step, style])).toEqual([['a', 'C', 'under'], ['c', 'E', 'row']]);
});

test('knows how a name is written and where it was moved to', () => {
  const [name] = namesIn(note('a', 'C', 'under" data-name-at="1.5 -2" data-name-case="lower')).values();
  expect(name).toMatchObject({ style: 'under', lower: true, moved: [1.5, -2] });
  const text = (step: string, alter: number, language: 'en' | 'cs' | 'fr') => textOf({ pitch: { step, alter, octave: 4 }, lower: true }, language);
  expect([text('F', 1, 'en'), text('B', -1, 'en'), text('B', 0, 'cs'), text('D', 0, 'fr')]).toEqual(['f♯', 'b♭', 'h', 'ré']);
});

test('keeps room for one name below another at a chord', () => {
  const xml = withRoom(note('a', 'C', 'row') + note('b', 'E', 'row', '<chord/>') + note('c', 'G'), 'en');
  const [first, second, third] = xml.split('</note>');
  expect(first.match(/<lyric[^]*/)![0]).toBe(
    '<lyric number="1" color="#FFFFFE"><text>C</text></lyric><lyric number="2" color="#FFFFFE"><text>.</text></lyric>',
  );
  expect(second + third).not.toContain('<lyric');
});

test('goes below words that are sung, and needs no room inside the notes', () => {
  const sung = '<note id="x"><lyric number="2"><text>la</text></lyric></note>';
  expect(withRoom(sung + note('a', 'C', 'under'), 'en')).toContain('<lyric number="3" color="#FFFFFE">');
  expect(withRoom(note('a', 'C', 'inside'), 'en')).toBe(note('a', 'C', 'inside'));
});

test('leaves no empty line when a sheet only names a font for sung words', () => {
  const font = '<defaults><lyric-font font-family="Edwin"/></defaults>';
  expect(withRoom(font + note('a', 'C', 'row'), 'en')).toContain('<lyric number="1" color="#FFFFFE">');
});

test('needs less room for names that begin inside the staff', () => {
  const lines = (style: string, stem: string, steps = 'FGA', octave = 5) => {
    const chord = [...steps].map((step, i) => note(step, step, style, i ? '<chord/>' : `<stem>${stem}</stem>`).replace('>4<', `>${octave}<`));
    return withRoom(chord.join(''), 'en').split('<lyric ').length - 1;
  };
  expect([lines('under', 'up'), lines('under', 'down'), lines('row', 'up')]).toEqual([1, 2, 2]);
  expect([lines('above', 'down', 'CDE', 4), lines('above', 'up', 'CDE', 4)]).toEqual([1, 2]);
});

test('keeps room on both sides of a chord with names on both', () => {
  const xml = withRoom(note('a', 'C', 'under') + note('b', 'E', 'above', '<chord/>'), 'en');
  expect(xml.match(/<lyric [^>]*>/g)).toEqual(['<lyric number="1" color="#FFFFFE">', '<lyric number="1" placement="above" color="#FFFFFE">']);
});
