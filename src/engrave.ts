import type { Score } from './score';
import { SheetError } from './sheet-file';

export interface Order {
  id: number;
  task: 'draw' | 'opening' | 'time';
  xml: string;
  /** In pixels. */
  width: number;
  /** Percent of the usual size. */
  scale: number;
  /** Start new lines where the sheet says, instead of where they are full. */
  keepLines: boolean;
}

export interface Answer {
  id: number;
  /** What was asked for, or null if the sheet cannot be read. */
  result: string[] | Score | null;
}

/** The longest sheets take about a second; no answer by now means there will be none. */
const PATIENCE = 40_000;

let engraver: Worker | null = null;
let orders = 0;
/** Told null when the engraver is given up. */
const waiting = new Map<number, (result: Answer['result']) => void>();

function giveUp() {
  engraver?.terminate();
  engraver = null;
  for (const answer of [...waiting.values()]) answer(null);
}

/** Started when first needed, as it takes several MB. */
function start(): Worker {
  const worker = new Worker(new URL('./engraver.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, result } }: MessageEvent<Answer>) => waiting.get(id)?.(result);
  worker.onerror = giveUp;
  return worker;
}

async function order<T extends string[] | Score>(task: Order['task'], xml: string, width = 0, scale = 0, keepLines = false): Promise<T> {
  const id = ++orders;
  engraver ??= start();
  const result = await new Promise<Answer['result']>((resolve) => {
    const timer = setTimeout(giveUp, PATIENCE);
    waiting.set(id, (answer) => {
      clearTimeout(timer);
      waiting.delete(id);
      resolve(answer);
    });
    engraver!.postMessage({ id, task, xml, width, scale, keepLines } satisfies Order);
  });
  if (result) return result as T;
  // What went wrong inside may have left it unusable.
  if (!waiting.size) giveUp();
  throw new SheetError('damaged');
}

/** The whole sheet, as wide as asked. Very long ones come in several drawings. */
export const drawSheet = (xml: string, width: number, scale: number, keepLines = false) =>
  order<string[]>('draw', xml, width, scale, keepLines);

/** What to play, with the ids of the notes in the drawing. */
export const timeSheet = (xml: string) => order<Score>('time', xml);

/** The first measures on one line, for a card in the menu. */
export async function drawFirstBars(xml: string): Promise<string> {
  const [svg] = await order<string[]>('opening', xml, 0, 40);
  // As an image it does not take the colour from the page.
  return svg.replace('<svg ', '<svg color="#1a1a1a" ');
}
