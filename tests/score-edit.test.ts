import { describe, expect, it } from 'vitest';
import { contextsOf, infosOf, join, split, type Info, type SheetText, type Value } from '../src/notation';
import { ScoreEdit, type Outcome } from '../src/score-edit';

const attributes = (extra = '') =>
  `<attributes><divisions>4</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef>${extra}</attributes>`;
const note = (pitch: string, duration: number, type: string, more = '', staff = 1) => {
  const [, step, sign, octave] = /^([A-G])([#b]?)(\d)$/.exec(pitch)!;
  const alter = sign ? `<alter>${sign === '#' ? 1 : -1}</alter>` : '';
  return `<note><pitch><step>${step}</step>${alter}<octave>${octave}</octave></pitch><duration>${duration}</duration><voice>${staff * 4 - 3}</voice><type>${type}</type><staff>${staff}</staff>${more}</note>`;
};
const chord = (text: string) => text.replace('<note>', '<note><chord/>');
const bar = (body: string, number = 1) => `<measure number="${number}">${body}</measure>`;
const sheet = (...bars: string[]) => split(`<score-partwise><part-list/><part id="P1">${bars.join('\n')}</part></score-partwise>`);
const QUARTERS = ['C4', 'D4', 'E4', 'F4'].map((pitch) => note(pitch, 4, 'quarter')).join('');
const LEFT = `<backup><duration>16</duration></backup>${note('C3', 16, 'whole', '', 2)}`;

const edit = (text: SheetText) => new ScoreEdit(text, contextsOf(text));
const infos = (text: SheetText, index = 0) => infosOf(text.bars[index], index, contextsOf(text)[index]);
const shown = (all: Info[]) =>
  all
    .filter(({ hidden }) => !hidden)
    .map(({ pitch, type, dots }) => (pitch ? pitch.step + ({ '-1': 'b', 1: '#' }[pitch.alter] ?? '') + pitch.octave : 'rest') + ' ' + (type || 'bar') + '.'.repeat(dots))
    .join(', ');
const right = ({ text }: Outcome, index = 0) => shown(infos(text, index).filter(({ staff }) => staff === 1));
const value = (type: Value['type'], dots = 0): Value => ({ type, dots });

describe('reading', () => {
  it('gives every note the id it is drawn with', () => {
    const text = sheet(bar(attributes() + QUARTERS + LEFT), bar(note('G4', 16, 'whole')));
    expect(infos(text).map(({ id }) => id)).toEqual(['n0-0', 'n0-1', 'n0-2', 'n0-3', 'n0-4']);
    expect(join(text)).toContain('<note id="n1-0">');
  });

  it('counts time finely enough for the shortest notes', () => {
    const text = split('<part id="P1"><measure><attributes><divisions>12</divisions></attributes><note><rest/><duration>12</duration></note></measure></part>');
    expect(text.bars[0]).toContain('<divisions>48</divisions>');
    expect(text.bars[0]).toContain('<duration>48</duration>');
  });
});

describe('pitch', () => {
  const text = sheet(bar(attributes() + QUARTERS + LEFT));

  it('moves by half tones and octaves', () => {
    expect(right(edit(text).shift(['n0-0', 'n0-2'], 1))).toBe('C#4 quarter, D4 quarter, F4 quarter, F4 quarter');
    expect(right(edit(text).shift(['n0-1'], -1))).toBe('C4 quarter, Db4 quarter, E4 quarter, F4 quarter');
    expect(right(edit(text).shift(['n0-3'], -12))).toBe('C4 quarter, D4 quarter, E4 quarter, F3 quarter');
  });

  it('writes the signs that are needed, and takes back others', () => {
    const twice = sheet(bar(attributes() + note('C4', 4, 'quarter') + note('C4', 4, 'quarter') + note('D4', 8, 'half')));
    const { text: once } = edit(twice).alter(['n0-0'], 1);
    expect(once.bars[0].match(/<accidental>\w+/g)).toEqual(['<accidental>sharp', '<accidental>natural']);
    const { text: both } = edit(once).alter(['n0-1'], 1);
    expect(both.bars[0].match(/<accidental>\w+/g)).toEqual(['<accidental>sharp']);
  });

  it('moves tied notes together, also in the next bar', () => {
    const tied = sheet(
      bar(attributes() + note('C4', 16, 'whole', '<notations><tied type="start"/></notations>').replace('<voice>', '<tie type="start"/><voice>')),
      bar(note('C4', 16, 'whole', '<notations><tied type="stop"/></notations>').replace('<voice>', '<tie type="stop"/><voice>')),
    );
    const done = edit(tied).shift(['n1-0'], 2);
    expect([right(done), right(done, 1)]).toEqual(['D4 whole', 'D4 whole']);
    expect(done.selected).toEqual(['n1-0']);
  });

  it('stays on the piano', () => {
    const high = sheet(bar(attributes() + note('C8', 16, 'whole')));
    expect(right(edit(high).shift(['n0-0'], 1))).toBe('C8 whole');
  });
});

describe('length', () => {
  const text = sheet(bar(attributes() + QUARTERS + LEFT));

  it('leaves a rest after a shorter note', () => {
    const done = edit(text).resize(['n0-1'], value('eighth'));
    expect(right(done)).toBe('C4 quarter, D4 eighth, rest eighth, E4 quarter, F4 quarter');
    expect(done.selected).toEqual(['n0-1']);
  });

  it('takes from what follows for a longer one', () => {
    expect(right(edit(text).resize(['n0-1'], value('half')))).toBe('C4 quarter, D4 half, F4 quarter');
    expect(right(edit(text).dot(['n0-1'], true))).toBe('C4 quarter, D4 quarter., rest eighth, F4 quarter');
  });

  it('does not go over the end of the bar', () => {
    const done = edit(text).resize(['n0-3'], value('half'));
    expect(done.obstacle).toBe('room');
    expect(done.text).toBe(text);
  });

  it('changes several without one taking from the other', () => {
    expect(right(edit(text).resize(['n0-0', 'n0-1', 'n0-2', 'n0-3'], value('eighth')))).toBe(
      'C4 eighth, rest eighth, D4 eighth, rest eighth, E4 eighth, rest eighth, F4 eighth, rest eighth',
    );
    expect(right(edit(text).resize(['n0-0', 'n0-1'], value('half')))).toBe('C4 half, D4 half');
  });

  it('joins short notes with beams', () => {
    let done = edit(text).resize(['n0-0'], value('eighth'));
    done = edit(done.text).place({ bar: 0, staff: 1, at: 8 }, value('eighth'), [{ step: 'G', alter: 0, octave: 4 }]);
    expect(right(done)).toBe('C4 eighth, G4 eighth, D4 quarter, E4 quarter, F4 quarter');
    expect(done.text.bars[0].match(/<beam number="1">\w+/g)).toEqual(['<beam number="1">begin', '<beam number="1">end']);
  });
});

describe('taking away', () => {
  const text = sheet(bar(attributes() + QUARTERS + LEFT));

  it('leaves rests, joined where that is easier to read', () => {
    expect(right(edit(text).erase(['n0-1']))).toBe('C4 quarter, rest quarter, E4 quarter, F4 quarter');
    expect(right(edit(text).erase(['n0-0', 'n0-1']))).toBe('rest half, E4 quarter, F4 quarter');
    expect(right(edit(text).erase(['n0-0', 'n0-1', 'n0-2', 'n0-3']))).toBe('rest bar');
  });

  it('keeps the rest of a chord', () => {
    const chords = sheet(bar(attributes() + note('C4', 16, 'whole') + chord(note('E4', 16, 'whole')) + chord(note('G4', 16, 'whole'))));
    const done = edit(chords).erase(['n0-0']);
    expect(right(done)).toBe('E4 whole, G4 whole');
    expect(done.text.bars[0].match(/<chord\/>/g)).toHaveLength(1);
  });

  it('hides rests', () => {
    const { text: rests } = edit(text).erase(['n0-1']);
    expect(right(edit(rests).erase(['n0-1']))).toBe('C4 quarter, E4 quarter, F4 quarter');
  });

  it('unties the other note', () => {
    const tied = sheet(
      bar(attributes() + note('C4', 16, 'whole', '<notations><tied type="start"/></notations>').replace('<voice>', '<tie type="start"/><voice>')),
      bar(note('C4', 16, 'whole', '<notations><tied type="stop"/></notations>').replace('<voice>', '<tie type="stop"/><voice>')),
    );
    const { text: done } = edit(tied).erase(['n1-0']);
    expect(done.bars.join('')).not.toMatch(/<tie/);
  });
});

describe('new notes', () => {
  const text = sheet(bar(attributes() + QUARTERS + LEFT), bar(note('G4', 16, 'whole')));
  const A4 = { step: 'A', alter: 0, octave: 4 };

  it('go into a chord where a note starts', () => {
    const done = edit(text).place({ bar: 0, staff: 1, at: 16 }, value('eighth'), [A4]);
    expect(right(done)).toBe('C4 quarter, D4 quarter, A4 quarter, E4 quarter, F4 quarter');
    expect(done.next).toEqual({ bar: 0, staff: 1, at: 32 });
  });

  it('take the place of rests', () => {
    const { text: rests } = edit(text).erase(['n0-1', 'n0-2']);
    expect(right(edit(rests).place({ bar: 0, staff: 1, at: 16 }, value('quarter'), [A4]))).toBe('C4 quarter, A4 quarter, rest quarter, F4 quarter');
  });

  it('go on in the next bar, tied', () => {
    const { text: rests } = edit(text).erase(['n0-3', 'n1-0']);
    const done = edit(rests).place({ bar: 0, staff: 1, at: 48 }, value('half'), [A4]);
    expect([right(done), right(done, 1)]).toEqual(['C4 quarter, D4 quarter, E4 quarter, A4 quarter', 'A4 quarter, rest quarter, rest half']);
    expect(done.text.bars[0]).toContain('<tied type="start"/>');
    expect(done.text.bars[1]).toContain('<tied type="stop"/>');
  });

  it('can be written on a staff that had none', () => {
    const done = edit(text).place({ bar: 1, staff: 2, at: 0 }, value('half'), [{ step: 'C', alter: 0, octave: 3 }]);
    expect(shown(infos(done.text, 1).filter(({ staff }) => staff === 2))).toBe('C3 half, rest half');
    expect(right(done, 1)).toBe('G4 whole');
  });
});

describe('triplets', () => {
  const three = '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>';
  const mark = (type: string) => `<notations><tuplet type="${type}"/></notations>`;
  const text = split(
    `<part id="P1">${bar(
      attributes().replace('<divisions>4', '<divisions>6') +
        note('C4', 2, 'eighth', three + mark('start')) +
        note('D4', 2, 'eighth', three) +
        note('E4', 2, 'eighth', three + mark('stop')) +
        note('F4', 18, 'half', '<dot/>'),
    )}</part>`,
  );

  it('keep their lengths', () => {
    const done = edit(text).resize(['n0-1'], value('quarter'));
    expect(done.obstacle).toBe('tuplet');
    expect(done.text).toBe(text);
  });

  it('get a rest for a note that is taken away, and a note back', () => {
    const gone = edit(text).erase(['n0-1']);
    expect(right(gone)).toBe('C4 eighth, rest eighth, E4 eighth, F4 half.');
    const at = infos(gone.text)[1].at;
    expect(right(edit(gone.text).place({ bar: 0, staff: 1, at }, value('quarter'), [{ step: 'G', alter: 0, octave: 4 }]))).toBe(
      'C4 eighth, G4 eighth, E4 eighth, F4 half.',
    );
  });
});

it('remembers which names are shown', () => {
  const text = sheet(bar(attributes() + QUARTERS));
  const done = edit(text).name(['n0-0', 'n0-2'], 'under');
  expect(infos(done.text).map(({ name }) => name)).toEqual(['under', null, 'under', null]);
  expect(infos(edit(done.text).name(['n0-0'], null).text).map(({ name }) => name)).toEqual([null, null, 'under', null]);
});

describe('the names of notes', () => {
  const text = sheet(bar(attributes() + QUARTERS));
  const seen = (sheet: SheetText) => infos(sheet).map(({ name, lower, moved }) => [name, lower, moved]);

  it('are written small or large, which only a note with a name remembers', () => {
    const named = edit(text).name(['n0-0', 'n0-1'], 'under', true).text;
    expect(seen(named).slice(0, 3)).toEqual([['under', true, null], ['under', true, null], [null, false, null]]);
    const large = edit(named).nameCase(['n0-1', 'n0-2'], false).text;
    expect(seen(large).slice(0, 3)).toEqual([['under', true, null], ['under', false, null], [null, false, null]]);
    // Another style leaves the letters as they are.
    expect(seen(edit(large).name(['n0-0', 'n0-1'], 'row', true).text).slice(0, 2)).toEqual([['row', true, null], ['row', false, null]]);
  });

  it('go where they are moved to, and back', () => {
    const named = edit(text).name(['n0-0', 'n0-1'], 'under').text;
    const moved = edit(named).moveNames(new Map([['n0-0', [1.234, -3]]])).text;
    expect(seen(moved)[0]).toEqual(['under', false, [1.23, -3]]);
    expect(seen(edit(moved).moveNames(new Map([['n0-0', null]])).text)[0]).toEqual(['under', false, null]);
    expect(seen(edit(moved).name(['n0-0'], 'row').text)[0]).toEqual(['row', false, null]);
    expect(join(edit(moved).name(['n0-0'], null).text)).not.toMatch(/n0-0"[^>]*data-name/);
  });

  it('stay with a note that gets another pitch', () => {
    const named = edit(edit(text).name(['n0-0'], 'under', true).text).moveNames(new Map([['n0-0', [0, 2]]])).text;
    expect(seen(edit(named).shift(['n0-0'], 12).text)[0]).toEqual(['under', true, [0, 2]]);
  });
});
