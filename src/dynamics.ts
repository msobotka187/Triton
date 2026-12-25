/** How loud each note of a sheet is, from marks such as p and f and the lines between them. */

/** Loudness from 1 to 127, as in MIDI. Each mark is one step from the next. */
const LEVELS: Record<string, number> = { ppp: 16, pp: 33, p: 49, mp: 64, mf: 80, f: 96, ff: 112, fff: 127 };
const STEP = 16;
/** What applies until the first mark. */
const UNMARKED = LEVELS.mf;
/** How much a note marked sf or the like stands out. */
const ACCENT = 24;
/** A line that ends this close before a mark leads to it, in quarter notes. */
const REACH = 2;
/** How long words such as "cresc." last if the sheet does not say, in bars. */
const WORDS_LAST = 4;
/** Differences in time that are only rounding, in quarter notes. */
const NOTHING = 0.001;

interface Placed {
  /** In quarter notes from the start of the sheet as written. */
  at: number;
  staves: string[];
}
interface Mark extends Placed {
  level: number;
}
interface Line extends Placed {
  /** Unknown for words without a dashed line after them. */
  end: number | null;
  direction: 1 | -1;
}
/** The way from one loudness to another. It then stays there. */
interface Stretch {
  at: number;
  end: number;
  from: number;
  to: number;
}

/** What a mark says, or null if it is not one. Longer rows of p or f go as far as there are levels. */
function readMark(text: string): { level?: number; accent?: boolean } | null {
  if (/^(s?f+z|sf|rfz?|s?fp+)$/.test(text)) return { accent: true, level: text.endsWith('p') ? LEVELS.p : undefined };
  const word = /(?:^|\s)(p+|f+|mp|mf)(?=\s|$)/.exec(text)?.[1];
  return word ? { level: LEVELS[word.length > 3 ? word.slice(0, 3) : word] } : null;
}

function readWords(text: string): 1 | -1 | null {
  if (/decresc|\bdim(in|\b)/i.test(text)) return -1;
  return /cresc/i.test(text) ? 1 : null;
}

function levelAt(stretches: readonly Stretch[], at: number): number {
  const now = stretches.findLast((s) => s.at <= at + NOTHING);
  if (!now) return UNMARKED;
  if (at >= now.end - NOTHING) return now.to;
  return now.from + ((now.to - now.from) * Math.max(0, at - now.at)) / (now.end - now.at);
}

function stretchesOf(marks: readonly Mark[], lines: readonly Line[], wordsEnd: (at: number) => number): Stretch[] {
  const found: Stretch[] = [];
  // At the same place, the mark says where the line starts from.
  for (const event of [...marks, ...lines].sort((a, b) => a.at - b.at || Number('end' in a) - Number('end' in b))) {
    const { at } = event;
    if ('level' in event) {
      found.push({ at, end: at, from: event.level, to: event.level });
      continue;
    }
    const from = levelAt(found, at);
    const next = marks.find((mark) => mark.at > at + NOTHING);
    const end = Math.max(at, Math.min(event.end ?? wordsEnd(at), next?.at ?? Infinity));
    const leads = next && next.at <= end + REACH && (next.level - from) * event.direction > 0;
    const to = leads ? next.level : Math.min(LEVELS.fff, Math.max(LEVELS.ppp, from + STEP * event.direction));
    found.push({ at, end, from, to });
  }
  return found;
}

/**
 * How loud a note is, from 0 to 1, by the id of its notehead, its written bar
 * (counted from 0) and quarter notes from the start of that bar. All notes of a
 * sheet without any marks are at 1.
 *
 * Marks count for both hands, unless the other one has its own at the same place.
 *
 * @param mei the sheet as Verovio writes it out
 */
export function volumesOf(mei: string, meters: readonly [number, number][]): (id: string, bar: number, at: number) => number {
  const measures = [...mei.matchAll(/<measure\b[^]*?<\/measure>/g)].map(([measure]) => measure);
  const starts = [0];
  for (const i of measures.keys()) {
    const [beats, unit] = meters[i] ?? [4, 4];
    starts.push(starts[i] + (beats * 4) / unit);
  }
  const placeOf = (bar: number, beat: number) =>
    starts[Math.min(bar, starts.length - 1)] + ((beat - 1) * 4) / (meters[bar]?.[1] ?? 4);

  const marks: Mark[] = [];
  const accents: Placed[] = [];
  const lines: Line[] = [];
  /** By the ids of the notes. */
  const staffOf = new Map<string, string>();
  measures.forEach((measure, bar) => {
    let staff = '';
    const pattern = /<(staff|note|hairpin)\b([^>]*)>|<(dynam|dir)\b([^>]*)>([^]*?)<\/\3>/g;
    for (const [, tag, own, wordTag, others, inside] of measure.matchAll(pattern)) {
      const value = (name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(own ?? others)?.[1];
      if (tag === 'staff') staff = value('n') ?? '';
      else if (tag === 'note') staffOf.set(value('xml:id') ?? '', value('staff') ?? staff);
      else {
        const placed = { at: placeOf(bar, Number(value('tstamp') ?? 1)), staves: (value('staff') ?? '').split(' ') };
        const until = /^(?:(\d+)m\+)?([\d.]+)$/.exec(value('tstamp2') ?? '');
        const end = until && placeOf(bar + Number(until[1] ?? 0), Number(until[2]));
        if (tag === 'hairpin') {
          lines.push({ ...placed, end, direction: value('form') === 'dim' ? -1 : 1 });
          continue;
        }
        const text = inside.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        const direction = readWords(text);
        const mark = wordTag === 'dynam' ? readMark(text) : null;
        if (mark?.accent) accents.push(placed);
        if (mark?.level) marks.push({ ...placed, level: mark.level });
        if (direction) lines.push({ ...placed, end, direction });
      }
    }
  });
  if (!marks.length && !lines.length && !accents.length) return () => 1;

  const wordsEnd = (at: number) => {
    const bar = starts.findLastIndex((start) => start <= at + NOTHING);
    return starts[Math.min(bar + WORDS_LAST, starts.length - 1)];
  };
  const forStaff = <T extends Placed>(all: readonly T[], staff: string) =>
    all.filter(
      ({ at, staves }) =>
        staves.includes(staff) || !all.some((other) => other.staves.includes(staff) && Math.abs(other.at - at) < NOTHING),
    );
  const staves = new Map(
    [...new Set(staffOf.values())].map((staff) => [
      staff,
      { stretches: stretchesOf(forStaff(marks, staff).sort((a, b) => a.at - b.at), forStaff(lines, staff), wordsEnd), accents: forStaff(accents, staff) },
    ]),
  );
  return (id, bar, at) => {
    const staff = staves.get(staffOf.get(id) ?? '');
    if (!staff) return 1;
    const place = starts[bar] + at;
    const accent = staff.accents.some((a) => Math.abs(a.at - place) < NOTHING) ? ACCENT : 0;
    return Math.min(1, (levelAt(staff.stretches, place) + accent) / LEVELS.fff);
  };
}
