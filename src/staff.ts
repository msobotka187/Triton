import { fadeEdges } from './fade';
import { SheetZoom } from './sheet-zoom';
import {
  Accidental,
  BarlineType,
  BarNote,
  Beam,
  Dot,
  Formatter,
  Renderer,
  Stave,
  StaveNote,
  StaveTie,
  Voice,
  VoiceMode,
} from 'vexflow/bravura';
import { playedLabel } from './played-label';
import type { Exercise, ExerciseNote, WrittenSign } from './exercises';
import { signLength, type Meter } from './melodies';
import { toVexKey, type Key } from './theory';

const LINE_HEIGHT = 118;
const MARGIN = 14;
/** Space above the top staff line, room for A5 and the highlight band. */
const TOP_LINE = 40;
/** Keeps the first note's highlight clear of the signatures. */
const SIGNATURE_GAP = 10;
/** Lines at least this full are stretched to the right edge. */
const JUSTIFY_FROM = 0.7;
const SVG_NS = 'http://www.w3.org/2000/svg';
const VEX_DURATION = { w: 'w', h: 'h', q: 'q', e: '8', s: '16' } as const;

interface DrawnHead {
  /** Index of the exercise note this notehead belongs to. */
  note: number;
  element: Element;
  band: SVGRectElement;
  /** Its middle, and its lowest point with the stem, in px of the unscaled drawing. */
  x: number;
  bottom: number;
}

/** How a note was played. */
export interface NoteResult {
  right: boolean;
  /** The name of what was struck instead. */
  played?: string;
  off?: 'early' | 'late';
}

/** VexFlow measures glyphs while laying out, so the music font must be ready first. */
export const loadMusicFont = () => document.fonts.load('30px Bravura');

function toStaveNote({ note, accidental, duration, dotted }: WrittenSign, notes: readonly ExerciseNote[]) {
  const rest = note === null;
  const staveNote = new StaveNote({
    clef: 'treble',
    keys: [rest ? 'b/4' : toVexKey(notes[note].position)],
    duration: VEX_DURATION[duration] + (rest ? 'r' : ''),
    dots: dotted ? 1 : 0,
    autoStem: !rest,
  });
  if (accidental) staveNote.addModifier(new Accidental(accidental));
  if (dotted) Dot.buildAndAttach([staveNote], { all: true });
  return staveNote;
}

const beamsFor = (measures: StaveNote[][], meter: Meter | null) =>
  meter
    ? measures.flatMap((measure) =>
        Beam.generateBeams(measure, { groups: Beam.getDefaultBeamGroups(meter.join('/')) }),
      )
    : [];

const voiceOf = (measures: StaveNote[][]) =>
  new Voice()
    .setMode(VoiceMode.SOFT)
    .addTickables(measures.flatMap((measure, i) => (i ? [new BarNote(), ...measure] : measure)));

function drawBand(svg: SVGElement, staveNote: StaveNote, y: number, width: number, height: number) {
  const band = document.createElementNS(SVG_NS, 'rect');
  const centre = staveNote.getAbsoluteX() + staveNote.getGlyphWidth() / 2;
  const attributes = { x: centre - width / 2, y, width, height, rx: 6 };
  for (const [name, value] of Object.entries(attributes)) band.setAttribute(name, String(value));
  band.classList.add('note-band');
  svg.prepend(band);
  return band;
}

/** Furthest from a note, sideways, that a click still picks it. */
const REACH = 26;

/**
 * Places to click, one for each note of a line and as high as the line. Close
 * notes share the room between them. Inside is the shade shown under a mouse.
 */
function drawTargets(svg: SVGElement, heads: DrawnHead[]) {
  const boxes = heads.map(({ band }) => {
    const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => Number(band.getAttribute(name)));
    return { centre: x + width / 2, y, height };
  });
  heads.forEach(({ note, band }, i) => {
    const { centre, y, height } = boxes[i];
    const left = i > 0 ? Math.min(REACH, (centre - boxes[i - 1].centre) / 2) : REACH;
    const right = i < boxes.length - 1 ? Math.min(REACH, (boxes[i + 1].centre - centre) / 2) : REACH;
    const target = document.createElementNS(SVG_NS, 'g');
    target.classList.add('note-target');
    target.dataset.note = String(note);
    const room = document.createElementNS(SVG_NS, 'rect');
    for (const [name, value] of Object.entries({ x: centre - left, y, width: left + right, height })) {
      room.setAttribute(name, String(value));
    }
    const shade = band.cloneNode() as SVGRectElement;
    shade.setAttribute('class', 'note-shade');
    target.append(room, shade);
    svg.append(target);
  });
}

/** Most signs in the opening of a song that still fit on its card. */
const OPENING = 9;
const OPENING_WIDTH = 382;

