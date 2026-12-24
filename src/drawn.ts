/** Where everything is on a drawn sheet, in px from the corner of what holds it. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface DrawnStaff {
  top: number;
  bottom: number;
}

export interface DrawnBar {
  element: Element;
  /** Which line of the sheet it is on. */
  line: number;
  left: number;
  right: number;
  /** Where its notes can begin, after a clef and signs. */
  inside: number;
  staves: DrawnStaff[];
}

export interface DrawnNote {
  id: string;
  element: Element;
  rest: boolean;
  bar: number;
  /** Counted from 0 at the top. */
  staff: number;
  /** The notehead, or the rest. */
  box: Box;
}

export interface Drawn {
  /** The space between two lines of a staff. */
  gap: number;
  bars: DrawnBar[];
  notes: Map<string, DrawnNote>;
}

export function measure(host: HTMLElement): Drawn {
  const from = host.getBoundingClientRect();
  const boxOf = (element: Element): Box => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return { left: left - from.left, top: top - from.top, right: right - from.left, bottom: bottom - from.top };
  };
  const systems = new Map<Element | null, number>();
  const notes = new Map<string, DrawnNote>();
  const bars = [...host.querySelectorAll('g.measure')].map((element, bar): DrawnBar => {
    const system = element.closest('g.system');
    if (!systems.has(system)) systems.set(system, systems.size);
    let [left, right] = [Infinity, -Infinity];
    const staves = [...element.querySelectorAll('g.staff')].map((staff, i) => {
      const lines = [...staff.querySelectorAll(':scope > path')].map(boxOf);
      for (const note of staff.querySelectorAll('g.note, g.rest, g.mRest')) {
        if (!note.id) continue;
        const rest = !note.matches('g.note');
        const head = rest ? note : (note.querySelector('g.notehead') ?? note);
        notes.set(note.id, { id: note.id, element: note, rest, bar, staff: i, box: boxOf(head) });
      }
      left = Math.min(left, ...lines.map((line) => line.left));
      right = Math.max(right, ...lines.map((line) => line.right));
      return { top: Math.min(...lines.map((line) => line.top)), bottom: Math.max(...lines.map((line) => line.bottom)) };
    });
    const middle = (left + right) / 2;
    const before = [...element.querySelectorAll('g.clef, g.keySig, g.meterSig')].map(boxOf).filter((box) => box.right > box.left && box.right < middle);
    return { element, line: systems.get(system)!, left, right, inside: Math.max(left, ...before.map((box) => box.right)), staves };
  });
  const [first] = bars[0]?.staves ?? [];
  return { gap: first ? (first.bottom - first.top) / 4 : 8, bars, notes };
}

/** The bars on the same line. */
export const lineOf = ({ bars }: Drawn, line: number) => bars.filter((bar) => bar.line === line);

/** The bar whose line of the sheet is nearest, and which is nearest on it. */
export function barAt({ bars }: Drawn, x: number, y: number): number {
  let best = -1;
  let least = Infinity;
  const outside = (value: number, from: number, to: number) => Math.max(from - value, value - to, 0);
  bars.forEach(({ left, right, staves }, i) => {
    const far = outside(y, staves[0].top, staves[staves.length - 1].bottom) * 1000 + outside(x, left, right);
    if (far < least) [best, least] = [i, far];
  });
  return best;
}
