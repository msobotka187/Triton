import type { Audio } from './audio';
import type { ColourWheel } from './colour-wheel';
import { isHandheld } from './device';
import { anchor, COLOURS, textSize, WIDTHS, type Drawing, type Point } from './drawings';
import type { Box } from './drawn';
import { EditView, type Ghost } from './edit-view';
import { drawSheet } from './engrave';
import { fadeEdges } from './fade';
import { STRINGS } from './i18n';
import { ICONS } from './icons';
import { countText, EDITOR } from './i18n-editor';
import { textOf, withRoom, type Name } from './note-names';
import {
  contextAt,
  contextsOf,
  endOf,
  eventsOf,
  infosOf,
  join,
  lanesOf,
  lengthOfValue,
  midiOf,
  pitchAt,
  readBar,
  signOf,
  spell,
  split,
  type Bar,
  type Context,
  type Event as Struck,
  type Info,
  type NameStyle,
  type Offset,
  type Pitch,
  type SheetText,
  type Type,
} from './notation';
import { marksOf, timeAt, xOf, type Mark } from './placing';
import { ScoreEdit, type Outcome, type Place } from './score-edit';
import type { Settings } from './settings';
import { SheetZoom } from './sheet-zoom';
import type { Sheet, Sheets } from './sheets';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  page: document.querySelector<HTMLElement>('.editor')!,
  title: $('edit-title'),
  by: $('edit-by'),
  undo: $<HTMLButtonElement>('undo'),
  redo: $<HTMLButtonElement>('redo'),
  save: $<HTMLButtonElement>('save-sheet'),
  area: $('edit-area'),
  staves: $('edit-staves'),
  note: $('edit-note'),
  tools: $('tools'),
  touchSelect: $('touch-select'),
  touchHint: $('touch-hint'),
  selection: $('selection'),
  selected: $('selected'),
  selectHint: $('select-hint'),
  noteTools: $('note-tools'),
  signs: $('signs'),
  lengthTools: $('length-tools'),
  lengths: $('lengths'),
  tip: $('edit-tip'),
  inkTools: $('ink-tools'),
  remove: $<HTMLButtonElement>('delete-selected'),
  newNote: $('new-note'),
  newLengths: $('new-lengths'),
  newSigns: $('new-signs'),
  drawing: $('drawing'),
  kinds: $('kinds-of-ink'),
  names: $('names'),
  namesFor: $('names-for'),
  nameCase: $('name-case'),
  moveHint: $('move-hint'),
  namesBack: $<HTMLButtonElement>('names-back'),
  name: $<HTMLInputElement>('edit-name'),
  composer: $<HTMLInputElement>('edit-composer'),
  removeSheet: $<HTMLButtonElement>('delete-sheet'),
  leaving: $<HTMLDialogElement>('leaving'),
};

/** Wait this long, in ms, after the last change of width before drawing again. */
const SETTLE = 200;
/** A clicked note sounds this long, in seconds. */
const SAMPLE = 0.7;
/** A message stays this long, in ms. */
const MESSAGE = 5000;
/** Less than this, in px, is a click and no drag. */
const STILL = 4;
/** This close to the edge, in px, a drag scrolls the sheet. */
const EDGE = 36;
/** So many colours of the player's own have room beside the others. */
const OWN_COLOURS = 3;

type Tool = 'pick' | 'add' | 'pen';
type InkKind = Drawing['kind'] | 'eraser';

/** The sheet at one moment. Changes make a new one, so going back is only a matter of keeping them. */
interface Version {
  text: SheetText;
  drawings: readonly Drawing[];
  title: string;
  composer: string;
  /** What was selected when this version was left. */
  chosen: ReadonlySet<string>;
}

/** What a finger or the mouse is doing until it is lifted. */
interface Drag {
  pointer: number;
  kind: 'area' | 'line' | 'erase' | 'pan' | 'names';
  points: Point[];
  /** Where it is on the screen. */
  at: { clientX: number; clientY: number };
  moved: boolean;
  show?: (points: Point[]) => void;
  /** The notes whose names are moved. */
  names: ReadonlySet<string>;
  /** What was selected before, to which an area adds. */
  before: ReadonlySet<string>;
}

/** The page on which the player changes a sheet of their own. */
export class EditPage {
  private sheet: Sheet | null = null;
  private now: Version | null = null;
  private saved: Version | null = null;
  private past: Version[] = [];
  private future: Version[] = [];
  /** The field that is being typed in, whose letters count as one change. */
  private typing = '';
  private contexts: Context[] = [];
  /** The first bar of each part, and how many staves it has. */
  private parts: { from: number; staves: number }[] = [];

  private readonly view = new EditView(ui.staves);
  private drawnXml = '';
  private drawnWidth = 0;
  private drawnSize = 1;
  /** How much larger than its lines were drawn for the sheet shows. What does not fit is cut off. */
  private magnified = 1;
  private drawnZoom = 1;
  private readonly zoom: SheetZoom;
  private busy: Promise<void> | null = null;
  private again = false;
  private run = 0;

  private tool: Tool = 'pick';
  private chosen: Set<string> = new Set();
  private chosenInk: Set<Drawing> = new Set();
  private touchSelect: 'one' | 'several' | 'area' = 'one';
  private value: { type: Type; dots: number } = { type: 'quarter', dots: 0 };
  private rest = false;
  private sign: number | null = null;
  private newNames: NameStyle | null = null;
  /** Names are written in small letters from now on. */
  private lower = false;
  private ink: { kind: InkKind; colour: string } = { kind: 'pen', colour: COLOURS[1] };
  /** Each kind keeps its own. */
  private readonly widths = { pen: WIDTHS[0], highlighter: WIDTHS[2], text: WIDTHS[1], eraser: 0 };

  /** Where the next note from the piano goes. */
  private cursor: Place | null = null;
  /** Where the keys that are held went. */
  private struck: Place | null = null;
  private readonly held = new Set<number>();
  private hears = false;

  private drag: Drag | null = null;
  private dragged = false;
  private readonly fingers = new Map<number, Point>();
  /** The note whose name was pressed. */
  private pressed: string | null = null;
  private writing: HTMLInputElement | null = null;
  private moveTimer = 0;
  private timer = 0;
  private messageTimer = 0;

  private readonly handheld = isHandheld();
  private readonly fadeTools: () => void;
  private readonly infos = new Map<number, { text: string; infos: Info[]; bar: Bar }>();