/** Draw the first measures on one short line, the first note framed. It scales with its host. */
export function drawOpening(host: HTMLElement, { lines, meter, notes }: Exercise, key: Key) {
  const signs: WrittenSign[][] = [];
  const accidentals = Math.abs(key.signature);
  // Long notes and signatures take more room.
  const most = accidentals > 3 && lines[0][0].some((s) => s.duration === 'h') ? OPENING - 3 : OPENING;
  for (const measure of lines.flat()) {
    if (signs.length && signs.flat().length + measure.length > most) break;
    signs.push(measure);
  }
  if (!meter) signs[0] = signs[0].slice(0, OPENING - 1);

  const canvas = document.createElement('div');
  const renderer = new Renderer(canvas, Renderer.Backends.SVG);
  renderer.resize(OPENING_WIDTH, LINE_HEIGHT);
  const context = renderer.getContext();
  const stave = new Stave(1, 0, OPENING_WIDTH - 2, { spaceAboveStaffLn: TOP_LINE / 10 });
  stave.addClef('treble').addKeySignature(key.vexKey);
  if (meter) stave.addTimeSignature(meter.join('/'));
  stave.setNoteStartX(stave.getNoteStartX() + 8);
  host.replaceChildren(canvas); // glyphs are measured on the page
  stave.setContext(context).draw();

  const measures = signs.map((measure) => measure.map((sign) => toStaveNote(sign, notes)));
  const beams = beamsFor(measures, meter);
  const voice = voiceOf(measures);
  new Formatter().joinVoices([voice]).format([voice], stave.getNoteEndX() - stave.getNoteStartX() - 22);
  voice.draw(context, stave);
  for (const beam of beams) beam.setContext(context).draw();

  const svg = canvas.querySelector('svg')!;
  const first = measures.flat()[signs.flat().findIndex(({ note }) => note !== null)];
  drawBand(svg, first, 10, 23, 100).classList.add('is-current');
  first.getSVGElement()!.classList.add('is-current');
  svg.setAttribute('viewBox', `0 8 ${OPENING_WIDTH} 104`);
  for (const size of ['width', 'height']) svg.removeAttribute(size);
  svg.removeAttribute('style');
  host.replaceChildren(svg);
}

const lineLength = (line: WrittenSign[][]) =>
  line.flat().reduce((total, sign) => total + signLength(sign), 0);

export class Staff {
  private drawn: DrawnHead[] = [];
  private current = -1;
  private results: ReadonlyMap<number, NoteResult> = new Map();
  private scale = 1;
  private exercise?: Exercise;
  private key?: Key;

  private readonly zoom: SheetZoom;

  /** `onPick` is told which note was clicked. `size` is how large the notes are, where 1 is the usual. */
  constructor(
    private readonly host: HTMLElement,
    onPick: (index: number) => void,
    private readonly size: { get(): number; set(size: number): void },
  ) {
    fadeEdges(host.parentElement!, host);
    host.addEventListener('click', ({ target }) => {
      const picked = (target as Element).closest<SVGGElement>('.note-target');
      if (picked) onPick(Number(picked.dataset.note));
    });
    const most = () => this.fits / this.usual;
    this.zoom = new SheetZoom({
      area: host.parentElement!,
      host,
      get size() {
        return Math.min(size.get(), most());
      },
      set size(value) {
        size.set(value);
      },
      most,
      redraw: () => this.draw(),
      follows: () => true,
    });
    let width = host.clientWidth;
    new ResizeObserver(() => {
      if (host.clientWidth === width) return;
      width = host.clientWidth;
      this.draw();
    }).observe(host);
  }

  show(exercise: Exercise, key: Key) {
    this.exercise = exercise;
    this.key = key;
    this.current = -1;
    this.results = new Map();
    this.draw();
    this.host.parentElement!.scrollTop = 0;
  }

  /** Highlight one note, tied heads included. An index out of range clears the highlight. */
  highlight(index: number) {
    this.current = index;
    for (const { note, element, band } of this.drawn) {
      for (const part of [element, band]) {
        part.classList.toggle('is-current', note === index);
        part.classList.remove('is-wrong');
      }
    }
    this.scrollTo(index);
  }

  /** Colour the notes that were played right or wrong, and write under them what else there is to say. */
  showResults(results: ReadonlyMap<number, NoteResult>) {
    this.results = results;
    const { host, drawn, scale } = this;
    for (const label of host.querySelectorAll('.played')) label.remove();
    const labelled = new Set<number>();
    for (const { note, element, x, bottom } of drawn) {
      const result = results.get(note);
      element.classList.toggle('is-good', result?.right === true);
      element.classList.toggle('is-bad', result?.right === false);
      // A tied note is struck only at its first head.
      if ((!result?.played && !result?.off) || labelled.has(note)) continue;
      labelled.add(note);
      const label = playedLabel(result.played ? [result.played] : [], result.off);
      Object.assign(label.style, { left: `${x * scale}px`, top: `${(bottom + 3) * scale}px`, fontSize: `${Math.max(10, 15 * scale)}px` });
      host.append(label);
    }
  }

