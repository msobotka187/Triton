/** Draws sheet music and works out its timing, in a thread of its own so the page stays responsive. See engrave.ts. */
import { enableLog, LOG_OFF, VerovioToolkit } from 'verovio/esm';
import createVerovioModule from 'verovio/wasm';
import { volumesOf } from './dynamics';
import type { Answer, Order } from './engrave';
import { ROOM } from './room';
import { metersOf, readScore, temposOf, type TimemapEntry } from './score';

const page = self as unknown as {
  onmessage: (event: MessageEvent<Order>) => void;
  postMessage: (answer: Answer) => void;
};

const ready = createVerovioModule().then((module) => {
  enableLog(LOG_OFF, module); // most files have details it skips, and it reports each
  return new VerovioToolkit(module);
});

/** Measures in the opening. The card shows as much of them as it has room for. */
const OPENING = '1-8';

const OPTIONS = {
  pageHeight: 60000,
  adjustPageHeight: true,
  header: 'none',
  footer: 'none',
  pageMarginTop: 40,
  pageMarginBottom: 40,
  svgViewBox: true,
} as const;

/** The sheet that is laid out now, to spare reading it again when only the width changes. */
let loaded = '';

function load(toolkit: VerovioToolkit, xml: string) {
  loaded = '';
  toolkit.select({});
  if (!toolkit.loadData(xml)) throw new Error('not readable');
}

function draw(toolkit: VerovioToolkit): string[] {
  const pages = Array.from({ length: toolkit.getPageCount() }, (_, i) => toolkit.renderToSVG(i + 1));
  if (!pages[0]?.includes('<svg')) throw new Error('nothing drawn');
  return pages;
}

function drawWhole(toolkit: VerovioToolkit, xml: string, width: number, scale: number, keepLines = false) {
  toolkit.setOptions({
    ...OPTIONS,
    xmlIdSeed: 1, // the same ids whenever the same sheet is read
    scale,
    pageWidth: Math.max(100, Math.floor((width * 100) / scale)),
    adjustPageWidth: false,
    breaks: keepLines ? 'encoded' : 'auto',
    spacingSystem: xml.includes(ROOM) ? 1 : 4, // the names bring room of their own
    minLastJustification: 0.35, // a short last line stays short
    pageMarginLeft: 70, // room for the brace and the bar numbers
    pageMarginRight: 10,
  });
  if (loaded === xml) toolkit.redoLayout();
  else {
    load(toolkit, xml);
    loaded = xml;
  }
  return draw(toolkit);
}

function drawOpening(toolkit: VerovioToolkit, xml: string, scale: number) {
  toolkit.setOptions({
    ...OPTIONS,
    scale,
    pageWidth: 60000,
    adjustPageWidth: true,
    breaks: 'none',
    pageMarginLeft: 40,
    pageMarginRight: 40,
  });
  load(toolkit, xml);
  toolkit.select({ measureRange: OPENING });
  toolkit.redoLayout();
  return draw(toolkit);
}

function time(toolkit: VerovioToolkit, xml: string) {
  const pages = loaded === xml ? draw(toolkit) : drawWhole(toolkit, xml, 1000, 40);
  const measures = pages.flatMap((svg) => [...svg.matchAll(/<g id="([^"]+)" class="measure"/g)].map(([, id]) => id));
  const mei = toolkit.getMEI();
  const ties = new Map(
    [...mei.matchAll(/<tie\b[^>]*>/g)].flatMap(([tie]) => {
      const from = /startid="#([^"]+)"/.exec(tie)?.[1];
      const to = /endid="#([^"]+)"/.exec(tie)?.[1];
      return from && to ? [[to, from]] : [];
    }),
  );
  const timemap = toolkit.renderToTimemap({ includeMeasures: true }) as TimemapEntry[];
  const meters = metersOf(xml);
  return readScore(timemap, measures, meters, temposOf(mei, meters), {
    drawn: (id) => toolkit.getNotatedIdForElement(id) || id,
    midi: (id) => toolkit.getMIDIValuesForElement(id).pitch,
    ties,
    volume: volumesOf(mei, meters),
  });
}

page.onmessage = async ({ data: { id, task, xml, width, scale, keepLines } }) => {
  const toolkit = await ready;
  try {
    const result =
      task === 'time'
        ? time(toolkit, xml)
        : task === 'opening'
          ? drawOpening(toolkit, xml, scale)
          : drawWhole(toolkit, xml, width, scale, keepLines);
    page.postMessage({ id, result });
  } catch {
    loaded = '';
    page.postMessage({ id, result: null });
  }
};