  constructor(
    private readonly settings: Settings,
    private readonly sheets: Sheets,
    private readonly audio: Audio,
    private readonly wheel: ColourWheel,
    private readonly events: {
      onLeave(): void;
      onRemoved(id: string): void;
      onSettings(): void;
      /** Listen to a piano on a cable, if there is one. */
      hearPiano(): Promise<boolean>;
    },
  ) {
    fadeEdges(ui.area, ui.staves);
    this.fadeTools = fadeEdges(ui.tools);
    const page = this;
    this.zoom = new SheetZoom({
      area: ui.area,
      host: ui.staves,
      get size() {
        return page.magnified;
      },
      set size(size) {
        page.magnified = size;
      },
      redraw: () => {
        this.stopWriting(true);
        void this.draw();
      },
      follows: () => false,
    });
    this.listenToTools();
    this.listenToSheet();
    document.addEventListener('keydown', (event) => this.onKey(event));
    addEventListener('beforeunload', (event) => this.dirty && event.preventDefault());
    new ResizeObserver(() => {
      if (!this.now || ui.area.clientWidth === this.drawnWidth) return;
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        this.fitTitle();
        void this.draw();
      }, SETTLE);
    }).observe(ui.area);
  }

  private get strings() {
    return STRINGS[this.settings.language];
  }

  /** What a click can be off by, in px. */
  private get reach() {
    return this.handheld ? 14 : 5;
  }

  private get texts() {
    return EDITOR[this.settings.language];
  }

  get isOpen() {
    return this.sheet !== null;
  }

  /** Whether something is not saved yet. */
  get dirty() {
    const { now, saved } = this;
    return now !== null && saved !== null && !sameContent(now, saved);
  }

  async open(sheet: Sheet) {
    this.close();
    this.sheet = sheet;
    const { run } = this;
    this.setTool('pick');
    this.magnified = 1;
    ui.area.scrollTop = ui.tools.scrollTop = 0;
    this.say(this.strings.drawing);
    try {
      const { xml, drawings } = await this.sheets.musicOf(sheet.id);
      if (run !== this.run) return;
      const text = split(xml);
      this.contexts = contextsOf(text);
      this.parts = text.bars.flatMap((_, from) =>
        from === 0 || /<part\s/.test(text.gaps[from]) ? [{ from, staves: 1 }] : [],
      );
      this.parts.forEach((part, i) => {
        const bars = this.contexts.slice(part.from, this.parts[i + 1]?.from);
        part.staves = Math.max(1, ...bars.map(({ staves }) => staves));
      });
      this.lower = false;
      this.now = this.saved = { text, drawings, title: sheet.title, composer: sheet.composer, chosen: new Set() };
      this.lower = this.commonCase(this.allInfos()) ?? false;
      this.showTools();
      await this.draw();
      if (run === this.run) this.say('');
    } catch {
      if (run === this.run) this.say(this.strings.notDrawn);
    }
  }

  close() {
    this.run++;
    clearTimeout(this.timer);
    this.stopWriting(false);
    this.wheel.close();
    ui.leaving.close();
    this.toast('');
    this.sheet = this.now = this.saved = null;
    this.past = [];
    this.future = [];
    this.typing = '';
    this.chosen = new Set();
    this.chosenInk = new Set();
    this.touchSelect = 'one';
    this.cursor = this.struck = null;
    this.held.clear();
    this.fingers.clear();
    this.drag = null;
    this.infos.clear();
    this.drawnXml = '';
    this.view.clear();
  }

  relabel() {
    if (this.now) this.refresh();
  }

  /** Asks what to do with changes that are not saved. False if the player stays. */
  async mayLeave(): Promise<boolean> {
    if (!this.dirty) return true;
    const { leaving } = ui;
    const title = this.now!.title.trim() || this.sheet!.title;
    $('leaving-text').textContent = this.texts.edited(title);
    if (!leaving.open) leaving.showModal();
    const answer = await new Promise<string>((resolve) => {
      const choices = { 'leave-saving': 'save', 'leave-losing': 'lose', 'leave-not': 'stay' };
      for (const [id, choice] of Object.entries(choices)) $(id).onclick = () => resolve(choice);
      leaving.onclose = () => resolve('stay');
    });
    leaving.close();
    if (answer === 'save') return this.save();
    if (answer !== 'lose') return false;
    this.saved = this.now;
    return true;
  }

  private async save(): Promise<boolean> {
    const { sheet, now } = this;
    if (!sheet || !now) return false;
    ui.save.disabled = true;
    try {
      await this.sheets.save(sheet.id, now.title, now.composer, { xml: join(now.text), drawings: now.drawings });
    } catch {
      this.toast(this.texts.notSaved);
      this.showTools();
      return false;
    }
    if (this.sheet !== sheet) return true;
    // Without a name it keeps the old one.
    const kept = now.title.trim() ? now : { ...now, title: sheet.title };
    if (this.now === now) this.now = kept;
    this.saved = kept;
    this.showTools();
    return true;
  }

  // Versions

  private change(change: Partial<Version>, typing = '') {
    const { now } = this;
    if (!now) return;
    if (!typing || typing !== this.typing) this.past.push({ ...now, chosen: new Set(this.chosen) });
    this.typing = typing;
    this.future = [];
    this.now = { ...now, ...change };
  }

  private goBack(from: Version[], to: Version[]) {
    this.stopWriting(false);
    const version = from.pop();
    if (!version || !this.now) return;
    to.push({ ...this.now, chosen: new Set(this.chosen) });
    this.now = version;
    this.typing = '';
    this.chosen = new Set(version.chosen);
    this.chosenInk = new Set();
    this.tellTip();
    this.refresh();
  }

  private undo() {
    this.goBack(this.past, this.future);
  }

  private redo() {
    this.goBack(this.future, this.past);
  }

  /** Change the notes. */
  private edit(change: (edit: ScoreEdit) => Outcome): Outcome | null {
    if (!this.now) return null;
    const outcome = change(new ScoreEdit(this.now.text, this.contexts));
    this.tellTip(outcome.obstacle);
    if (outcome.text !== this.now.text) {
      this.change({ text: outcome.text });
      this.chosen = new Set(outcome.selected);
    }
    this.refresh();
    return outcome;
  }

  private refresh() {
    this.showTools();
    void this.draw();
  }

  // Drawing the sheet

  private draw(): Promise<void> {
    this.again = true;
    this.busy ??= this.drawAll().finally(() => {
      this.busy = null;
      // Something may have changed just as it finished.
      if (this.again) return this.draw();
    });
    return this.busy;
  }

  private async drawAll() {
    while (this.again) {
      this.again = false;
      const { now, run } = this;
      const width = ui.area.clientWidth - (2 * parseFloat(getComputedStyle(ui.staves).paddingLeft)) / this.drawnZoom;
      if (!now || width <= 0) return;
      // Where a name stands and how it is written changes nothing about the notes.
      const xml = withRoom(join(now.text), this.settings.language).replace(/ data-name(-\w+)?="[^"]*"/g, '');
      const { noteSize } = this.settings;
      const zoom = this.magnified;
      const stretch = () => ui.staves.style.setProperty('--zoom', String((this.drawnZoom = zoom)));
      if (xml !== this.drawnXml || ui.area.clientWidth !== this.drawnWidth || noteSize !== this.drawnSize) {
        // As large as in Pro.
        const paper = Math.min(46, Math.max(30, width / 28));
        const area = ui.area.clientWidth;
        let pages: string[];
        try {
          pages = await drawSheet(xml, width, Math.round(paper * noteSize));
        } catch (error) {
          if (run !== this.run) return;
          if (!this.drawnXml) throw error;
          // The change made something that cannot be drawn, so it is taken back.
          const before = this.past.pop();
          if (!before) return;
          this.now = before;
          this.chosen = new Set(before.chosen);
          this.toast(this.strings.notDrawn);
          this.showTools();
          this.again = true;
          continue;
        }
        if (run !== this.run) return;
        this.zoom.replace(zoom, () => {
          const { scrollLeft, scrollTop } = ui.area;
          stretch();
          this.view.show(pages);
          this.view.showGhost(null);
          ui.area.scrollTo(scrollLeft, scrollTop);
        });
        this.drawnXml = xml;
        this.drawnWidth = area;
        this.drawnSize = noteSize;
      } else if (zoom !== this.drawnZoom || this.zoom.waiting) {
        this.zoom.replace(zoom, () => {
          stretch();
          this.view.showGhost(null);
          this.view.resized();
        });
      }
      if (!this.again) this.showMarks();
    }
  }

  private showMarks() {
    const { now, view } = this;
    if (!now || !view.drawn.bars.length) return;
    view.ink.show(now.drawings, view.drawn);
    this.showChosen();
    this.showCursor();
  }

  private showChosen() {
    const pick = this.tool === 'pick';
    this.view.select(pick ? this.chosen : new Set(), pick ? this.chosenInk : new Set(), !this.handheld);
    this.showNames();
  }

  private showNames() {
    const names = new Map<string, Name>();
    for (const { id, pitch, name, lower, moved } of this.allInfos()) if (name && pitch) names.set(id, { pitch, style: name, lower, moved });
    this.view.writeNames(names, this.settings.language);
  }

  // Reading the sheet

  private read(bar: number) {
    const text = this.now!.text.bars[bar];
    const known = this.infos.get(bar);
    if (known?.text === text) return known;
    const context = this.contexts[bar];
    const fresh = { text, infos: infosOf(text, bar, context), bar: readBar(text, context) };
    this.infos.set(bar, fresh);
    return fresh;
  }

  private allInfos(): Info[] {
    return this.now ? this.now.text.bars.flatMap((_, bar) => this.read(bar).infos) : [];
  }

  private infoOf(id: string): Info | undefined {
    const bar = Number(/^n(\d+)-/.exec(id)?.[1] ?? -1);
    return this.now?.text.bars[bar] === undefined ? undefined : this.read(bar).infos.find((info) => info.id === id);
  }

  /** From a drawn bar and staff, counted over all parts, to those in the file. */
  private inFile({ bar, staff }: { bar: number; staff: number }) {
    let left = staff;
    for (const { from, staves } of this.parts) {
      if (left < staves) return { bar: from + bar, staff: left + 1 };
      left -= staves;
    }
    return { bar, staff: 1 };
  }

  private inDrawing({ bar, staff }: { bar: number; staff: number }) {
    const part = this.parts.findLastIndex(({ from }) => from <= bar);
    const above = this.parts.slice(0, part).reduce((sum, { staves }) => sum + staves, 0);
    return { bar: bar - this.parts[part].from, staff: above + staff - 1 };
  }

  /** The times of a bar and where they are drawn. */
  private marksIn(place: { bar: number; staff: number }): Mark[] {
    const { bar, infos } = this.read(place.bar);
    const drawn = this.view.drawn.bars[this.inDrawing(place).bar];
    const { notes, gap } = this.view.drawn;
    const known = infos.flatMap(({ id, at, length, pitch, grace }): Mark[] => {
      const note = notes.get(id);
      // A rest for the whole bar stands in its middle.
      return note && !grace && (pitch || length < bar.length) ? [[at, note.box.left]] : [];
    });
    return marksOf(known, [0, drawn.inside + gap * 1.4], [bar.length, drawn.right - gap]);
  }

  /** What there is to write over in a staff, as one row of events for the whole bar. */
  private eventsIn({ bar: index, staff }: { bar: number; staff: number }): Struck[] {
    const { bar } = this.read(index);
    const [lane] = lanesOf(bar, staff);
    const rest = (at: number, length: number): Struck => ({ at, length, kind: 'gap', tags: [] });
    if (!lane) return [rest(0, bar.length)];
    const end = endOf(lane);
    return [
      ...(lane.start ? [rest(0, lane.start)] : []),
      ...eventsOf(lane),
      ...(end < bar.length ? [rest(end, bar.length - end)] : []),
    ];
  }

  // The tools

  private listenToTools() {
    $('leave-editor').addEventListener('click', () => this.events.onLeave());
    ui.undo.addEventListener('click', () => this.undo());
    ui.redo.addEventListener('click', () => this.redo());
    ui.save.addEventListener('click', () => void this.save());

    ui.tools.addEventListener('click', ({ target }) => {
      const button = (target as Element).closest('button');
      if (!button || !this.now) return;
      const { tool, select, shift, sign, length, kind, names, case: letters, colour, width } = button.dataset;
      const fresh = this.tool === 'add';
      if (tool) this.setTool(tool as Tool);
      else if (select === 'all') this.selectAll();
      else if (select) this.setTouchSelect(select as 'several' | 'area');
      else if (shift) this.shift(Number(shift));
      else if (sign && fresh) this.setNew({ sign: this.sign === Number(sign) ? null : Number(sign) });
      else if (sign) this.alter(Number(sign));
      else if (length && fresh) this.setNew({ type: length as Type });
      else if (length) this.resize(length as Type);
      else if ('dot' in button.dataset && fresh) this.setNew({ dots: this.value.dots ? 0 : 1 });
      else if ('dot' in button.dataset) this.dot();
      else if ('rest' in button.dataset) this.setNew({ rest: !this.rest });
      else if (kind) this.setInkKind(kind as InkKind);
      else if (names) this.nameNotes(button.ariaPressed === 'true' ? null : (names as NameStyle)); // pressed again, it is off
      else if (letters) this.setCase(letters === 'lower');
      else if (colour) this.setInk({ colour });
      else if (width) this.setInk({ width: Number(width) });
      else if ('wheel' in button.dataset) this.wheel.open(button, ui.tools, (own) => this.addInk(own));
    });
    ui.remove.addEventListener('click', () => this.removeChosen());
    ui.namesBack.addEventListener('click', () => this.putNames(new Map(this.namedInfos().flatMap(({ id, moved }) => (moved ? [[id, null]] : [])))));

    for (const [field, input] of [['title', ui.name], ['composer', ui.composer]] as const) {
      input.addEventListener('input', () => {
        this.change({ [field]: input.value }, field);
        this.showTools();
      });
      input.addEventListener('blur', () => (this.typing = ''));
      input.addEventListener('keydown', (event) => event.key === 'Enter' && input.blur());
    }

    ui.removeSheet.addEventListener('click', async () => {
      if (!ui.removeSheet.classList.contains('is-sure')) {
        ui.removeSheet.classList.add('is-sure');
        ui.removeSheet.querySelector('span')!.textContent = this.strings.reallyRemoveSheet;
        return;
      }
      const { id } = this.sheet!;
      await this.sheets.remove(id);
      this.saved = this.now;
      this.events.onRemoved(id);
    });
    ui.removeSheet.addEventListener('blur', () => this.showRemoval());
  }

  private showRemoval() {
    ui.removeSheet.classList.remove('is-sure');
    ui.removeSheet.querySelector('span')!.textContent = this.strings.removeSheet;
  }

  private setTool(tool: Tool) {
    this.stopWriting(true);
    if (tool === 'add' && this.now) {
      const first = [...this.chosen].flatMap((id) => this.infoOf(id) ?? [])[0];
      if (first) this.cursor = { bar: first.bar, staff: first.staff, at: first.at };
      const styles = this.commonStyle(this.allInfos());
      if (this.tool !== 'add') this.newNames = styles ?? null;
      void this.events.hearPiano().then((hears) => {
        this.hears = hears;
        this.showCursor();
      });
    }
    this.tool = tool;
    this.held.clear();
    this.struck = null;
    ui.page.dataset.tool = tool;
    ui.page.dataset.ink = this.ink.kind;
    this.view.showGhost(null);
    this.tellTip();
    if (!this.now) return;
    this.showTools();
    this.showChosen();
    this.showCursor();
  }

  private setTouchSelect(mode: 'several' | 'area') {
    this.touchSelect = this.touchSelect === mode ? 'one' : mode;
    this.showTools();
  }

  private setNew(change: { type?: Type; dots?: number; rest?: boolean; sign?: number | null }) {
    const { type = this.value.type, dots = this.value.dots, rest = this.rest, sign = this.sign } = change;
    this.value = { type, dots };
    this.rest = rest;
    this.sign = sign;
    this.showTools();
  }

  /** Brings every tool in line with what is selected. */
  private showTools() {
    const { now, texts, strings, settings, tool } = this;
    if (!now) return;
    const { language } = settings;
    ui.title.textContent = now.title.trim() || texts.name;
    ui.title.classList.toggle('is-empty', !now.title.trim());
    ui.by.textContent = now.composer.trim() || strings.composer;
    ui.by.classList.toggle('is-empty', !now.composer.trim());
    this.fitTitle();
    ui.undo.disabled = !this.past.length;
    ui.redo.disabled = !this.future.length;
    ui.save.disabled = !this.dirty;
    if (ui.name.value !== now.title) ui.name.value = now.title;
    if (ui.composer.value !== now.composer) ui.composer.value = now.composer;
    this.showRemoval();

    press(ui.tools, 'tool', tool);
    ui.touchSelect.hidden = !(this.handheld && tool === 'pick');
    press(ui.touchSelect, 'select', this.touchSelect);
    ui.page.dataset.select = tool === 'pick' ? this.touchSelect : '';
    ui.touchHint.hidden = this.touchSelect === 'one';
    ui.touchHint.textContent = this.touchSelect === 'area' ? texts.areaHint : texts.severalHint;

    ui.selection.hidden = tool !== 'pick';
    ui.newNote.hidden = tool !== 'add';
    ui.drawing.hidden = tool !== 'pen';
    if (tool === 'pick') this.showSelection();
    if (tool === 'add') {
      const { value, rest, sign } = this;
      press(ui.newLengths, 'length', value.type);
      pressOne(ui.newLengths, '[data-dot]', value.dots > 0);
      pressOne(ui.newLengths, '[data-rest]', rest);
      press(ui.newSigns, 'sign', sign === null ? '' : String(sign));
      for (const button of ui.newSigns.querySelectorAll('button')) button.disabled = rest;
    }
    if (tool === 'pen') {
      press(ui.kinds, 'kind', this.ink.kind);
      ui.drawing.append(ui.inkTools);
      ui.inkTools.hidden = this.ink.kind === 'eraser';
      this.showInkTools(this.ink.colour, this.width);
    }

    const target = this.namesTarget();
    ui.namesFor.textContent = { chosen: texts.forSelected, new: texts.forNew, all: texts.forWhole }[target];
    const style = target === 'new' ? this.newNames : this.commonStyle(target === 'chosen' ? this.chosenInfos() : this.allInfos());
    press(ui.names, 'names', style ?? '');
    const named = this.namedInfos();
    const lower = target === 'new' ? this.lower : this.commonCase(named);
    const none = target === 'new' ? !this.newNames : !named.length;
    press(ui.nameCase, 'case', none || lower === undefined ? '' : lower ? 'lower' : 'upper');
    for (const button of ui.nameCase.querySelectorAll('button')) button.disabled = none;
    ui.moveHint.hidden = tool !== 'pick' || none;
    ui.moveHint.textContent = this.handheld ? texts.moveTapHint : texts.moveHint;
    ui.namesBack.hidden = tool !== 'pick' || !named.some(({ moved }) => moved);
    ui.selected.lang = language;
    this.fadeTools();
  }

  private fitTitle() {
    const { title, by } = ui;
    const top = title.closest('header')!;
    title.classList.remove('is-long');
    top.classList.remove('is-tight');
    top.classList.toggle('is-tight', [title, by].some((text) => text.scrollWidth > text.clientWidth));
    title.classList.toggle('is-long', title.scrollWidth > title.clientWidth);
  }

  private showSelection() {
    const { texts, settings, chosenInk } = this;
    const { language } = settings;
    const infos = this.chosenInfos();
    const notes = infos.filter(({ pitch }) => pitch);
    const nothing = !infos.length && !chosenInk.size;
    const [forms, count] = notes.length
      ? [texts.notesSelected, notes.length]
      : infos.length
        ? [texts.restsSelected, infos.length]
        : [texts.drawingsSelected, chosenInk.size];
    ui.selected.textContent = nothing ? texts.noneSelected : countText(forms, count as number, language);
    ui.selectHint.hidden = !nothing || (this.handheld && this.touchSelect !== 'one');
    ui.selectHint.textContent = this.handheld ? texts.tapHint : texts.selectHint;
    ui.noteTools.hidden = !notes.length;
    ui.lengthTools.hidden = !infos.length;
    ui.remove.hidden = nothing;

    // A natural counts only where the key says something else.
    const alters = new Set(
      notes.map(({ bar, pitch }) => {
        const { step, alter } = pitch!;
        return alter || signOf(step, this.contexts[bar].fifths) ? String(alter) : '';
      }),
    );
    press(ui.signs, 'sign', alters.size === 1 ? [...alters][0] : '');
    const timed = infos.filter(({ grace }) => !grace);
    const types = new Set(timed.map(({ type }) => type));
    press(ui.lengths, 'length', types.size === 1 ? [...types][0] : '');
    pressOne(ui.lengths, '[data-dot]', timed.length > 0 && timed.every(({ dots }) => dots > 0));

    const inkOnly = !infos.length && chosenInk.size > 0;
    ui.inkTools.hidden = !inkOnly;
    if (!inkOnly) return;
    ui.remove.before(ui.inkTools);
    const [colours, widths] = (['colour', 'width'] as const).map((part) => new Set([...chosenInk].map((ink) => ink[part])));
    this.showInkTools(colours.size === 1 ? ([...colours][0] as string) : '', widths.size === 1 ? ([...widths][0] as number) : 0);
  }

  /** Keep a colour from the wheel to choose from, and draw with it. */
  private addInk(colour: string) {
    const { settings } = this;
    settings.inks = [...settings.inks.filter((ink) => ink !== colour), colour].slice(-OWN_COLOURS);
    if (COLOURS.includes(colour)) settings.inks = settings.inks.filter((ink) => ink !== colour);
    this.events.onSettings();
    this.setInk({ colour });
  }

  private showInkTools(colour: string, width: number) {
    const { texts, settings } = this;
    const colours = [...new Set([...COLOURS, ...settings.inks, ...(colour ? [colour] : [])])];
    const thickness = [texts.thin, texts.medium, texts.thick];
    const key = (name: string, value: string | number, label: string, on: boolean, inside: string) =>
      `<button class="panel-key" type="button" data-${name}="${value}" aria-label="${label}" title="${label}" aria-pressed="${on}">${inside}</button>`;
    ui.inkTools.innerHTML = `
      <div class="part"><span>${texts.colour}</span><div class="keys full" role="group" aria-label="${texts.colour}">
        ${colours.map((one) => key('colour', one, one.toUpperCase(), one === colour, `<i class="swatch" style="--colour:${one}"></i>`)).join('')}
        <button class="panel-key" type="button" data-wheel aria-label="${texts.addColour}" title="${texts.addColour}">${ICONS.plus}</button>
      </div></div>
      <div class="part"><span>${texts.width}</span><div class="keys full" role="group" aria-label="${texts.width}">
        ${WIDTHS.map((one, i) => key('width', one, thickness[i], one === width, `<i class="stroke" style="--thick:${one / 10}rem"></i>`)).join('')}
      </div></div>`;
  }

  private tellTip(obstacle?: Outcome['obstacle']) {
    ui.tip.textContent = obstacle === 'room' ? this.texts.noRoom : obstacle === 'tuplet' ? this.texts.inTuplet : '';
    ui.tip.hidden = !obstacle;
    if (obstacle && this.tool === 'add') this.toast(ui.tip.textContent);
  }

  // Selected notes

  private chosenInfos(): Info[] {
    return [...this.chosen].flatMap((id) => this.infoOf(id) ?? []);
  }

  private choose(notes: Iterable<string>, drawings: Iterable<Drawing> = []) {
    this.chosen = new Set(notes);
    this.chosenInk = new Set(drawings);
    this.tellTip();
    this.showTools();
    this.showChosen();
  }

  private selectAll() {
    if (this.tool !== 'pick') this.setTool('pick');
    this.choose(this.allInfos().flatMap(({ id, pitch, hidden }) => (pitch && !hidden ? [id] : [])), this.now!.drawings);
  }

  private shift(halfTones: number) {
    const outcome = this.edit((edit) => edit.shift([...this.chosen], halfTones));
    if (outcome) this.sound(outcome.selected);
  }

  private alter(sign: number) {
    const outcome = this.edit((edit) => edit.alter([...this.chosen], sign));
    if (outcome) this.sound(outcome.selected);
  }

  private resize(type: Type) {
    this.edit((edit) => edit.resize([...this.chosen], { type, dots: 0 }));
  }

  private dot() {
    const dotted = this.chosenInfos().every(({ dots, grace }) => grace || dots > 0);
    this.edit((edit) => edit.dot([...this.chosen], !dotted));
  }

  private removeChosen() {
    if (!this.now || (!this.chosen.size && !this.chosenInk.size)) return;
    const { chosenInk } = this;
    const { text } = new ScoreEdit(this.now.text, this.contexts).erase([...this.chosen]);
    this.change({ text, drawings: this.now.drawings.filter((ink) => !chosenInk.has(ink)) });
    this.chosen = new Set();
    this.chosenInk = new Set();
    this.tellTip();
    this.refresh();
  }

  /** Lets the first notes of a selection be heard. */
  private sound(ids: readonly string[]) {
    const infos = ids.slice(0, 40).flatMap((id) => this.infoOf(id) ?? []);
    const [first] = infos;
    const struck = infos.filter(({ bar, at, pitch }) => pitch && bar === first.bar && at === first.at);
    for (const midi of new Set(struck.map(({ pitch }) => midiOf(pitch!)))) void this.audio.playNote(midi, SAMPLE);
  }

  // Note names

  private namesTarget(): 'chosen' | 'new' | 'all' {
    if (this.tool === 'add') return 'new';
    return this.tool === 'pick' && this.chosenInfos().some(({ pitch }) => pitch) ? 'chosen' : 'all';
  }

  /** The style all of these notes share: null for none, undefined if they differ. */
  private commonStyle(infos: readonly Info[]): NameStyle | null | undefined {
    const styles = new Set(infos.filter(({ pitch }) => pitch).map(({ name }) => name));
    return styles.size > 1 ? undefined : ([...styles][0] ?? null);
  }

  private nameNotes(style: NameStyle | null) {
    const target = this.namesTarget();
    if (target === 'new') {
      this.newNames = style;
      this.showTools();
      return;
    }
    const ids = target === 'chosen' ? [...this.chosen] : this.allInfos().map(({ id }) => id);
    // Naming the whole sheet selects nothing.
    this.edit((edit) => ({ ...edit.name(ids, style, this.lower), selected: [...this.chosen] }));
  }

  /** The notes with a name that the buttons are for. */
  private namedInfos(): Info[] {
    const infos = this.namesTarget() === 'chosen' ? this.chosenInfos() : this.allInfos();
    return infos.filter(({ name, pitch }) => name && pitch);
  }

  /** Whether the names of these notes are all in small letters, or all not. Undefined if they differ or there are none. */
  private commonCase(infos: readonly Info[]): boolean | undefined {
    const cases = new Set(infos.filter(({ name, pitch }) => name && pitch).map(({ lower }) => lower));
    return cases.size === 1 ? [...cases][0] : undefined;
  }

  private setCase(lower: boolean) {
    this.lower = lower;
    if (this.namesTarget() === 'new') {
      this.showTools();
      return;
    }
    const ids = this.namedInfos().map(({ id }) => id);
    this.edit((edit) => ({ ...edit.nameCase(ids, lower), selected: [...this.chosen] }));
  }

  /** Names go where the player wants them, or with null back to where they usually are. */
  private putNames(places: ReadonlyMap<string, Offset | null>) {
    this.edit((edit) => ({ ...edit.moveNames(places), selected: [...this.chosen] }));
  }

  // New notes

  /** What a click there would write. */
  private targetAt(point: Point) {
    const at = this.view.staffAt(point);
    if (!at || !this.now) return null;
    const file = this.inFile(at);
    const { gap, bars } = this.view.drawn;
    const { quarter } = this.contexts[file.bar];
    const step = Math.max(1, lengthOfValue({ type: this.value.type, dots: 0 }, quarter));
    const marks = this.marksIn(file);
    const time = timeAt(point.x - gap * 0.6, this.eventsIn(file), step, marks);
    const context = contextAt(this.read(file.bar).bar, this.contexts[file.bar], time);
    const { top, bottom } = bars[at.bar].staves[at.staff];
    const middle = (top + bottom) / 2;
    const reach = Math.max(-10, Math.min(18, Math.round((bottom - point.y) / (gap / 2))));
    const written = pitchAt((context.lines[file.staff] ?? 30) + reach, context.fifths);
    const pitch: Pitch = {
      ...written,
      alter: this.sign ?? written.alter,
      octave: written.octave + (context.octaves[file.staff] ?? 0),
    };
    const place: Place = { ...file, at: time };
    return { place, pitch, reach, x: xOf(time, marks), y: this.rest ? middle : bottom - (reach * gap) / 2 };
  }

  private showGhostAt(point: Point) {
    const target = this.busy ? null : this.targetAt(point);
    if (!target) {
      this.view.showGhost(null);
      return;
    }
    const { reach, x, y, pitch } = target;
    const { gap } = this.view.drawn;
    const beyond = reach < 0 ? range(-2, reach) : range(10, reach);
    const ghost: Ghost = {
      x,
      y,
      type: this.value.type,
      dotted: this.value.dots > 0,
      rest: this.rest,
      sign: this.rest ? null : this.sign,
      down: reach >= 4,
      ledgers: this.rest ? [] : beyond.map((line) => reach - line),
      name: this.newNames && !this.rest ? { text: textOf({ pitch, lower: this.lower }, this.settings.language), y: y + gap * (reach >= 4 ? 5.6 : 2.4) } : null,
    };
    this.view.showGhost(ghost);
  }

  private async placeAt(point: Point) {
    await this.busy;
    const target = this.targetAt(point);
    if (!target) return;
    const { place, pitch } = target;
    const midi = midiOf(pitch);
    if (midi < 21 || midi > 108) return;
    const outcome = this.write(place, this.rest ? null : pitch);
    if (!this.rest && outcome) void this.audio.playNote(midi, SAMPLE);
  }

  private write(place: Place, pitch: Pitch | null, replace = false): Outcome | null {
    const outcome = this.edit((edit) => edit.place(place, this.value, pitch && [pitch], { name: this.newNames, lower: this.lower, replace }));
    // A sign is meant for one note.
    this.sign = null;
    if (outcome?.next) this.cursor = outcome.next;
    this.showTools();
    return outcome;
  }

  /** A key goes down on the real piano. Keys struck while others are held make a chord. */
  press(midi: number) {
    if (!this.now || this.tool !== 'add' || !this.view.drawn.bars.length) return;
    const chord = this.held.size > 0 && this.struck;
    this.held.add(midi);
    this.cursor ??= { bar: 0, staff: 1, at: 0 };
    const place = chord || this.cursor;
    const { fifths } = contextAt(this.read(place.bar).bar, this.contexts[place.bar], place.at);
    if (this.rest) this.setNew({ rest: false });
    const next = this.cursor;
    this.struck = place;
    this.write(place, spell(midi, fifths, fifths >= 0), !chord);
    if (chord) this.cursor = next;
    void this.busy?.then(() => this.scrollToCursor());
  }

  letGo(midi: number) {
    this.held.delete(midi);
  }

  private showCursor() {
    const { cursor, view } = this;
    const show = this.tool === 'add' && this.hears && this.now && view.drawn.bars.length;
    if (show && !cursor) this.cursor = { bar: 0, staff: 1, at: 0 };
    const place = show ? this.cursor : null;
    view.showCursor(place && { ...this.inDrawing(place), x: xOf(place.at, this.marksIn(place)) + view.drawn.gap * 0.6 });
  }

  private scrollToCursor() {
    if (!this.cursor) return;
    const { bar, staff } = this.inDrawing(this.cursor);
    const place = this.view.drawn.bars[bar]?.staves[staff];
    if (!place) return;
    const { area, staves } = ui;
    const [top, bottom] = [staves.offsetTop + place.top - 60, staves.offsetTop + place.bottom + 60];
    if (top < area.scrollTop) area.scrollTo({ top });
    else if (bottom > area.scrollTop + area.clientHeight) area.scrollTo({ top: bottom - area.clientHeight });
    const x = staves.offsetLeft + xOf(this.cursor.at, this.marksIn(this.cursor));
    if (x < area.scrollLeft + 60 || x > area.scrollLeft + area.clientWidth - 60) area.scrollLeft = x - area.clientWidth / 3;
  }

  // Drawing on the sheet

  private setInkKind(kind: InkKind) {
    this.stopWriting(true);
    this.ink = { ...this.ink, kind };
    ui.page.dataset.ink = kind;
    this.showTools();
  }

  private get width() {
    return this.widths[this.ink.kind];
  }

  private setInk(change: { colour?: string; width?: number }) {
    if (this.tool === 'pen' && change.width) this.widths[this.ink.kind] = change.width;
    if (change.colour) this.ink.colour = change.colour;
    if (this.tool === 'pick' && this.chosenInk.size && this.now) {
      const changed = new Map([...this.chosenInk].map((ink) => [ink, { ...ink, ...change }]));
      this.change({ drawings: this.now.drawings.map((ink) => changed.get(ink) ?? ink) });
      this.chosenInk = new Set(changed.values());
      this.showMarks();
    }
    if (this.writing) this.styleWriting(this.writing);
    this.showTools();
  }

  private addDrawing(points: readonly Point[], text?: string) {
    const { width } = this;
    const { kind, colour } = this.ink;
    if (kind === 'eraser' || !this.now) return;
    const drawing: Drawing = { kind, colour, width, points: anchor(points, this.view.drawn), ...(text && { text }) };
    this.change({ drawings: [...this.now.drawings, drawing] });
    this.showMarks();
    this.showTools();
  }

  private styleWriting(input: HTMLInputElement) {
    input.style.color = this.ink.colour;
    input.style.fontSize = `max(16px, ${textSize(this.widths.text, this.view.drawn.gap)}px)`;
  }

  /** Opens a field on the sheet to write into, for a new text or one that is there. */
  private startWriting(point: Point) {
    if (this.writing) {
      this.stopWriting(true);
      return;
    }
    const old = this.view.drawingAt(point, this.reach);
    const known = old?.kind === 'text' ? old : null;
    if (known) {
      this.ink.colour = known.colour;
      this.widths.text = known.width;
      this.view.ink.hide(known);
      this.showTools();
    }
    const box = known && this.view.ink.boxOf(known);
    const at = box ? { x: box.left, y: (box.top + box.bottom) / 2 } : point;
    const input = document.createElement('input');
    input.className = 'ink-input';
    input.ariaLabel = this.texts.writing;
    input.maxLength = 80;
    input.value = known?.text ?? '';
    input.style.left = `${at.x}px`;
    input.style.top = `${at.y}px`;
    this.styleWriting(input);
    const fit = () => (input.size = Math.max(6, input.value.length + 1));
    fit();
    input.addEventListener('input', fit);
    input.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') this.stopWriting(true);
      if (event.key === 'Escape') this.stopWriting(false);
    });
    input.addEventListener('blur', ({ relatedTarget }) => {
      // Choosing another colour or width is part of writing.
      if (!(relatedTarget instanceof Element && ui.inkTools.contains(relatedTarget))) this.stopWriting(true);
    });
    this.finishWriting = (keep) => {
      const text = input.value.trim();
      const { colour } = this.ink;
      const width = this.widths.text;
      if (!keep || (!text && !known)) this.showMarks();
      else if (!known) this.addDrawing([at], text);
      else {
        const changed = this.now!.drawings.flatMap((ink) => (ink !== known ? [ink] : text ? [{ ...known, text, colour, width }] : []));
        this.change({ drawings: changed });
        this.showMarks();
        this.showTools();
      }
    };
    this.writing = input;
    ui.staves.append(input);
    input.focus();
  }

  private finishWriting: (keep: boolean) => void = () => {};

  private stopWriting(keep: boolean) {
    const { writing } = this;
    if (!writing) return;
    this.writing = null;
    writing.remove();
    this.finishWriting(keep);
  }

  // Fingers, mouse and keys

  private listenToSheet() {
    const { area } = ui;
    area.addEventListener('pointerdown', (event) => this.onDown(event));
    area.addEventListener('pointermove', (event) => this.onMove(event));
    area.addEventListener('pointerup', (event) => this.onUp(event, true));
    area.addEventListener('pointercancel', (event) => this.onUp(event, false));
    area.addEventListener('pointerleave', () => this.view.showGhost(null));
    area.addEventListener('click', (event) => this.onClick(event));
    area.addEventListener('contextmenu', (event) => this.handheld && event.preventDefault());
  }

  private onDown(event: PointerEvent) {
    const { pointerType, pointerId, clientX, clientY, shiftKey } = event;
    this.dragged = false;
    this.pressed = null;
    if (!this.now || this.zoom.waiting || event.button > 1 || event.target === this.writing) return;
    if (pointerType === 'touch') {
      this.fingers.set(pointerId, { x: clientX, y: clientY });
      if (this.fingers.size > 1) {
        this.stopDrag();
        this.dragged = true;
        return;
      }
    }
    if (this.tool === 'pick') this.pressed = (event.target as Element).closest<HTMLElement>('.note-name')?.dataset.note ?? null;
    const kind = event.button === 1 ? 'pan' : this.dragKind(shiftKey, pointerType === 'touch');
    if (!kind) return;
    // Keeps the page from selecting text or dragging pictures instead.
    event.preventDefault();
    ui.area.focus({ preventScroll: true });
    ui.area.setPointerCapture(pointerId);
    const extend = event.ctrlKey || event.metaKey;
    this.drag = {
      pointer: pointerId,
      kind,
      points: [this.view.pointAt(event)],
      at: { clientX, clientY },
      moved: false,
      before: extend ? this.chosen : new Set(),
      // One of the selected notes takes the others along.
      names: this.pressed === null ? new Set() : this.chosen.has(this.pressed) ? new Set(this.chosen) : new Set([this.pressed]),
    };
    if (kind === 'line') {
      const { colour, kind: ink } = this.ink;
      this.drag.show = this.view.ink.begin({ kind: ink as Drawing['kind'], colour, width: this.width, points: [] });
      this.drag.show(this.drag.points);
    }
    if (kind === 'erase') this.eraseAt(this.drag.points[0]);
    this.scrollAlong();
  }

  private dragKind(shift: boolean, touch: boolean): Drag['kind'] | null {
    if (this.tool === 'pick') {
      if ((shift && !touch) || this.touchSelect === 'area') return 'area';
      if (this.pressed !== null && (!touch || this.chosen.has(this.pressed))) return 'names';
      // A finger scrolls by itself.
      return touch ? null : 'pan';
    }
    if (this.tool !== 'pen' || this.ink.kind === 'text') return null;
    return this.ink.kind === 'eraser' ? 'erase' : 'line';
  }

  private onMove(event: PointerEvent) {
    const { pointerId, clientX, clientY } = event;
    const finger = this.fingers.get(pointerId);
    if (finger !== undefined && this.fingers.size > 1) {
      // The sheet follows two fingers by the middle of them.
      if (getComputedStyle(ui.area).touchAction === 'none') {
        ui.area.scrollLeft -= (clientX - finger.x) / this.fingers.size;
        ui.area.scrollTop -= (clientY - finger.y) / this.fingers.size;
      }
      this.fingers.set(pointerId, { x: clientX, y: clientY });
      return;
    }
    const { drag } = this;
    if (drag?.pointer === pointerId && drag.kind === 'pan') {
      const [x, y] = [clientX - drag.at.clientX, clientY - drag.at.clientY];
      if (!drag.moved && Math.hypot(x, y) < STILL) return;
      drag.moved = true;
      drag.at = { clientX, clientY };
      ui.area.classList.add('is-panning');
      ui.area.scrollLeft -= x;
      ui.area.scrollTop -= y;
      return;
    }
    if (drag?.pointer === pointerId) {
      // A fast pen reports several places at once.
      const steps = drag.kind === 'line' ? (event.getCoalescedEvents?.() ?? []) : [];
      drag.at = { clientX, clientY };
      for (const step of steps.length ? steps : [event]) this.dragTo(step);
      return;
    }
    if (this.tool !== 'add' || event.pointerType === 'touch') return;
    cancelAnimationFrame(this.moveTimer);
    this.moveTimer = requestAnimationFrame(() => this.tool === 'add' && this.now && !this.zoom.waiting && this.showGhostAt(this.view.pointAt(event)));
  }

  private dragTo(at: { clientX: number; clientY: number }) {
    const { drag } = this;
    if (!drag) return;
    const point = this.view.pointAt(at);
    const last = drag.points[drag.points.length - 1];
    const [first] = drag.points;
    if (!drag.moved && Math.hypot(point.x - first.x, point.y - first.y) < (drag.kind === 'line' ? 1 : STILL)) return;
    drag.moved = true;
    if (drag.kind === 'names') {
      // Not beyond the paper, where it could not be reached again.
      const { clientWidth, clientHeight } = ui.staves;
      const [x, y] = [Math.max(0, Math.min(clientWidth, point.x)), Math.max(0, Math.min(clientHeight, point.y))];
      this.view.dragNames(drag.names, x - first.x, y - first.y);
      return;
    }
    if (drag.kind === 'area') {
      drag.points[1] = point;
      this.view.showArea(boxOf(first, point));
      this.selectWithin(boxOf(first, point), drag.before);
    } else if (Math.hypot(point.x - last.x, point.y - last.y) > 1.5) {
      drag.points.push(point);
      if (drag.kind === 'erase') this.eraseAt(point);
      else drag.show?.(drag.points);
    }
  }

  private selectWithin(box: Box, before: ReadonlySet<string>) {
    const { notes, drawings } = this.view.within(box, this.now!.drawings);
    const chosen = new Set([...before, ...notes]);
    const same = chosen.size === this.chosen.size && notes.every((id) => this.chosen.has(id)) && drawings.length === this.chosenInk.size;
    if (!same) this.choose(chosen, drawings);
  }

  /** While dragging near the edge, the sheet scrolls on. */
  private scrollAlong() {
    const { drag } = this;
    if (!drag || drag.kind === 'line' || drag.kind === 'pan') return;
    const { left, top, right, bottom } = ui.area.getBoundingClientRect();
    const { clientX, clientY } = drag.at;
    const over = (at: number, from: number, to: number) => Math.min(0, at - from - EDGE) + Math.max(0, at - to + EDGE);
    const [x, y] = [over(clientX, left, right), over(clientY, top, bottom)];
    if ((x || y) && drag.moved) {
      ui.area.scrollLeft += x / 3;
      ui.area.scrollTop += y / 3;
      this.dragTo(drag.at);
    }
    requestAnimationFrame(() => this.drag === drag && this.scrollAlong());
  }

  private onUp({ pointerId }: PointerEvent, finished: boolean) {
    this.fingers.delete(pointerId);
    const { drag } = this;
    if (drag?.pointer !== pointerId) return;
    if (!finished) {
      this.stopDrag();
      return;
    }
    this.drag = null;
    this.view.showArea(null);
    ui.area.classList.remove('is-panning');
    this.dragged = drag.moved || drag.kind === 'line' || drag.kind === 'erase';
    if (drag.kind === 'line') this.addDrawing(drag.points);
    if (drag.kind === 'names' && drag.moved) this.putNames(this.view.placesOf(drag.names));
  }

  private stopDrag() {
    if (!this.drag) return;
    this.drag = null;
    this.view.showArea(null);
    ui.area.classList.remove('is-panning');
    this.showMarks();
  }

  /** One sweep over several drawings is one change. */
  private eraseAt(point: Point) {
    const hit = this.view.drawingAt(point, this.reach);
    if (!hit || !this.now) return;
    const sweep = `erase ${this.drag?.pointer} ${this.past.length}`;
    this.change({ drawings: this.now.drawings.filter((ink) => ink !== hit) }, this.typing.startsWith('erase') ? this.typing : sweep);
    this.showMarks();
    this.showTools();
  }

  private onClick(event: MouseEvent) {
    if (this.typing.startsWith('erase')) this.typing = '';
    if (this.dragged || !this.now || this.zoom.waiting || event.target === this.writing) return;
    const point = this.view.pointAt(event);
    if (this.tool === 'add') void this.placeAt(point);
    else if (this.tool === 'pen') {
      if (this.ink.kind === 'text') this.startWriting(point);
    } else void this.pickAt(point, event, this.pressed);
  }

  /** @param named the note whose name was clicked */
  private async pickAt(point: Point, { ctrlKey, metaKey, shiftKey }: MouseEvent, named: string | null) {
    await this.busy;
    if (!this.now) return;
    const { view } = this;
    const more = ctrlKey || metaKey || shiftKey || this.touchSelect === 'several';
    // A circle around a note is hit only beside the note.
    const exact = view.noteAt(point, 0) ?? named;
    const drawing = exact ? null : view.drawingAt(point, this.reach);
    const note = exact ?? (drawing ? null : view.noteAt(point, this.reach));
    if (!more) this.choose(note ? [note] : [], drawing ? [drawing] : []);
    else this.choose(note ? toggle(this.chosen, note) : this.chosen, drawing ? toggle(this.chosenInk, drawing) : this.chosenInk);
    if (note && this.chosen.has(note)) this.sound([note]);
  }

  private onKey(event: KeyboardEvent) {
    if (!this.now || document.querySelector('dialog[open]') || event.target === this.writing) return;
    const field = event.target instanceof HTMLInputElement;
    const key = event.key.toLowerCase();
    const act = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      if (key === 'z') act(() => (event.shiftKey ? this.redo() : this.undo()));
      else if (key === 'y') act(() => this.redo());
      else if (key === 's') act(() => this.dirty && void this.save());
      else if (key === 'a' && !field) act(() => this.selectAll());
      else if (this.chosen.size && !field && key === 'arrowup') act(() => this.shift(12));
      else if (this.chosen.size && !field && key === 'arrowdown') act(() => this.shift(-12));
      return;
    }
    if (field || this.tool !== 'pick') return;
    if (key === 'delete' || key === 'backspace') act(() => this.removeChosen());
    else if (key === 'escape') act(() => this.choose([]));
    else if (this.chosen.size && key === 'arrowup') act(() => this.shift(1));
    else if (this.chosen.size && key === 'arrowdown') act(() => this.shift(-1));
  }

  // Messages

  private say(text: string) {
    clearTimeout(this.messageTimer);
    ui.note.classList.remove('is-toast');
    ui.note.textContent = text;
    ui.note.hidden = !text;
  }

  /** A message over the sheet that goes away by itself. */
  private toast(text: string) {
    this.say(text);
    if (!text) return;
    ui.note.classList.add('is-toast');
    this.messageTimer = window.setTimeout(() => this.say(''), MESSAGE);
  }
}

const sameContent = (a: Version, b: Version) =>
  a.text === b.text && a.drawings === b.drawings && a.title === b.title && a.composer === b.composer;

const boxOf = (a: Point, b: Point): Box => ({
  left: Math.min(a.x, b.x),
  top: Math.min(a.y, b.y),
  right: Math.max(a.x, b.x),
  bottom: Math.max(a.y, b.y),
});

/** Every second number on the way from one to another. */
function range(from: number, to: number): number[] {
  const step = from < 0 ? -2 : 2;
  const all: number[] = [];
  for (let n = from; step < 0 ? n >= to : n <= to; n += step) all.push(n);
  return all;
}

function toggle<T>(all: ReadonlySet<T>, one: T): Set<T> {
  const changed = new Set(all);
  if (!changed.delete(one)) changed.add(one);
  return changed;
}

/** Of the buttons that carry some data, press the one with this value. */
function press(group: Element, name: string, value: string) {
  for (const button of group.querySelectorAll<HTMLButtonElement>(`button[data-${name}]`)) {
    button.ariaPressed = String(button.dataset[name] === value);
  }
}

function pressOne(group: Element, selector: string, on: boolean) {
  group.querySelector(selector)!.setAttribute('aria-pressed', String(on));
}
