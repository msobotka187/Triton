/** Changes the notes of a sheet. Bars keep their length: what gets shorter leaves a rest, what gets longer takes from what follows. */
import {
  contextAt,
  endOf,
  eventsOf,
  fullBar,
  hasTie,
  insert,
  isEvent,
  isTuplet,
  lanesOf,
  lengthOfValue,
  midiOf,
  noteId,
  notesOf,
  pitchOf,
  placeOf,
  readBar,
  setName,
  setPitch,
  signOf,
  spell,
  staffOf,
  TYPES,
  valueOf,
  valuesFor,
  writeLanes,
  type Bar,
  type Context,
  type Event,
  type Lane,
  moveName,
  setNameCase,
  type NameStyle,
  type Offset,
  type Pitch,
  type SheetText,
  type Value,
} from './notation';
import { attribute, copy, find, make, numberIn, remove, setAttribute, tags, textIn, write, type Tag } from './xml';

/** Why something could not be done: the bar is full, or the note is part of a triplet. */
export type Obstacle = 'room' | 'tuplet';

export interface Outcome {
  text: SheetText;
  /** The notes that are selected afterwards. */
  selected: string[];
  obstacle?: Obstacle;
  /** After a new note, where the next one goes. */
  next?: Place;
}

export interface Place {
  bar: number;
  staff: number;
  at: number;
}

/** For what takes the place of the very notes that are changed. */
const OWN = { before: true, untied: true };

