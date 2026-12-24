import { barAt, lineOf, type Drawn } from './drawn';

/**
 * Something drawn or written on a sheet. Its points belong to the bars they are
 * in, so it stays at its notes when the sheet is drawn in another size.
 */
export interface Drawing {
  kind: 'pen' | 'highlighter' | 'text';
  colour: string;
  /** One of WIDTHS. */
  width: number;
  /**
   * Three numbers for each point: the bar, how far along it from 0 to 1, and how far below
   * the top of its line of the sheet, in spaces between two lines of a staff.
   */
  points: number[];
  text?: string;
}

export const COLOURS = ['#10202b', '#d3302a', '#1747e0', '#1d9a4e'];
export const WIDTHS = [3, 7, 13];

/** A width of 1, in spaces between two lines of a staff. */
const UNIT = 0.12;
/** A highlighter is this much wider than a pen. */
const BROAD = 3;
const TEXT_SIZES: Record<number, number> = { 3: 2.2, 7: 3, 13: 4.2 };

export interface Point {
  x: number;
  y: number;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** All points of a drawing hang on the line of the sheet where it began. */
export function anchor(points: readonly Point[], drawn: Drawn): number[] {
  const line = drawn.bars[barAt(drawn, points[0].x, points[0].y)].line;
  const bars = lineOf(drawn, line);
  const { top } = bars[0].staves[0];
  return points.flatMap(({ x, y }) => {
    const bar = bars.find(({ right }) => x < right) ?? bars[bars.length - 1];
    return [drawn.bars.indexOf(bar), round((x - bar.left) / (bar.right - bar.left)), round((y - top) / drawn.gap)];
  });
}

/** The drawing in px. Where the sheet now goes on in another line, so does it. */
function placed({ points }: Drawing, { bars, gap }: Drawn): Point[][] {
  const parts: Point[][] = [];
  let line = -1;
  for (let i = 0; i < points.length; i += 3) {
    const bar = bars[points[i]];
    if (!bar) continue;
    if (bar.line !== line) parts.push([]);
    line = bar.line;
    const top = bars.find((one) => one.line === line)!.staves[0].top;
    parts[parts.length - 1].push({ x: bar.left + points[i + 1] * (bar.right - bar.left), y: top + points[i + 2] * gap });
  }
  return parts;
}

const thickness = ({ kind, width }: Drawing, gap: number) => width * UNIT * gap * (kind === 'highlighter' ? BROAD : 1);
export const textSize = (width: number, gap: number) => (TEXT_SIZES[width] ?? 3) * gap;

/** A smooth line through the points. */
function path([first, ...others]: Point[]): string {
  const at = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  // A dot still needs a length to show.
  if (!others.length) return `M${at(first)}h.01`;
  const curves = others.slice(0, -1).map((point, i) => {
    const next = others[i + 1];
    return `Q${at(point)} ${at({ x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 })}`;
  });
  return `M${at(first)}${curves.join('')}L${at(others[others.length - 1])}`;
}

const SVG = 'http://www.w3.org/2000/svg';

export function makeLayer(name: string): SVGSVGElement {
  const layer = document.createElementNS(SVG, 'svg');
  layer.setAttribute('class', `ink ${name}`);
  return layer;
}

/** The drawings on a sheet: highlighters behind the notes, everything else over them. */
export class Ink {
  readonly behind = makeLayer('is-behind');
  readonly above = makeLayer('is-above');
  private shown: { drawing: Drawing; parts: Point[][]; element: SVGElement }[] = [];
  private gap = 8;

  show(drawings: readonly Drawing[], drawn: Drawn) {
    this.gap = drawn.gap;
    this.behind.replaceChildren();
    this.above.replaceChildren();
    this.shown = drawings.flatMap((drawing) => {
      const parts = placed(drawing, drawn);
      if (!parts.length) return [];
      const element = this.draw(drawing, parts);
      (drawing.kind === 'highlighter' ? this.behind : this.above).append(element);
      return [{ drawing, parts, element }];
    });
  }

  private draw(drawing: Drawing, parts: Point[][]): SVGElement {
    if (drawing.kind === 'text') {
      const text = document.createElementNS(SVG, 'text');
      const size = textSize(drawing.width, this.gap);
      text.setAttribute('x', String(parts[0][0].x));
      text.setAttribute('y', String(parts[0][0].y + size * 0.35));
      text.setAttribute('font-size', String(size));
      text.setAttribute('fill', drawing.colour);
      text.textContent = drawing.text ?? '';
      return text;
    }
    const line = document.createElementNS(SVG, 'path');
    line.setAttribute('d', parts.map(path).join(''));
    line.setAttribute('stroke', drawing.colour);
    line.setAttribute('stroke-width', String(thickness(drawing, this.gap)));
    if (drawing.kind === 'highlighter') line.setAttribute('opacity', '0.25');
    return line;
  }

  /** A line that is still being drawn. Returns the call that shows how far it is. */
  begin(drawing: Drawing): (points: Point[]) => void {
    const element = this.draw(drawing, [[{ x: 0, y: 0 }]]);
    (drawing.kind === 'highlighter' ? this.behind : this.above).append(element);
    return (points) => element.setAttribute('d', path(points));
  }

  /** Hides a text while it is written anew. */
  hide(drawing: Drawing) {
    this.shown.find((one) => one.drawing === drawing)?.element.remove();
  }

  /** The topmost drawing within `reach` px of a point. */
  at({ x, y }: Point, reach: number): Drawing | null {
    return this.shown.findLast((one) => {
      const near = reach + (one.drawing.kind === 'text' ? 0 : thickness(one.drawing, this.gap) / 2);
      if (one.drawing.kind === 'text') {
        const box = this.boxOf(one.drawing)!;
        return x > box.left - near && x < box.right + near && y > box.top - near && y < box.bottom + near;
      }
      return one.parts.some((points) => points.some((point, i) => distance({ x, y }, points[i - 1] ?? point, point) <= near));
    })?.drawing ?? null;
  }

  boxOf(drawing: Drawing) {
    const one = this.shown.find((shown) => shown.drawing === drawing);
    if (!one) return null;
    if (drawing.kind === 'text') {
      const { x, y, width, height } = (one.element as SVGTextElement).getBBox();
      return { left: x, top: y, right: x + width, bottom: y + height };
    }
    const points = one.parts.flat();
    const half = thickness(drawing, this.gap) / 2;
    const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
    return { left: Math.min(...xs) - half, top: Math.min(...ys) - half, right: Math.max(...xs) + half, bottom: Math.max(...ys) + half };
  }
}

function distance(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = dx * dx + dy * dy;
  const along = length ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - a.x - along * dx, p.y - a.y - along * dy);
}
