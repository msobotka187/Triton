/** Reads sheet music files: MusicXML, plain or zipped (.mxl). What a file is shows in its content, not its name. */

export type Refusal = 'format' | 'damaged' | 'storage';

export class SheetError extends Error {
  constructor(readonly reason: Refusal) {
    super(`Sheet: ${reason}`);
  }
}

export interface SheetFile {
  title: string;
  /** Empty if the file names none. */
  composer: string;
  /** The music, ready to be drawn. */
  xml: string;
}

/** The longest sheets take a few MB. A small zip can hold far more, and would fill the memory. */
const MOST_BYTES = 60e6;

const startsWith = (bytes: Uint8Array, text: string) => [...text].every((c, i) => bytes[i] === c.charCodeAt(0));

export async function readSheet(bytes: Uint8Array<ArrayBuffer>, fileName: string): Promise<SheetFile> {
  if (bytes.length > MOST_BYTES) throw new SheetError('format');
  const xml = decode(startsWith(bytes, 'PK') ? await unzipMusic(bytes) : bytes);
  if (!/<score-partwise[\s>]/.test(xml)) throw new SheetError('format');
  // Cut off, as by a broken download.
  if (!/<\/score-partwise>\s*(?:<!--[^]*-->\s*)?$/.test(xml)) throw new SheetError('damaged');
  const title = textOf(xml, 'work-title') || textOf(xml, 'movement-title');
  const composer = textOf(xml, 'creator', 'type="composer"') || textOf(xml, 'creator', 'type="arranger"');
  return {
    title: NO_TITLE.test(title) ? titleFrom(fileName) : title,
    composer: NO_COMPOSER.test(composer) ? '' : composer,
    xml: tidy(xml),
  };
}

/** What MuseScore writes where the author filled in nothing, in several languages. */
const NO_TITLE =
  /^(|title|untitled( score)?|unbenannte partitur|bez názvu|partitura senza titolo|partitura sin título|partition sans titre)$/i;
const NO_COMPOSER = /^(composer|komponist|skladatel|compositore|compositor|compositeur)(\s*\/.*)?$/i;

/** "arcade-duncan-laurence.mxl" gives "Arcade duncan laurence". */
function titleFrom(fileName: string): string {
  const words = fileName.replace(/\.\w+$/, '').replace(/[-_\s]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The text of the first such element, on one line. */
function textOf(xml: string, tag: string, attribute = ''): string {
  const text = new RegExp(`<${tag}\\b[^>]*${attribute}[^>]*>([^<]*)</${tag}>`).exec(xml)?.[1] ?? '';
  return text
    .replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (whole, hex, decimal, name) => {
      if (name) return ENTITIES[name] ?? whole;
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function tidy(xml: string): string {
  // Next to a single piano, its name only takes room.
  const alone = xml.match(/<score-part\s/g)?.length === 1;
  const unnamed = alone
    ? xml.replace(/<(part-name|part-abbreviation)\b[^>]*>[^<]*<\/\1>/g, '<$1></$1>').replace(
        /<(part-name-display|part-abbreviation-display)\b[^>]*>[^]*?<\/\1>/g,
        '',
      )
    : xml;
  // Some files give two verses the same number, which draws them over each other.
  return unnamed.replace(/<note\b[^]*?<\/note>/g, (note) => {
    const numbers = [...note.matchAll(/<lyric\b[^>]*?number="(\w+)"/g)].map(([, number]) => number);
    if (new Set(numbers).size === numbers.length) return note;
    let verse = 0;
    return note.replace(/(<lyric\b[^>]*?number=")\w+"/g, (_, start) => `${start}${++verse}"`);
  });
}

function decode(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(encoding).decode(bytes);
}

/** The music inside an .mxl file, which is a zip with a note on which of its files that is. */
async function unzipMusic(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const files = listZip(bytes);
  const container = files.get('META-INF/container.xml');
  if (!container) throw new SheetError('format');
  const path = /<rootfile\b[^>]*full-path="([^"]+)"/.exec(decode(await container()))?.[1];
  const music = path && files.get(path);
  if (!music) throw new SheetError('format');
  return music();
}

const LOCAL = 0x04034b50;
const ENTRY = 0x02014b50;
const END = 0x06054b50;

/** The files in a zip by name, each unpacked when called for. */
function listZip(bytes: Uint8Array<ArrayBuffer>): Map<string, () => Promise<Uint8Array>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const files = new Map<string, () => Promise<Uint8Array>>();
  try {
    // The list is at the end, before a comment of any length.
    let end = bytes.length - 22;
    while (view.getUint32(end, true) !== END) end--;
    let at = view.getUint32(end + 16, true);
    for (let left = view.getUint16(end + 10, true); left > 0; left--) {
      if (view.getUint32(at, true) !== ENTRY) throw new SheetError('damaged');
      const method = view.getUint16(at + 10, true);
      const packed = view.getUint32(at + 20, true);
      const nameLength = view.getUint16(at + 28, true);
      const local = view.getUint32(at + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
      files.set(name, async () => {
        if (view.getUint32(local, true) !== LOCAL) throw new SheetError('damaged');
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const data = bytes.subarray(start, start + packed);
        if (method === 0) return data;
        if (method === 8) return inflate(data);
        throw new SheetError('format');
      });
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
  } catch {
    throw new SheetError('damaged'); // reading past the end, for one
  }
  return files;
}

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
      size += piece.value.length;
      if (size > MOST_BYTES) {
        void reader.cancel();
        throw new SheetError('format');
      }
      pieces.push(piece.value);
    }
  } catch (error) {
    throw error instanceof SheetError ? error : new SheetError('damaged');
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return whole;
}