  /** Flicker the highlighted note in red. */
  showWrong() {
    const parts = this.drawn
      .filter(({ note }) => note === this.current)
      .flatMap(({ element, band }) => [element, band]);
    for (const part of parts) part.classList.remove('is-wrong');
    void this.host.offsetWidth; // lets the same animation restart
    for (const part of parts) part.classList.add('is-wrong');
  }

  /** Bring the highlighted note back into view after the staff changed height. */
  follow() {
    this.scrollTo(this.current);
  }

  /** Put the note's line at the top of the card, so the next line can be read ahead. */
  private scrollTo(index: number) {
    const band = this.drawn.find(({ note }) => note === index)?.band;
    const card = this.host.parentElement!;
    if (!band) return;
    // Clear of the edge, where the line before fades out.
    const gap = Math.max(12, Math.min(36, card.clientHeight / 10));
    card.scrollTop += band.getBoundingClientRect().top - card.getBoundingClientRect().top - gap;
  }

  /** The largest scale at which the longest line has room. */
  private get fits() {
    return this.host.clientWidth / 760;
  }

  /** A single line has room to be drawn large. */
  private get usual() {
    return Math.min(this.exercise?.lines.length === 1 ? 1.5 : 1.25, this.fits);
  }

  private draw() {
    this.zoom.replace(this.size.get(), () => this.drawLines());
  }

  private drawLines() {
    const { exercise, key, host } = this;
    if (!exercise || !key || !host.clientWidth) return; // no width while the menu is open
    const { lines, meter, notes } = exercise;

    const scale = (this.scale = Math.min(this.usual * this.size.get(), this.fits));
    const width = host.clientWidth / scale;
    const longest = Math.max(...lines.map(lineLength));

    // VexFlow fixes the width of the element it draws in, so keep that off the host.
    const canvas = document.createElement('div');
    host.replaceChildren(canvas);
    this.drawn = [];
    const renderer = new Renderer(canvas, Renderer.Backends.SVG);
    renderer.resize(host.clientWidth, lines.length * LINE_HEIGHT * scale);
    const context = renderer.getContext();
    context.scale(scale, scale);
    const svg = host.querySelector('svg')!;

    /** Last notehead of the line above, when it is tied into this one. */
    let tiedOver = false;

    lines.forEach((line, lineIndex) => {
      const top = lineIndex * LINE_HEIGHT;
      const stave = new Stave(MARGIN, top, width - 2 * MARGIN, {
        spaceAboveStaffLn: TOP_LINE / 10,
      });
      stave.addClef('treble').addKeySignature(key.vexKey);
      if (meter && lineIndex === 0) stave.addTimeSignature(meter.join('/'));
      const last = lineIndex === lines.length - 1;
      stave.setEndBarType(last ? BarlineType.END : BarlineType.SINGLE);
      stave.setNoteStartX(stave.getNoteStartX() + SIGNATURE_GAP);
      stave.setContext(context).draw();

      const measures = line.map((measure) => measure.map((sign) => toStaveNote(sign, notes)));
      const beams = beamsFor(measures, meter);
      const voice = voiceOf(measures);

      const available = stave.getNoteEndX() - stave.getNoteStartX() - 30;
      const fullness = lineLength(line) / longest;
      new Formatter()
        .joinVoices([voice])
        .format([voice], available * (fullness < JUSTIFY_FROM ? fullness : 1));
      voice.draw(context, stave);
      for (const beam of beams) beam.setContext(context).draw();

      const signs = line.flat();
      const staveNotes = measures.flat();
      if (tiedOver) new StaveTie({ lastNote: staveNotes[0] }).setContext(context).draw();
      signs.forEach(({ tied }, i) => {
        // Without a last note, VexFlow runs the tie to the end of the line.
        if (tied) {
          new StaveTie({ firstNote: staveNotes[i], lastNote: staveNotes[i + 1] })
            .setContext(context)
            .draw();
        }
      });
      tiedOver = signs[signs.length - 1].tied;

      const heads: DrawnHead[] = [];
      staveNotes.forEach((staveNote, i) => {
        const { note } = signs[i];
        if (note === null) return;
        const band = drawBand(svg, staveNote, top + 8, 28, LINE_HEIGHT - 14);
        const { topY, baseY } = staveNote.getStemExtents();
        heads.push({
          note,
          element: staveNote.getSVGElement()!,
          band,
          x: staveNote.getAbsoluteX() + staveNote.getGlyphWidth() / 2,
          bottom: Math.max(staveNote.getYs()[0] + 5, staveNote.hasStem() ? Math.max(topY, baseY) : 0),
        });
      });
      drawTargets(svg, heads);
      this.drawn.push(...heads);
    });

    if (this.current >= 0) this.highlight(this.current);
    this.showResults(this.results);
  }
}
