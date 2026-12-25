import { beforeAll, describe, expect, it } from 'vitest';
import { enableLog, LOG_OFF, VerovioToolkit } from 'verovio/esm';
import createVerovioModule from 'verovio/wasm';
import { volumesOf } from '../src/dynamics';
import { barsPerBox } from '../src/bar-line';
import { melodyExercise } from '../src/exercises';
import { pulseOf, clicksBetween } from '../src/metronome';
import { MELODIES } from '../src/melodies';
import { toMusicXml } from '../src/musicxml';
import { rangeFor } from '../src/piano';
import { metersOf, readScore, signaturesOf, temposOf, type TimemapEntry } from '../src/score';
import { keysForMelody } from '../src/exercises';
import { SONGS } from '../src/songs';

let toolkit: VerovioToolkit;

beforeAll(async () => {
  const module = await createVerovioModule();
  enableLog(LOG_OFF, module);
  toolkit = new VerovioToolkit(module);
}, 30_000);

/** As engraver.ts does it. */
function read(xml: string) {
  toolkit.setOptions({ breaks: 'none', header: 'none', footer: 'none', adjustPageWidth: true });
  expect(toolkit.loadData(xml)).toBeTruthy();
  const measures = [...toolkit.renderToSVG(1).matchAll(/<g id="([^"]+)" class="measure"/g)].map(([, id]) => id);
  const ties = new Map(
    [...toolkit.getMEI().matchAll(/<tie\b[^>]*startid="#([^"]+)"[^>]*endid="#([^"]+)"/g)].map(([, from, to]) => [to, from]),
  );
  const meters = metersOf(xml);
  const marks = temposOf(toolkit.getMEI(), meters);
  return readScore(toolkit.renderToTimemap({ includeMeasures: true }) as TimemapEntry[], measures, meters, marks, {
    drawn: (id) => toolkit.getNotatedIdForElement(id) || id,
    midi: (id) => toolkit.getMIDIValuesForElement(id).pitch,
    ties,
    volume: volumesOf(toolkit.getMEI(), meters),
  });
}

const QUARTER = 4;
const note = (step: string, octave: number, length: number, tie = '') =>
  `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${length * QUARTER}</duration>${tie && `<tie type="${tie}"/>`}<voice>1</voice><type>${{ 4: 'whole', 2: 'half', 1: 'quarter' }[length]}</type>${tie && `<notations><tied type="${tie}"/></notations>`}</note>`;
const sheet = (measures: string[], tempo = '') =>
  `<score-partwise version="4.0"><part-list><score-part id="P1"><part-name></part-name></score-part></part-list><part id="P1">${measures
    .map(
      (m, i) =>
        `<measure number="${i + 1}">${i ? '' : `<attributes><divisions>${QUARTER}</divisions><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>${tempo}`}${m}</measure>`,
    )
    .join('')}</part></score-partwise>`;
const tempo = (bpm: number, unit = 'quarter', dot = '') =>
  `<direction><direction-type><metronome><beat-unit>${unit}</beat-unit>${dot}<per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm * (dot ? 1.5 : 1)}"/></direction>`;

describe('built-in songs as sheets', () => {
  it.each(SONGS.filter(({ melody, category }) => melody && category !== 'exercises').map(({ id, melody }) => ({ id, melody: melody! })))(
    '$id keeps its notes, rhythm and clicks',
    ({ melody }) => {
      const [first, ...others] = keysForMelody(melody);
      for (const key of [first, others.at(-1) ?? first]) {
        const exercise = melodyExercise(melody, key);
        const score = read(toMusicXml(exercise, key));
        const round = (n: number) => Math.round(n * 100) / 100;
        expect(score.notes.map(({ midi, start, length }) => [midi, round(start), round(length)])).toEqual(
          exercise.notes.map(({ midi, start, length }) => [midi, round(start), round(length)]),
        );
        const clicks = clicksBetween(pulseOf(exercise), 0, score.end - 0.01);
        expect(score.clicks.map(({ at, stressed }) => [round(at), stressed])).toEqual(
          clicks.map(({ at, stressed }) => [round(at), stressed]),
        );
        expect(score.bars.map(({ written }) => written)).toEqual(exercise.lines.flat().map((_, i) => i));
      }
    },
  );

  it('covers every melody', () => expect(MELODIES.length).toBeGreaterThan(25));
});

