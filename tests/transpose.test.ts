import { describe, expect, it } from 'vitest';
import { keysForMelody, melodyExercise } from '../src/exercises';
import { defaultKeyId, MELODIES } from '../src/melodies';
import { toMusicXml } from '../src/musicxml';
import { signaturesOf } from '../src/score';
import { keyById, type Mode } from '../src/theory';
import { inScale, keyOfSheet, transpose } from '../src/transpose';

const pitches = (xml: string) =>
  [...xml.matchAll(/<step>(\w)<\/step>(?:<alter>(-?\d+)<\/alter>)?<octave>(-?\d+)/g)].map(([, step, alter, octave]) => [step, Number(alter ?? 0), Number(octave)] as const);
const signs = (xml: string) => [...xml.matchAll(/<note[^]*?<\/note>/g)].map(([note]) => /<accidental[^>]*>([^<]+)/.exec(note)?.[1] ?? '');
const note = (step: string, alter: number, octave: number, more = '') =>
  `<note id="n"><pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch><duration>4</duration><voice>1</voice><type>quarter</type>${more}</note>`;
const key = (fifths: number) => `<attributes><key><fifths>${fifths}</fifths></key></attributes>`;
const sheet = (...bars: string[]) =>
  `<score-partwise><defaults><appearance><note-size type="cue">60</note-size></appearance></defaults><part id="P1">${bars.map((bar, i) => `<measure number="${i + 1}">${bar}</measure>`).join('')}</part></score-partwise>`;

describe('own sheets in another scale', () => {
  it('writes melodies as they are written in that scale, up to an octave', () => {
    for (const melody of MELODIES) {
      const from = keyById(defaultKeyId(melody));
      const xml = toMusicXml(melodyExercise(melody, from), from);
      for (const to of keysForMelody(melody)) {
        const moved = transpose(xml, from, to);
        const wanted = toMusicXml(melodyExercise(melody, to), to);
        expect(pitches(moved).map(([step, alter]) => step + alter), `${melody.id} ${to.id}`).toEqual(pitches(wanted).map(([step, alter]) => step + alter));
        expect(new Set(pitches(moved).map(([, , octave], i) => octave - pitches(wanted)[i][2])).size).toBe(1);
        expect(signs(moved)).toEqual(signs(wanted));
        expect(signaturesOf(moved)[0]).toBe(to.signature);
      }
    }
  });

  it('goes the shorter way, but not off the piano', () => {
    const move = (octave: number, to: string) => pitches(transpose(sheet(key(0) + note('C', 0, octave)), keyById('C-major'), keyById(to)))[0];
    expect(move(4, 'D-major')).toEqual(['D', 0, 4]);
    expect(move(4, 'Bb-major')).toEqual(['B', -1, 3]);
    expect(move(4, 'G-major')).toEqual(['G', 0, 3]);
    expect(move(8, 'D-major')).toEqual(['D', 0, 7]);
    expect(move(1, 'G-major')).toEqual(['G', 0, 1]);
    expect(move(4, 'B-major')).toEqual(['B', 0, 3]);
    expect(move(4, 'Cb-major')).toEqual(['C', -1, 4]);
  });

  it('takes changes of key along, never with more than seven signs', () => {
    const moved = transpose(sheet(key(0) + note('C', 0, 4), key(4) + note('E', 0, 4), key(-3) + note('E', -1, 4)), keyById('C-major'), keyById('B-major'));
    // B, then D♯ written as E♭, then D.
    expect(signaturesOf(moved)).toEqual([5, -3, 2]);
    expect(pitches(moved)).toEqual([['B', 0, 3], ['E', -1, 4], ['D', 0, 4]]);
  });

  it('writes a note with three signs another way, with every sign that then needs', () => {
    const moved = transpose(
      sheet(key(0) + note('F', 2, 4, '<accidental>double-sharp</accidental><stem>up</stem>') + note('F', 2, 4, '<stem>up</stem>') + note('G', 0, 4)),
      keyById('C-major'),
      keyById('C#-major'),
    );
    expect(pitches(moved).map(([step, alter]) => step + alter)).toEqual(['G1', 'G1', 'G1']);
    expect(signs(moved)).toEqual(['sharp', 'sharp', 'sharp']);
  });

  it('moves the names of chords', () => {
    const chord = '<harmony><root><root-step>F</root-step><root-alter>1</root-alter></root><kind text="m7">minor-seventh</kind><bass><bass-step>A</bass-step></bass></harmony>';
    const moved = transpose(sheet(key(2) + chord + note('A', 0, 4)), keyById('D-major'), keyById('Eb-major'));
    expect(moved).toContain('<root-step>G</root-step></root><kind text="m7">');
    expect(moved).toContain('<bass-step>B</bass-step><bass-alter>-1</bass-alter>');
  });

  it('leaves everything else as it is, and the whole sheet in its own scale', () => {
    const xml = sheet(key(1) + note('G', 0, 4, '<staff>1</staff><lyric><text>A</text></lyric>') + '<note><rest/><duration>4</duration></note>');
    expect(inScale(xml).xml).toBe(xml);
    const { key: own } = inScale(xml);
    expect(inScale(xml, own.id).xml).toBe(xml);
    const there = transpose(xml, own, keyById(own.mode === 'major' ? 'E-major' : 'C#-minor'));
    expect(there.replace(/<pitch>.*?<\/pitch>|<fifths>.*?<\/fifths>/g, '')).toBe(xml.replace(/<pitch>.*?<\/pitch>|<fifths>.*?<\/fifths>/g, ''));
  });

  it('tells major from minor by the notes', () => {
    let right = 0;
    for (const melody of MELODIES) {
      const from = keyById(defaultKeyId(melody));
      if (keyOfSheet(toMusicXml(melodyExercise(melody, from), from)).id === from.id) right++;
    }
    expect(right / MELODIES.length).toBeGreaterThan(0.9);
    const other: Record<Mode, string> = { major: 'A-minor', minor: 'A-major' };
    const xml = sheet(key(1) + note('G', 0, 4) + note('B', 0, 4) + note('D', 0, 4), note('G', 0, 3));
    expect(keyOfSheet(xml).id).toBe('G-major');
    // A scale of the other mode, from before the sheet was edited.
    expect(inScale(xml, other.major).xml).toBe(xml);
  });
});
