import { describe, expect, it } from 'vitest';
import { readSheet } from '../src/sheet-file';

const bytesOf = (text: string) => new TextEncoder().encode(text);
const sheet = (head = '', body = '') =>
  `<?xml version="1.0"?><score-partwise version="4.0">${head}<part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${body}</part></score-partwise>\n`;
const read = (text: string, name = 'my-new_song.musicxml') => readSheet(bytesOf(text), name);
const reason = (bytes: Uint8Array<ArrayBuffer>, name = 'x') =>
  readSheet(bytes, name).then(
    () => 'read',
    (error) => error.reason,
  );

async function deflate(data: Uint8Array<ArrayBuffer>) {
  const packed = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(packed).arrayBuffer());
}

/** A zip like the ones MuseScore writes. Checksums are left out, as they are not read. */
async function zip(files: Record<string, string>, { method = 8, comment = '' } = {}) {
  const parts: Uint8Array[] = [];
  const list: Uint8Array[] = [];
  let at = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = bytesOf(path);
    const data = method ? await deflate(bytesOf(text)) : bytesOf(text);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(26, name.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(10, method, true);
    entry.setUint32(20, data.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, at, true);
    parts.push(new Uint8Array(local.buffer), name, data);
    list.push(new Uint8Array(entry.buffer), name);
    at += 30 + name.length + data.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(16, at, true);
  const all = [...parts, ...list, new Uint8Array(end.buffer), bytesOf(comment)];
  return new Uint8Array(all.flatMap((part) => [...part]));
}

const container = (path: string) => `<container><rootfiles><rootfile full-path="${path}"/></rootfiles></container>`;

describe('reading a sheet file', () => {
  it('takes title and composer from the file', async () => {
    const head = '<work><work-title>Für &amp; Elise &#9835;</work-title></work><identification><creator type="lyricist">X</creator><creator type="composer">L. v.\n Beethoven</creator></identification>';
    expect(await read(sheet(head))).toMatchObject({ title: 'Für & Elise ♫', composer: 'L. v. Beethoven' });
  });

  it('goes by the file name where MuseScore was left to its placeholders', async () => {
    for (const title of ['', 'Untitled score', 'Partitura senza titolo']) {
      const head = `<work><work-title>${title}</work-title></work><creator type="composer">Composer / arranger</creator>`;
      expect(await read(sheet(head))).toMatchObject({ title: 'My new song', composer: '' });
    }
  });

  it('opens zipped files, packed or not, by content and not by name', async () => {
    const files = { 'META-INF/container.xml': container('score.musicxml'), 'score.musicxml': sheet('<movement-title>Zipped</movement-title>') };
    for (const options of [{}, { method: 0 }, { comment: 'made by a test' }]) {
      expect((await readSheet(await zip(files, options), 'renamed.zip')).title).toBe('Zipped');
    }
  });

  it('reads UTF-16', async () => {
    const text = sheet('<movement-title>Říkadlo</movement-title>');
    const wide = new Uint8Array([0xff, 0xfe, ...[...text].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]);
    expect((await readSheet(wide, 'x')).title).toBe('Říkadlo');
  });

  it('refuses other formats', async () => {
    expect(await reason(bytesOf('%PDF-1.7'))).toBe('format');
    expect(await reason(bytesOf('MThd'), 'song.mxl')).toBe('format');
    expect(await reason(bytesOf(''))).toBe('format');
    expect(await reason(await zip({ 'score.mscx': '<museScore/>' }), 'song.mscz')).toBe('format');
  });

  it('tells a damaged file', async () => {
    const whole = await zip({ 'META-INF/container.xml': container('a.xml'), 'a.xml': sheet() });
    expect(await reason(whole.slice(0, whole.length / 2))).toBe('damaged');
    expect(await reason(bytesOf(sheet().slice(0, -40)))).toBe('damaged');
  });

  it('numbers verses that share a number, and leaves others alone', async () => {
    const note = (...verses: number[]) => `<note>${verses.map((n) => `<lyric default-x="1" number="${n}"/>`).join('')}</note>`;
    const { xml } = await read(sheet('', note(1, 1) + note(1, 2) + note(2)));
    expect([...xml.matchAll(/number="(\d)"/g)].map(([, n]) => n).join('')).toBe('12122');
  });

  it('drops the name of a single instrument only', async () => {
    expect((await read(sheet())).xml).toContain('<part-name></part-name>');
    const two = sheet().replace('</part-list>', '<score-part id="P2"><part-name>Voice</part-name></score-part></part-list>');
    expect((await read(two)).xml).toContain('<part-name>Piano</part-name>');
  });
});