describe('reading a sheet', () => {
  it('joins tied notes', () => {
    const { notes } = read(sheet([note('C', 5, 4, 'start'), note('C', 5, 2, 'stop') + note('D', 5, 2)]));
    expect(notes.map(({ midi, start, length, ids }) => [midi, start, length, ids.length])).toEqual([
      [72, 0, 6, 2],
      [74, 6, 2, 1],
    ]);
  });

  it('writes repeats and endings out', () => {
    const end = (n: number, repeat: string) =>
      `<barline location="right"><ending number="${n}" type="stop"/>${repeat}</barline>`;
    const begin = (n: number) => `<barline location="left"><ending number="${n}" type="start"/></barline>`;
    const { bars, notes } = read(
      sheet([
        note('C', 5, 4),
        begin(1) + note('D', 5, 4) + end(1, '<repeat direction="backward"/>'),
        begin(2) + note('E', 5, 4) + end(2, ''),
      ]),
    );
    expect(bars.map(({ written, start }) => [written, start])).toEqual([[0, 0], [1, 4], [0, 8], [2, 12]]);
    expect(notes.map(({ midi }) => midi)).toEqual([72, 74, 72, 76]);
    expect(notes[0].ids).toEqual(notes[2].ids);
  });

  it('spreads notes where the sheet gets slower', () => {
    const score = read(sheet([note('C', 5, 4), tempo(60) + note('D', 5, 2) + note('E', 5, 2)], tempo(120)));
    expect(score.tempos).toEqual([{ at: 0, bpm: 120, beat: 1 }, { at: 4, bpm: 60, beat: 1 }]);
    expect(score.notes.map(({ start }) => Math.round(start * 100) / 100)).toEqual([0, 4, 8]);
    expect(score.clicks.map(({ at }) => Math.round(at * 100) / 100)).toEqual([0, 1, 2, 3, 4, 6, 8, 10]);
  });

  it('counts the beat that the tempo mark does', () => {
    const xml = sheet([note('C', 5, 4)], tempo(60, 'quarter', '<beat-unit-dot/>'));
    expect(read(xml).tempos).toEqual([{ at: 0, bpm: 60, beat: 1.5 }]);
  });

  it('gets slower within a bar, not in all of it', () => {
    const quarters = ['C', 'D', 'E', 'F'].map((step) => note(step, 5, 1));
    const score = read(sheet([quarters[0] + quarters[1] + tempo(60) + quarters[2] + tempo(30) + quarters[3]], tempo(120)));
    expect(score.notes.map(({ start, length }) => [start, length])).toEqual([[0, 1], [1, 1], [2, 2], [4, 4]]);
    expect(score.tempos.map(({ at, bpm }) => [at, bpm])).toEqual([[0, 120], [2, 60], [4, 30]]);
    expect(score.end).toBe(8);
  });

  it('takes the tempo back at a repeat', () => {
    const back = '<barline location="right"><repeat direction="backward"/></barline>';
    const { tempos } = read(sheet([note('C', 5, 4), tempo(60) + note('D', 5, 4) + back], tempo(120)));
    expect(tempos.map(({ at, bpm }) => [at, bpm])).toEqual([[0, 120], [4, 60], [12, 120], [16, 60]]);
  });

  it('plays unmarked music at 120', () => {
    expect(read(sheet([note('C', 5, 4)])).tempos).toEqual([{ at: 0, bpm: 120, beat: 1 }]);
  });

  it('follows changes of time signature', () => {
    const change = '<attributes><time><beats>3+2</beats><beat-type>8</beat-type></time></attributes>';
    expect(metersOf(sheet(['', '', change, '']))).toEqual([[4, 4], [4, 4], [5, 8], [5, 8]]);
  });
});

describe('the boxes and the piano', () => {
  it('shares boxes only when there is no room for all', () => {
    expect(barsPerBox(319, 1740)).toBe(1);
    expect(barsPerBox(319, 340)).toBe(8);
    expect(barsPerBox(44, 340)).toBe(1);
    expect(barsPerBox(0, 340)).toBe(1);
  });

  it('shows 61 keys, or more if the sheet needs them', () => {
    expect(rangeFor([60, 72])).toEqual([36, 96]);
    expect(rangeFor([33, 97])).toEqual([24, 108]);
    expect(rangeFor([21, 108])).toEqual([21, 108]);
  });
});

describe('signaturesOf', () => {
  it('carries the key signature on until it changes, by the first part only', () => {
    const bar = (fifths?: number) =>
      `<measure number="1">${fifths === undefined ? '' : `<attributes><key><fifths>${fifths}</fifths></key></attributes>`}<note/></measure>`;
    const xml = `<score-partwise><part-list/><part id="P1">${bar()}${bar(-3)}${bar()}${bar(2)}</part><part id="P2">${bar(5)}</part></score-partwise>`;
    expect(signaturesOf(xml)).toEqual([0, -3, -3, 2]);
    expect(signaturesOf('')).toEqual([]);
  });
});
