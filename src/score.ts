/** What to play from a sheet and when, with its repeats written out. */

/** One line of Verovio's list of events. */
export interface TimemapEntry {
  /** In quarter notes. Its times in ms are not used, as they have only one tempo in each bar. */
  qstamp: number;
  on?: string[];
  off?: string[];
  measureOn?: string;
}

/** What else is needed to read that list. Notes inside a repeat have an id of their own each time. */
export interface Lookup {
  /** The id of the drawn note or measure. */
  drawn(id: string): string;
  midi(id: string): number;
  /** The drawn note that each tied note carries on, by the id of the tied one. */
  ties: ReadonlyMap<string, string>;
  /** How loud a drawn note is, see `volumesOf`. */
  volume(id: string, bar: number, at: number): number;
}

/**
 * Times are in quarter notes at the opening tempo. Where the sheet gets slower,
 * notes are further apart, so that one speed setting fits the whole piece.
 */
export interface ScoreNote {
  /** Drawn notes: the one struck, and those tied to it. */
  ids: string[];
  midi: number;
  start: number;
  length: number;
  /** How loud the sheet wants it, from 0 to 1. */
  volume: number;
}

/** A tempo mark, or a change that the file has without showing it. */
export interface TempoMark {
  /** The written bar, counted from 0, and quarter notes from its start. */
  bar: number;
  at: number;
  /** Beats per minute, and quarter notes in one beat, such as 1.5 for a dotted one. */
  bpm: number;
  beat: number;
}

export interface ScoreBar {
  /** Its place among the written bars, counted from 0. */
  written: number;
  start: number;
}

export interface Score {
  notes: ScoreNote[];
  /** In the order they are played, so a repeated bar is there more than once. */
  bars: ScoreBar[];
  end: number;
  clicks: { at: number; stressed: boolean }[];
  /** Every tempo from its start on. The first one starts at 0. */
  tempos: { at: number; bpm: number; beat: number }[];
}

/** What applies until the first mark. */
const UNMARKED = { bpm: 120, beat: 1 };
/** Differences in time that are only rounding, in quarter notes. */
const NOTHING = 0.001;

/** The time signature in force in every written bar: how many of which part of a whole note. */
export function metersOf(xml: string): [number, number][] {
  const part = /<part\s[^]*?<\/part>/.exec(xml)?.[0] ?? '';
  let meter: [number, number] = [4, 4];
  return [...part.matchAll(/<measure\b[^]*?<\/measure>/g)].map(([measure]) => {
    const [, beats, unit] = /<beats>([\d+\s]+)<\/beats>\s*<beat-type>(\d+)<\/beat-type>/.exec(measure) ?? [];
    if (beats) meter = [beats.split('+').reduce((sum, n) => sum + Number(n), 0), Number(unit)];
    return meter;
  });
}

/** The tempo marks in a sheet as Verovio writes it out (MEI), in order. */
export function temposOf(mei: string, meters: readonly [number, number][]): TempoMark[] {
  let { beat } = UNMARKED;
  return [...mei.matchAll(/<measure\b[^]*?<\/measure>/g)].flatMap(([measure], bar) => {
    const marks = [...measure.matchAll(/<tempo\b[^>]*>/g)].flatMap(([mark]) => {
      const value = (name: string) => Number(new RegExp(` ${name}="([^"]*)"`).exec(mark)?.[1] ?? NaN);
      const quarters = value('midi\\.bpm');
      if (!(quarters > 0)) return [];
      const unit = value('mm\\.unit');
      // Changes that are not shown count in the same beat as before.
      if (unit) beat = (4 / unit) * (value('mm\\.dots') === 1 ? 1.5 : 1);
      const at = ((value('tstamp') || 1) - 1) * (4 / (meters[bar]?.[1] ?? 4));
      return [{ bar, at, bpm: quarters / beat, beat }];
    });
    return marks.sort((a, b) => a.at - b.at);
  });
}

/** The key signature in force in every written bar: how many sharps, or flats below 0. */
export function signaturesOf(xml: string): number[] {
  const part = /<part\s[^]*?<\/part>/.exec(xml)?.[0] ?? '';
  let signature = 0;
  return [...part.matchAll(/<measure\b[^]*?<\/measure>/g)].map(([measure]) => {
    signature = Number(/<fifths>(-?\d+)<\/fifths>/.exec(measure)?.[1] ?? signature);
    return signature;
  });
}

