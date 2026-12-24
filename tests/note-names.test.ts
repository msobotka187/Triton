import { expect, test } from 'vitest';
import { namesIn, withRoom } from '../src/note-names';

const note = (id: string, step: string, name = '', more = '') =>
  `<note id="${id}"${name && ` data-name="${name}"`}>${more}<pitch><step>${step}</step><octave>4</octave></pitch><duration>1</duration></note>`;

test('finds the names that are written into a sheet', () => {
  const names = namesIn(note('a', 'C', 'under') + note('b', 'D') + note('c', 'E', 'row'));
  expect([...names].map(([id, { pitch, style }]) => [id, pitch.step, style])).toEqual([['a', 'C', 'under'], ['c', 'E', 'row']]);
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
  const lines = (style: string, stem: string) => {
    const chord = ['F', 'G', 'A'].map((step, i) => note(step, step, style, i ? '<chord/>' : `<stem>${stem}</stem>`).replace('>4<', '>5<'));
    return withRoom(chord.join(''), 'en').split('<lyric ').length - 1;
  };
  expect([lines('under', 'up'), lines('under', 'down'), lines('row', 'up')]).toEqual([1, 2, 2]);
});