const LOWEST = 21;
const HIGHEST = 108;
const SIGNS: Record<string, string> = { '-2': 'flat-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };
/** How far to look for the other end of a slur, in bars. */
const SLUR = 64;

interface Open extends Bar {
  index: number;
  context: Context;
  /** The place of each note and rest. */
  places: Map<Tag, { lane: Lane; event: Event }>;
  /** Notes whose pitch is new. */
  touched: Set<Tag>;
  /** Notes that needed a sign before, to tell signs that are there only as a courtesy. */
  needed: Set<Tag>;
  /** Notes under one beam, before anything changed. */
  beams: Map<Lane, Event[][]>;
  /** What there was before anything changed. */
  old: Set<Event>;
}

const flagsOf = ({ kind, tags: [first] }: Event) =>
  kind === 'notes' || kind === 'grace' ? Math.max(0, TYPES.indexOf(textIn(first, 'type') as (typeof TYPES)[number]) - 2) : 0;

const notations = (note: Tag) => tags(note, 'notations');

function notationsOf(note: Tag, name: string, type?: string): Tag[] {
  return notations(note).flatMap((group) => tags(group, name).filter((tag) => !type || attribute(tag, 'type') === type));
}

function dropNotation(note: Tag, which: (tag: Tag) => boolean) {
  for (const group of notations(note)) group.children = group.children.filter((child) => typeof child === 'string' || !which(child));
  note.children = note.children.filter((child) => typeof child === 'string' || child.name !== 'notations' || tags(child).length);
}

function addNotation(note: Tag, tag: Tag) {
  const group = find(note, 'notations');
  if (group) group.children.push(tag);
  else insert(note, make('notations', tag));
}

const withType = (name: string, type: string): Tag => ({ ...make(name), attributes: ` type="${type}"` });

function dropTie(note: Tag, type: 'start' | 'stop') {
  note.children = note.children.filter((child) => typeof child === 'string' || child.name !== 'tie' || attribute(child, 'type') !== type);
  dropNotation(note, (tag) => tag.name === 'tied' && attribute(tag, 'type') === type);
}

function addTie(note: Tag, type: 'start' | 'stop') {
  if (hasTie(note, type)) return;
  insert(note, withType('tie', type));
  addNotation(note, withType('tied', type));
}

function setLength(note: Tag, length: number, value: Value | null) {
  for (const name of ['duration', 'type', 'dot']) remove(note, name);
  insert(note, make('duration', String(length)));
  if (!value) return;
  insert(note, make('type', value.type));
  for (let i = 0; i < value.dots; i++) insert(note, make('dot'));
}

export class ScoreEdit {
  private readonly open = new Map<number, Open>();
  private readonly changed = new Set<Open>();
  private obstacle?: Obstacle;

  constructor(
    private readonly text: SheetText,
    private readonly contexts: readonly Context[],
  ) {}

  // What can be done

  /** Move notes up or down by half tones. Tied notes go together. */
  shift(ids: readonly string[], halfTones: number): Outcome {
    return this.repitch(ids, (pitch, { fifths }) => {
      if (halfTones % 12 === 0) return { ...pitch, octave: pitch.octave + halfTones / 12 };
      return spell(midiOf(pitch) + halfTones, fifths, halfTones > 0);
    });
  }

  /** Make notes sharp, flat or natural. */
  alter(ids: readonly string[], alter: number): Outcome {
    return this.repitch(ids, (pitch) => ({ ...pitch, alter }));
  }

  private repitch(ids: readonly string[], change: (pitch: Pitch, context: Context) => Pitch): Outcome {
    const chosen = this.find(ids);
    const all = new Map<Tag, Open>();
    for (const { bar, note } of chosen) {
      for (const direction of ['start', 'stop'] as const) {
        let at: { bar: Open; note: Tag } | null = { bar, note };
        while (at && !(all.has(at.note) && at.note !== note)) {
          all.set(at.note, at.bar);
          at = this.tiedTo(at.bar, at.note, direction, all);
        }
      }
    }
    for (const [note, bar] of all) {
      const pitch = pitchOf(note);
      if (!pitch) continue;
      const changed = change(pitch, bar.context);
      const midi = midiOf(changed);
      if (midi < LOWEST || midi > HIGHEST) continue;
      setPitch(note, changed);
      bar.touched.add(note);
      this.changed.add(bar);
      this.freeStems(bar, note);
    }
    return this.finish(chosen.map(({ note }) => note));
  }

  /** Give notes and rests another length. */
  resize(ids: readonly string[], value: Value): Outcome {
    return this.relength(ids, () => value);
  }

  /** Add or take away the dot. */
  dot(ids: readonly string[], dotted: boolean): Outcome {
    return this.relength(ids, (now) => ({ type: now.type, dots: dotted ? 1 : 0 }));
  }

  private relength(ids: readonly string[], change: (now: Value) => Value): Outcome {
    const selected: Tag[] = [];
    for (const [bar, events] of this.eventsWith(ids)) {
      const { quarter } = bar.context;
      for (const lane of bar.lanes) {
        const chosen = events.filter((event) => eventsOf(lane).includes(event) && event.kind !== 'grace');
        const free = chosen.filter((event) => !isTuplet(event));
        if (free.length < chosen.length) this.obstacle = 'tuplet';
        let end = 0;
        const planned = free.map((event) => {
          const value = change(valueOf(event.length, quarter) ?? valuesFor(event.length, event.at, quarter)[0] ?? { type: 'quarter', dots: 0 });
          const length = lengthOfValue(value, quarter);
          const at = Math.max(event.at, end);
          end = at + length;
          return { event, value, at, length };
        });
        const fits = planned.every(({ length }) => Number.isInteger(length)) && end <= bar.length;
        if (!fits) this.obstacle = 'room';
        if (!fits || !free.length) {
          selected.push(...chosen.flatMap(({ tags }) => tags));
          continue;
        }
        const before = new Map(lane.pieces.filter(isEvent).map((event) => [event, event.tags]));
        for (const { event, at, length } of planned) {
          for (const note of event.tags) this.cutTies(bar, note, at !== event.at, at + length !== event.at + event.length);
        }
        // All of them make room first, so that they do not take it from each other.
        for (const { event } of planned) this.put(bar, lane, event.at, this.rests(bar, event.at, event.length, event.tags[0]), OWN);
        for (const { event, value, at, length } of planned) {
          const own = before.get(event)!;
          for (const note of own) setLength(note, length, value);
          if (event.kind === 'rest') {
            for (const note of own) {
              setAttribute(find(note, 'rest')!, 'measure', null);
              setAttribute(note, 'print-object', null);
            }
          }
          this.put(bar, lane, at, [{ ...event, at, length, tags: own }], { before: true });
        }
        selected.push(...chosen.flatMap(({ tags }) => tags));
      }
    }
    return this.finish(selected);
  }

  /** Take notes away, which leaves rests, and hide rests, so that the bars stay full. */
  erase(ids: readonly string[]): Outcome {
    const chosen = new Set(this.find(ids).map(({ note }) => note));
    for (const [bar, events] of this.eventsWith(ids)) {
      for (const lane of bar.lanes) {
        const own = events.filter((event) => eventsOf(lane).includes(event));
        if (!own.length) continue;
        this.changed.add(bar);
        const emptied: Event[] = [];
        for (const event of own) {
          if (event.kind === 'rest') {
            for (const note of event.tags) setAttribute(note, 'print-object', 'no');
            continue;
          }
          const gone = event.tags.filter((note) => chosen.has(note));
          for (const note of gone) this.cutTies(bar, note, true, true);
          const left = event.tags.filter((note) => !chosen.has(note));
          if (left.length) this.leave(event, left);
          else if (event.kind === 'grace') {
            lane.pieces = lane.pieces.filter((piece) => piece !== event);
            const near = eventsOf(lane).filter(({ kind, at }) => kind === 'grace' && at === event.at);
            for (const { tags } of near) for (const note of tags) remove(note, 'beam');
            if (near.length > 1) joinBeam(near);
          }
          else emptied.push(event);
        }
        this.empty(bar, lane, emptied);
      }
    }
    return this.finish([]);
  }

  /** Part of a chord stays. What belongs to the whole of it is written at its first note. */
  private leave(event: Event, left: Tag[]) {
    const [first] = event.tags;
    if (left[0] !== first) {
      remove(left[0], 'chord');
      for (const part of [...tags(first, 'beam'), ...tags(first, 'lyric')]) insert(left[0], part);
      for (const part of notations(first).flatMap((group) => tags(group)).filter(({ name }) => name !== 'tied')) addNotation(left[0], part);
    }
    event.tags = left;
  }

  private empty(bar: Open, lane: Lane, events: Event[]) {
    /** Rests that follow each other are written as one. */
    const runs: Event[][] = [];
    for (const event of events) {
      this.cutSlurs(bar, event);
      if (isTuplet(event)) {
        const rest = this.restLike(event);
        lane.pieces = lane.pieces.map((piece) => (piece === event ? rest : piece));
        continue;
      }
      const run = runs.at(-1);
      const last = run?.at(-1);
      if (last && last.at + last.length === event.at) run!.push(event);
      else runs.push([event]);
    }
    for (const run of runs) {
      const length = run.reduce((sum, event) => sum + event.length, 0);
      this.put(bar, lane, run[0].at, this.rests(bar, run[0].at, length, run[0].tags[0]), OWN);
    }
    const all = eventsOf(lane);
    if (!all.every(({ kind }) => kind === 'rest' || kind === 'gap')) return;
    const staff = staffOf(all[0].tags[0]);
    const main = lanesOf(bar, staff)[0] === lane || all.some(({ kind }) => kind === 'gap');
    if (!main) for (const { tags } of all) for (const rest of tags) setAttribute(rest, 'print-object', 'no');
    else if (!all.some(isTuplet) && !all.some(({ kind }) => kind === 'gap') && lane.start === 0 && endOf(lane) === bar.length) {
      this.put(bar, lane, 0, this.rests(bar, 0, bar.length, all[0].tags[0]), OWN);
    }
  }

  /** The same place in a triplet, but silent. */
  private restLike(event: Event): Event {
    const [first] = event.tags;
    const rest = copy(first);
    rest.children = rest.children.filter(
      (child) => typeof child === 'string' || ['duration', 'voice', 'type', 'dot', 'time-modification', 'staff', 'notations'].includes(child.name),
    );
    dropNotation(rest, ({ name }) => name !== 'tuplet');
    setName(rest, null);
    insert(rest, make('rest'));
    return { ...event, kind: 'rest', tags: [rest] };
  }

  /**
   * Write a new note, chord or rest. One that is too long for the bar goes on in the next, tied.
   * Where a note begins already, it joins it, unless told to replace it.
   */
  place(
    { bar: index, staff, at }: Place,
    value: Value,
    pitches: readonly Pitch[] | null,
    { name = null, lower = false, replace = false }: { name?: NameStyle | null; lower?: boolean; replace?: boolean } = {},
  ): Outcome {
    const bar = this.barAt(index);
    const lane = this.laneFor(bar, staff);
    const there = eventsOf(lane).find((event) => event.at === at && event.length > 0);
    const length = lengthOfValue(value, bar.context.quarter);
    const make = (pitch: Pitch) => this.newNote(lane, staff, pitch, name, lower);

    // Into a chord, or in place of one part of a triplet, whose lengths stay.
    if (there && ((pitches && there.kind === 'notes' && !replace) || isTuplet(there))) {
      this.changed.add(bar);
      let event = there;
      if (!pitches) {
        if (there.kind === 'notes') this.empty(bar, lane, [there]);
        return this.finish([], { bar: index, staff, at: at + there.length });
      }
      const added = pitches.filter((pitch) => !there.tags.some((tag) => sameKey(pitchOf(tag), pitch))).map(make);
      const model = there.tags[0];
      for (const note of added) {
        for (const part of ['duration', 'type', 'dot', 'time-modification']) {
          remove(note, part);
          for (const tag of tags(model, part)) insert(note, copy(tag));
        }
      }
      if (there.kind === 'rest') {
        for (const tag of notations(model).flatMap((group) => tags(group))) addNotation(added[0], tag);
        event = { ...there, kind: 'notes', tags: [] };
        lane.pieces = lane.pieces.map((piece) => (piece === there ? event : piece));
      } else this.freeStems(bar, model);
      event.tags.push(...added);
      event.tags.forEach((note, i) => this.setChord(note, i > 0));
      for (const note of added) bar.touched.add(note);
      return this.finish(added, { bar: index, staff, at: at + event.length });
    }

    const selected: Tag[] = [];
    let place: Place = { bar: index, staff, at };
    let left = length;
    let before: Tag[] = [];
    while (left > 0 && place.bar < this.text.bars.length) {
      const now = this.barAt(place.bar);
      const into = this.laneFor(now, staff);
      const here = Math.min(left, now.length - place.at);
      const whole = here === length ? [value] : valuesFor(here, place.at, now.context.quarter);
      let start = place.at;
      const events = whole.map((one): Event => {
        const long = lengthOfValue(one, now.context.quarter);
        const notes = pitches ? pitches.map(make) : [this.newRest(into, staff)];
        notes.forEach((note, i) => {
          setLength(note, long, one);
          this.setChord(note, i > 0);
          if (pitches && before[i]) {
            addTie(before[i], 'start');
            addTie(note, 'stop');
          }
          now.touched.add(note);
        });
        before = notes;
        selected.push(...notes);
        start += long;
        return { at: start - long, length: long, kind: pitches ? 'notes' : 'rest', tags: notes };
      });
      if (events.length) this.put(now, into, place.at, events);
      left -= here;
      place = place.at + here < now.length ? { ...place, at: place.at + here } : { ...place, bar: place.bar + 1, at: 0 };
    }
    const last = this.text.bars.length - 1;
    return this.finish(pitches ? selected : [], place.bar > last ? { bar: last, staff, at: 0 } : place);
  }

  /** Write the names of notes, or stop. `lower` is for notes that had no name yet. */
  name(ids: readonly string[], style: NameStyle | null, lower = false): Outcome {
    return this.forNotes(ids, (note) => {
      const named = attribute(note, 'data-name') !== undefined;
      setName(note, style);
      if (!named && style) setNameCase(note, lower);
    });
  }

  /** Write the names of notes in small or large letters. */
  nameCase(ids: readonly string[], lower: boolean): Outcome {
    return this.forNotes(ids, (note) => attribute(note, 'data-name') !== undefined && setNameCase(note, lower));
  }

  /** Move the names of notes, or with null back to their usual place. */
  moveNames(places: ReadonlyMap<string, Offset | null>): Outcome {
    for (const [id, to] of places) this.forNotes([id], (note) => moveName(note, to));
    return this.finish([]);
  }

  private forNotes(ids: readonly string[], change: (note: Tag) => void): Outcome {
    const chosen = this.find(ids);
    for (const { bar, note } of chosen) {
      if (!find(note, 'pitch')) continue;
      change(note);
      this.changed.add(bar);
    }
    return this.finish(chosen.map(({ note }) => note));
  }

  // Finding things

  private barAt(index: number): Open {
    const known = this.open.get(index);
    if (known) return known;
    const context = this.contexts[index];
    const bar = readBar(this.text.bars[index], context);
    const places = new Map(
      bar.lanes.flatMap((lane) => eventsOf(lane).flatMap((event) => event.tags.map((tag) => [tag, { lane, event }] as const))),
    );
    const open: Open = { ...bar, index, context, places, touched: new Set(), needed: new Set(), beams: new Map(), old: new Set(bar.lanes.flatMap(eventsOf)) };
    open.needed = this.signsNeeded(open);
    for (const lane of open.lanes) open.beams.set(lane, beamsIn(eventsOf(lane)));
    this.open.set(index, open);
    return open;
  }

  private find(ids: readonly string[]): { bar: Open; note: Tag }[] {
    const notes = new Map<Open, Tag[]>();
    return ids.flatMap((id) => {
      const [, index, number] = /^n(\d+)-(\d+)$/.exec(id) ?? [];
      if (!index || Number(index) >= this.text.bars.length) return [];
      const bar = this.barAt(Number(index));
      if (!notes.has(bar)) notes.set(bar, notesOf(bar.root));
      const note = notes.get(bar)![Number(number)];
      return note ? [{ bar, note }] : [];
    });
  }

  /** The notes, chords and rests with any of these, by their bars and in order. */
  private eventsWith(ids: readonly string[]): Map<Open, Event[]> {
    const found = new Map<Open, Set<Event>>();
    for (const { bar, note } of this.find(ids)) {
      const event = bar.places.get(note)?.event;
      if (event) found.set(bar, (found.get(bar) ?? new Set()).add(event));
    }
    return new Map([...found].map(([bar, events]) => [bar, [...events].sort((a, b) => a.at - b.at)]));
  }

  /** The lane to write into, which is made if the staff is empty. It reaches over the whole bar. */
  private laneFor(bar: Open, staff: number): Lane {
    const [found] = lanesOf(bar, staff);
    const lane = found ?? { start: 0, pieces: [] };
    if (!found) {
      const empty = bar.lanes.length === 1 && !eventsOf(bar.lanes[0]).length;
      if (empty) {
        bar.lanes[0].pieces.push(...this.rests(bar, 0, bar.length, this.newRest(lane, staff)));
        return bar.lanes[0];
      }
      bar.lanes.push(lane);
      lane.pieces.push(...this.rests(bar, 0, bar.length, this.newRest(lane, staff)));
      return lane;
    }
    if (lane.start > 0 && bar.lanes.indexOf(lane) > 0) {
      lane.pieces.unshift(gap(0, lane.start));
      lane.start = 0;
    }
    const end = endOf(lane);
    if (end < bar.length) lane.pieces.push(gap(end, bar.length - end));
    return lane;
  }

  /** The note at the other end of a tie, unless it is taken by another. */
  private tiedTo(bar: Open, note: Tag, direction: 'start' | 'stop', taken?: ReadonlyMap<Tag, unknown>): { bar: Open; note: Tag } | null {
    if (!hasTie(note, direction)) return null;
    const event = bar.places.get(note)?.event;
    const pitch = pitchOf(note);
    if (!event || !pitch) return null;
    const forward = direction === 'start';
    const search = (where: Open, time: number) => {
      const found = [...where.places].flatMap(([other, place]) => {
        // Mostly 0, but notes of a broken chord can be tied to one that comes later.
        const wait = forward ? place.event.at - time : time - place.event.at - place.event.length;
        const fits = other !== note && wait >= 0 && hasTie(other, forward ? 'stop' : 'start') && sameKey(pitchOf(other), pitch);
        return fits ? [{ other, wait, voice: Number(textIn(other, 'voice') !== textIn(note, 'voice')) }] : [];
      });
      const next = Math.min(...found.map(({ wait }) => wait));
      // Two voices can hold the same key.
      const near = found.filter(({ wait }) => wait === next).sort((a, b) => a.voice - b.voice);
      return near.length ? { bar: where, note: (near.find(({ other }) => !taken?.has(other)) ?? near[0]).other } : null;
    };
    const near = search(bar, forward ? event.at + event.length : event.at);
    if (near) return near;
    const index = bar.index + (forward ? 1 : -1);
    if (index < 0 || index >= this.text.bars.length) return null;
    const next = this.barAt(index);
    return search(next, forward ? 0 : next.length);
  }

  // Changing a lane

  /** Untie a note from the one before or after it. */
  private cutTies(bar: Open, note: Tag, before: boolean, after: boolean) {
    for (const [type, wanted] of [['stop', before], ['start', after]] as const) {
      if (!wanted || !hasTie(note, type)) continue;
      const other = this.tiedTo(bar, note, type);
      dropTie(note, type);
      bar.touched.add(note);
      if (!other) continue;
      dropTie(other.note, type === 'stop' ? 'start' : 'stop');
      other.bar.touched.add(other.note);
      this.changed.add(other.bar);
    }
  }

  /** Slurs that began or ended here lose their other end too, or it would be joined with a later one. */
  private cutSlurs(bar: Open, event: Event) {
    for (const note of event.tags) {
      for (const slur of notationsOf(note, 'slur')) {
        const type = attribute(slur, 'type');
        const number = attribute(slur, 'number') ?? '1';
        const same = (tag: Tag) => tag.name === 'slur' && (attribute(tag, 'number') ?? '1') === number;
        if (type === 'continue') continue;
        const forward = type === 'start';
        const order = [...bar.places.keys()];
        for (let i = 0; i < SLUR; i++) {
          const where = bar.index + (forward ? i : -i);
          if (where < 0 || where >= this.text.bars.length) break;
          const there = this.barAt(where);
          const notes = i ? [...there.places.keys()] : forward ? order.slice(order.indexOf(note) + 1) : order.slice(0, order.indexOf(note));
          const other = (forward ? notes : notes.reverse()).find((tag) => notations(tag).some((group) => tags(group).some(same)));
          if (!other) continue;
          dropNotation(other, (tag) => same(tag) && attribute(tag, 'type') === (forward ? 'stop' : 'start'));
          this.changed.add(there);
          break;
        }
      }
      dropNotation(note, ({ name }) => name === 'slur');
    }
  }

  /**
   * Put events into a lane from some time on. Whatever sounds there makes room.
   * `before` says to keep the grace notes that lead to them, `untied` that ties were taken care of.
   */
  private put(bar: Open, lane: Lane, from: number, events: Event[], { before: kept = false, untied = false } = {}) {
    const to = events.reduce((sum, { length }) => sum + length, from);
    this.changed.add(bar);
    for (const group of this.tupletsIn(lane)) {
      const start = group[0].at;
      const end = group.at(-1)!.at + group.at(-1)!.length;
      if (end <= from || start >= to || (start >= from && end <= to)) continue;
      for (const event of group) for (const note of event.tags) this.cutTies(bar, note, true, true);
      for (const event of group) this.cutSlurs(bar, event);
      const rests = this.rests(bar, start, end - start, group[0].tags[0]);
      lane.pieces = this.merge(lane, (event) => !group.includes(event), rests);
    }
    const added: Event[] = [...events];
    const stays = (event: Event) =>
      event.length ? event.at + event.length <= from || event.at >= to : event.at < from || event.at >= to || (kept && event.at === from);
    for (const event of eventsOf(lane)) {
      if (stays(event)) continue;
      const end = event.at + event.length;
      const [first] = event.tags;
      const before = from - event.at;
      if (event.kind === 'notes' && !untied) for (const note of event.tags) this.cutTies(bar, note, before <= 0, true);
      if (event.kind === 'notes' && before <= 0 && !untied) this.cutSlurs(bar, event);
      if (before > 0) {
        if (event.kind === 'notes') added.push(...this.shorten(bar, event, before));
        else if (event.kind === 'rest') added.push(...this.rests(bar, event.at, before, first));
        else added.push(gap(event.at, before));
      }
      if (end > to) {
        if (event.kind === 'gap') added.push(gap(to, end - to));
        else added.push(...this.rests(bar, to, end - to, first));
      }
    }
    lane.pieces = this.merge(lane, stays, added);
    for (const event of added) for (const tag of event.tags) bar.places.set(tag, { lane, event });
  }

  /** A note that keeps only its beginning, written as several tied ones if need be. */
  private shorten(bar: Open, event: Event, length: number): Event[] {
    const { quarter } = bar.context;
    const single = valueOf(length, quarter);
    const values = single ? [single] : valuesFor(length, event.at, quarter);
    if (!values.length) return this.rests(bar, event.at, length, event.tags[0]);
    const parts = values.map(() => event.tags.map(copy));
    let at = event.at;
    return values.map((value, i): Event => {
      const long = lengthOfValue(value, quarter);
      const own = i ? parts[i] : event.tags;
      own.forEach((note, n) => {
        setLength(note, long, value);
        if (i) {
          dropNotation(note, ({ name }) => name !== 'tied');
          remove(note, 'lyric');
          dropTie(note, 'stop');
          addTie(note, 'stop');
          addTie(i > 1 ? parts[i - 1][n] : event.tags[n], 'start');
          setName(note, null);
        }
        bar.touched.add(note);
      });
      at += long;
      return { ...event, at: at - long, length: long, tags: own };
    });
  }

  /** The lane with other events. Marks between them stay at their time. */
  private merge(lane: Lane, keep: (event: Event) => boolean, added: Event[]): Lane['pieces'] {
    const rank = (event: Event) => (event.length ? 1 : 0);
    const events = [...eventsOf(lane).filter(keep), ...added].sort((a, b) => a.at - b.at || rank(a) - rank(b));
    const pieces: Lane['pieces'] = [];
    const others = lane.pieces.filter((piece) => !isEvent(piece));
    for (const event of events) {
      while (others.length && !isEvent(others[0])) {
        const mark = others[0];
        const inside = mark.at > event.at && mark.at < event.at + event.length;
        if (mark.at > event.at && !(inside && movable(mark.other))) break;
        others.shift();
        if (inside && typeof mark.other !== 'string') delay(mark.other, mark.at - event.at);
        pieces.push(inside ? { ...mark, at: event.at } : mark);
      }
      pieces.push(event);
    }
    return [...pieces, ...others];
  }

  private tupletsIn(lane: Lane): Event[][] {
    const groups: Event[][] = [];
    let open = false;
    for (const event of eventsOf(lane)) {
      if (event.kind === 'grace') continue;
      if (!isTuplet(event)) {
        open = false;
        continue;
      }
      const marks = (type: string) => event.tags.some((note) => notationsOf(note, 'tuplet', type).length);
      if (!open || marks('start')) groups.push([]);
      groups.at(-1)!.push(event);
      open = !marks('stop');
    }
    return groups;
  }

  private newNote(lane: Lane, staff: number, pitch: Pitch, name: NameStyle | null, lower: boolean): Tag {
    const note = this.newRest(lane, staff);
    remove(note, 'rest');
    setPitch(note, pitch);
    setName(note, name);
    setNameCase(note, name !== null && lower);
    return note;
  }

  /** A rest without a length. */
  private newRest(lane: Lane, staff: number): Tag {
    const model = eventsOf(lane).flatMap(({ tags }) => tags).find((tag) => tag.name === 'note');
    const voice = (model && textIn(model, 'voice')) || String((staff - 1) * 4 + 1);
    return make('note', make('rest'), make('voice', voice), make('staff', String(staff)));
  }

  private rests(bar: Open, from: number, length: number, model: Tag): Event[] {
    const { quarter } = bar.context;
    const rest = () => {
      const note = make('note', make('rest'));
      for (const part of ['voice', 'staff']) for (const tag of tags(model, part)) insert(note, copy(tag));
      return note;
    };
    if (from === 0 && length === bar.length && length === fullBar(bar.context)) {
      const note = rest();
      setAttribute(find(note, 'rest')!, 'measure', 'yes');
      setLength(note, length, null);
      return [{ at: 0, length, kind: 'rest', tags: [note] }];
    }
    const values = valuesFor(length, from, quarter);
    if (!values.length) return [gap(from, length)];
    let at = from;
    return values.map((value) => {
      const note = rest();
      const long = lengthOfValue(value, quarter);
      setLength(note, long, value);
      at += long;
      return { at: at - long, length: long, kind: 'rest', tags: [note] };
    });
  }

  private setChord(note: Tag, chord: boolean) {
    remove(note, 'chord');
    if (chord) insert(note, make('chord'));
  }

  // Making it look right again

  /** Lets stems find their side again, unless two voices share the staff and need theirs apart. */
  private freeStems(bar: Open, note: Tag) {
    const place = bar.places.get(note);
    if (!place || lanesOf(bar, staffOf(note)).length > 1) return;
    const group = bar.beams.get(place.lane)?.find((events) => events.includes(place.event)) ?? [place.event];
    if (group.some(({ tags }) => tags.some((tag) => staffOf(tag) !== staffOf(note)))) return;
    for (const { tags } of group) for (const tag of tags) remove(tag, 'stem');
  }

  /** The notes that need a sharp, flat or natural in front, as an earlier note or the key says something else. */
  private signsNeeded(bar: Open): Set<Tag> {
    const needed = new Set<Tag>();
    const notes = bar.lanes
      .flatMap((lane) => eventsOf(lane))
      .sort((a, b) => a.at - b.at || a.length - b.length)
      .flatMap(({ at, tags }) => tags.map((tag) => ({ at, tag })));
    const now = new Map<string, number>();
    const keys = new Map<number, number>();
    for (const { at, tag } of notes) {
      const pitch = pitchOf(tag);
      if (!pitch) continue;
      const line = `${staffOf(tag)}:${placeOf(pitch)}`;
      if (!keys.has(at)) keys.set(at, contextAt(bar, bar.context, at).fifths);
      if (at === 0 && hasTie(tag, 'stop')) continue;
      if ((now.get(line) ?? signOf(pitch.step, keys.get(at)!)) !== pitch.alter) needed.add(tag);
      now.set(line, pitch.alter);
    }
    return needed;
  }

  private writeSigns(bar: Open) {
    const needed = this.signsNeeded(bar);
    for (const lane of bar.lanes) {
      for (const tag of eventsOf(lane).flatMap(({ tags }) => tags)) {
        const pitch = pitchOf(tag);
        if (!pitch) continue;
        const changed = bar.touched.has(tag) || needed.has(tag) !== bar.needed.has(tag);
        if (!changed) continue;
        remove(tag, 'accidental');
        if (needed.has(tag)) insert(tag, make('accidental', SIGNS[pitch.alter] ?? 'natural'));
      }
    }
  }

  private writeBeams(bar: Open) {
    const { context } = bar;
    const beat = beatOf(context);
    // A bar that begins the piece in the middle ends on the last beat.
    const missing = /\simplicit="yes"/.test(bar.root.attributes) || bar.index === 0 ? Math.max(0, fullBar(context) - bar.length) : 0;
    const beatAt = (at: number) => Math.floor((at + missing) / beat);
    for (const lane of bar.lanes) {
      const events = eventsOf(lane).filter(({ length }) => length > 0);
      const old = bar.beams.get(lane) ?? [];
      const whole = old.filter((group) => {
        const from = events.indexOf(group[0]);
        return from >= 0 && group.every((event, i) => events[from + i] === event);
      });
      const kept = new Set(whole.flat());
      const parted = new Set(old.flat());
      const loose = events.filter((event) => !kept.has(event) && (parted.has(event) || !bar.old.has(event)));
      if (!loose.length) continue;
      const beats = new Set(loose.map(({ at }) => beatAt(at)));
      for (const { tags } of loose) for (const tag of tags) remove(tag, 'beam');
      let group: Event[] = [];
      const close = () => {
        if (group.length > 1) joinBeam(group);
        group = [];
      };
      for (const event of events) {
        const single = !kept.has(event) && flagsOf(event) > 0 && beats.has(beatAt(event.at));
        const last = group.at(-1);
        if (!single || (last && beatAt(last.at) !== beatAt(event.at))) close();
        if (!single) continue;
        group.push(event);
      }
      close();
    }
  }

  private finish(selected: Tag[], next?: Place): Outcome {
    const { text, obstacle } = this;
    const bars = [...text.bars];
    for (const bar of this.changed) {
      this.writeSigns(bar);
      this.writeBeams(bar);
      writeLanes(bar);
      bars[bar.index] = write(bar.root);
    }
    const chosen = new Set(selected);
    const ids = [...this.open.values()].flatMap((bar) =>
      notesOf(bar.root).flatMap((note, i) => (chosen.has(note) ? [noteId(bar.index, i)] : [])),
    );
    return { text: this.changed.size ? { ...text, bars } : text, selected: ids, obstacle, next };
  }
}

const gap = (at: number, length: number): Event => ({
  at,
  length,
  kind: 'gap',
  tags: [make('forward', make('duration', String(length)))],
});

const sameKey = (a: Pitch | null, b: Pitch | null) => Boolean(a && b) && midiOf(a!) === midiOf(b!);

/** Marks that can say when they start after the note they stand before. */
const movable = (mark: Tag | string) => typeof mark !== 'string' && (mark.name === 'direction' || mark.name === 'harmony');

function delay(mark: Tag, time: number) {
  const offset = numberIn(mark, 'offset') + time;
  remove(mark, 'offset');
  const after = ['footnote', 'level', 'voice', 'staff', 'sound', 'listening'];
  const before = mark.children.findIndex((child) => typeof child !== 'string' && after.includes(child.name));
  mark.children.splice(before < 0 ? mark.children.length : before, 0, make('offset', String(offset)));
}

/** How long notes are joined by a beam: a beat, or the whole bar in 3/8. */
const beatOf = ({ quarter, beats, unit }: Context) => (unit >= 8 && beats % 3 === 0 ? (quarter * 12) / unit : (quarter * 4) / Math.min(unit, 4));

function beamsIn(events: Event[]): Event[][] {
  const groups: Event[][] = [];
  let open = false;
  for (const event of events) {
    if (event.kind === 'grace') continue;
    const beam = event.tags.flatMap((tag) => tags(tag, 'beam')).find((tag) => (attribute(tag, 'number') ?? '1') === '1');
    const kind = beam?.children.join('').trim();
    if (kind === 'begin') groups.push([]);
    if (kind === 'begin' || open) groups.at(-1)!.push(event);
    if (kind) open = kind === 'begin' || (open && kind !== 'end');
  }
  return groups;
}

function joinBeam(group: Event[]) {
  const flags = group.map(flagsOf);
  const most = Math.max(...flags);
  for (let level = 1; level <= most; level++) {
    group.forEach(({ tags: [first] }, i) => {
      if (flags[i] < level) return;
      const before = i > 0 && flags[i - 1] >= level;
      const after = i < group.length - 1 && flags[i + 1] >= level;
      const kind = before && after ? 'continue' : before ? 'end' : after ? 'begin' : i ? 'backward hook' : 'forward hook';
      insert(first, { ...make('beam', kind), attributes: ` number="${level}"` });
    });
  }
}