/** @param measures ids of the drawn measures, in order */
export function readScore(
  timemap: readonly TimemapEntry[],
  measures: readonly string[],
  meters: readonly [number, number][],
  marks: readonly TempoMark[],
  { drawn, midi, ties, volume }: Lookup,
): Score {
  const places = new Map(measures.map((id, i) => [id, i]));
  const played = timemap.flatMap(({ measureOn, qstamp }) => {
    const written = measureOn && places.get(drawn(measureOn));
    return typeof written === 'number' ? [{ written, qstamp }] : [];
  });
  const last = timemap.at(-1)?.qstamp ?? 0;

  /** Where each tempo starts, in quarter notes as written. A repeated bar has the tempo that it has on paper. */
  const changes = played.flatMap(({ written, qstamp }, i) => {
    const length = (played[i + 1]?.qstamp ?? last) - qstamp;
    const before = marks.findLast(({ bar, at }) => bar < written || (bar === written && at < NOTHING)) ?? UNMARKED;
    const within = marks.filter(({ bar, at }) => bar === written && at >= NOTHING && at < length);
    return [{ ...before, qstamp }, ...within.map((mark) => ({ ...mark, qstamp: qstamp + mark.at }))];
  });
  const { bpm, beat } = changes[0] ?? UNMARKED;
  const opening = bpm * beat;
  const tempos: (Score['tempos'][number] & { qstamp: number })[] = [];
  for (const { bpm, beat, qstamp } of changes) {
    const now = tempos.at(-1);
    if (now?.bpm === bpm && now.beat === beat) continue;
    const at = now ? now.at + ((qstamp - now.qstamp) * opening) / (now.bpm * now.beat) : 0;
    tempos.push({ at, bpm, beat, qstamp });
  }
  /** From quarter notes as written to quarter notes at the opening tempo. */
  const timeOf = (quarters: number) => {
    const now = tempos.findLast(({ qstamp }) => qstamp <= quarters);
    return now ? now.at + ((quarters - now.qstamp) * opening) / (now.bpm * now.beat) : quarters;
  };

  interface Sounding extends ScoreNote {
    /** Until the tempo is counted in, all times are in quarter notes as written. */
    stop: number;
  }
  const volumeAt = (head: string, quarters: number) => {
    const bar = played.findLast(({ qstamp }) => qstamp <= quarters + NOTHING);
    return bar ? volume(head, bar.written, quarters - bar.qstamp) : 1;
  };
  const notes: Sounding[] = [];
  /** The latest note at each drawn notehead. */
  const latest = new Map<string, Sounding>();
  const sounding = new Map<string, Sounding>();
  for (const { qstamp, on = [], off = [] } of timemap) {
    for (const id of off) {
      const note = sounding.get(id);
      if (note) note.stop = qstamp;
      sounding.delete(id);
    }
    for (const id of on) {
      const head = drawn(id);
      const before = latest.get(ties.get(head) ?? '');
      // Not if the player comes to a tied note from elsewhere, such as at a repeat.
      const carriesOn = before && Math.abs(before.stop - qstamp) < NOTHING;
      const note = carriesOn
        ? before
        : { ids: [], midi: midi(id), start: qstamp, stop: last, length: 0, volume: volumeAt(head, qstamp) };
      if (!carriesOn) notes.push(note);
      if (!note.ids.includes(head)) note.ids.push(head);
      latest.set(head, note);
      sounding.set(id, note);
    }
  }

  const clicks = played.flatMap(({ written, qstamp }, i) => {
    const [beats, unit] = meters[written] ?? [4, 4];
    const full = (beats * 4) / unit;
    const length = (played[i + 1]?.qstamp ?? last) - qstamp;
    const step = unit === 8 && beats > 3 && beats % 3 === 0 ? 1.5 : 4 / unit; // 6/8 is felt in two, not six
    // A pickup is the end of a bar.
    const missing = i === 0 && length < full ? full - length : 0;
    const found: Score['clicks'] = [];
    for (let at = 0; at < missing + length - 0.001; at += step) {
      if (at > missing - 0.001) found.push({ at: timeOf(qstamp + at - missing), stressed: at === 0 });
    }
    return found;
  });

  return {
    notes: notes
      .map(({ ids, midi, start, stop, volume }) => ({
        ids,
        midi,
        volume,
        start: timeOf(start),
        length: timeOf(stop) - timeOf(start),
      }))
      .filter(({ length }) => length > 0)
      .sort((a, b) => a.start - b.start),
    bars: played.map(({ written, qstamp }) => ({ written, start: timeOf(qstamp) })),
    end: timeOf(last),
    clicks,
    tempos: tempos.map(({ at, bpm, beat }) => ({ at, bpm, beat })),
  };
}
