import type { Exercise, WrittenSign } from './exercises';
import { signLength } from './melodies';
import { toMidi, type Key } from './theory';

const TYPES = { w: 'whole', h: 'half', q: 'quarter', e: 'eighth', s: '16th' };
const ACCIDENTALS: Record<string, string> = {
  n: 'natural',
  '#': 'sharp',
  b: 'flat',
  '##': 'double-sharp',
  bb: 'flat-flat',
};
/** Parts of a quarter note that lengths are counted in. */
const DIVISIONS = 8;

/** For every sign, its `<beam>` marks. Notes are joined within one beat. */
function beamsOf(measure: readonly WrittenSign[], group: number, missing: number): string[] {
  const marks = measure.map(() => '');
  const lengths = measure.map(signLength);
  let time = missing;
  let run: number[] = [];
  let beat = -1;
  const close = () => {
    const short = (n: number) => n in run && lengths[run[n]] <= 0.375;
    if (run.length > 1) {
      run.forEach((sign, n) => {
        const mark = (before: boolean, after: boolean) =>
          before && after ? 'continue' : before ? 'end' : after ? 'begin' : n ? 'backward hook' : 'forward hook';
        marks[sign] = `<beam number="1">${mark(n > 0, n < run.length - 1)}</beam>`;
        if (short(n)) marks[sign] += `<beam number="2">${mark(short(n - 1), short(n + 1))}</beam>`;
      });
    }
    run = [];
  };
  measure.forEach(({ note }, i) => {
    const now = Math.floor(time / group + 0.001);
    if (now !== beat || note === null || lengths[i] >= 1) close();
    beat = now;
    if (note !== null && lengths[i] < 1) run.push(i);
    time += lengths[i];
  });
  close();
  return marks;
}

/** A built-in song as a sheet, to be drawn and played like the player's own. */
export function toMusicXml({ notes, lines, meter }: Exercise, key: Key): string {
  if (!meter) throw new Error('Random notes have no bars');
  const [beats, unit] = meter;
  const bar = (beats * 4) / unit;
  const group = unit === 8 ? 1.5 : 4 / unit;
  /** Bars that start a line. */
  const starts = new Set(lines.map((_, i) => lines.slice(0, i).flat().length));
  const last = lines.flat().length - 1;
  let tied = false;
  const measures = lines.flat().map((measure, i) => {
    const length = measure.reduce((sum, sign) => sum + signLength(sign), 0);
    const beams = beamsOf(measure, group, i === 0 ? Math.max(0, bar - length) : 0);
    const signs = measure.map((sign, n) => {
      const { note, accidental, duration, dotted } = sign;
      const [stop, start] = [tied, sign.tied];
      tied = start;
      let pitch = '<rest/>';
      if (note !== null) {
        const { position, midi } = notes[note];
        const alter = midi - toMidi(position, 0);
        const octave = Math.floor(position / 7);
        pitch = `<pitch><step>${'CDEFGAB'[position % 7]}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${octave}</octave></pitch>`;
      }
      const ties = [stop && 'stop', start && 'start'].filter(Boolean);
      return [
        `<note>${pitch}<duration>${signLength(sign) * DIVISIONS}</duration>`,
        ...ties.map((type) => `<tie type="${type}"/>`),
        `<voice>1</voice><type>${TYPES[duration]}</type>`,
        dotted ? '<dot/>' : '',
        accidental ? `<accidental>${ACCIDENTALS[accidental]}</accidental>` : '',
        beams[n],
        ties.length ? `<notations>${ties.map((type) => `<tied type="${type}"/>`).join('')}</notations>` : '',
        '</note>',
      ].join('');
    });
    const attributes = `<attributes><divisions>${DIVISIONS}</divisions><key><fifths>${key.signature}</fifths></key><time><beats>${beats}</beats><beat-type>${unit}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>`;
    const pickup = i === 0 && length < bar;
    return [
      `<measure number="${pickup ? 0 : i + 1}"${pickup ? ' implicit="yes"' : ''}>`,
      i === 0 ? attributes : starts.has(i) ? '<print new-system="yes"/>' : '',
      ...signs,
      i === last ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : '',
      '</measure>',
    ].join('');
  });
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name></part-name></score-part></part-list><part id="P1">${measures.join('')}</part></score-partwise>`;
}
