import type { Drawing } from './drawings';
import { drawFirstBars } from './engrave';
import { readSheet, SheetError, type Refusal } from './sheet-file';
import { inScale } from './transpose';

/** A sheet the player added. */
export interface Sheet {
  id: string;
  title: string;
  composer: string;
  /** The first measures, as SVG markup. */
  opening: string;
  /** When it was added, in ms. */
  added: number;
}

export interface Report {
  added: number;
  already: number;
  refused: { name: string; reason: Refusal }[];
}

const NAME = 'triton';
const SHEETS = 'sheets';
/** The files as they came, apart from the list so that opening the menu does not read them all. */
const FILES = 'files';

interface StoredFile {
  name: string;
  /** As it came, which editing never changes. */
  bytes: ArrayBuffer;
  /** The music as the player edited it. */
  edited?: string;
  drawings?: readonly Drawing[];
}

/** What is on a sheet. */
export interface Music {
  xml: string;
  drawings: readonly Drawing[];
}

/** A better name for a sheet whose file gives this title and composer. */
export interface Rename {
  /** Only this sheet, where files of different music give the same names. */
  id?: string;
  from: [title: string, composer: string];
  title: string;
  composer: string;
}

/**
 * Many files are named badly. On the development server, `notes/names.json` can name them better.
 * It stays out of git, like the sheets.
 */
async function loadRenames(): Promise<Rename[]> {
  if (!import.meta.env.DEV) return [];
  try {
    return (await (await fetch('/notes/names.json')).json()) as Rename[];
  } catch {
    return []; // there is no such file
  }
}

/** The names to use instead of these. Names that the player chose are not in the list, so they stay. */
export function betterNames<T extends { id: string; title: string; composer: string }>(sheet: T, renames: readonly Rename[]): T {
  const better = renames.find(
    ({ id, from }) => from[0] === sheet.title && from[1] === sheet.composer && (!id || id === sheet.id),
  );
  return better ? { ...sheet, title: better.title, composer: better.composer } : sheet;
}

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function openStore(): Promise<IDBDatabase> {
  const request = indexedDB.open(NAME, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(SHEETS, { keyPath: 'id' });
    request.result.createObjectStore(FILES);
  };
  return done(request);
}

/** Tells the same music again, whatever its file is called. Not meant to be secure. */
function fingerprint(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b].map((part) => (part >>> 0).toString(36)).join('');
}

/** The player's own sheets, kept in this browser only. */
export class Sheets {
  private store: IDBDatabase | null = null;
  private sheets: Sheet[] = [];
  private renames: Rename[] = [];

  /** @param scaleOf the scale that the player chose for a sheet, if they did */
  constructor(private readonly scaleOf: (id: string) => string | undefined) {}

  /** Latest first. */
  get all(): readonly Sheet[] {
    return this.sheets;
  }

  byId(id: string): Sheet | undefined {
    return this.sheets.find((sheet) => sheet.id === id);
  }

  async load() {
    this.renames = await loadRenames();
    try {
      this.store = await openStore();
      this.sheets = await done(this.store.transaction(SHEETS).objectStore(SHEETS).getAll());
      this.sort();
      await this.rename();
    } catch {
      // Some private windows have no storage; adding a sheet then says so.
    }
  }

  private async rename() {
    const renamed = this.sheets.map((sheet) => betterNames(sheet, this.renames));
    const changed = renamed.filter((sheet, i) => sheet !== this.sheets[i]);
    if (!changed.length) return;
    await this.write((sheets) => changed.forEach((sheet) => sheets.put(sheet)));
    this.sheets = renamed;
  }

  /** `onProgress` is told which file comes next, counted from 1. */
  async add(files: readonly File[], onProgress: (number: number) => void): Promise<Report> {
    const report: Report = { added: 0, already: 0, refused: [] };
    for (const [i, file] of files.entries()) {
      onProgress(i + 1);
      try {
        if (await this.addOne(file)) report.added++;
        else report.already++;
      } catch (error) {
        const reason = error instanceof SheetError ? error.reason : 'damaged';
        report.refused.push({ name: file.name, reason });
      }
    }
    this.sort();
    // Otherwise the browser may clear them when the disk is full.
    if (report.added) void navigator.storage?.persist?.().catch(() => {});
    return report;
  }

  /** False if it is there already. */
  private async addOne(file: File): Promise<boolean> {
    const bytes = await file.arrayBuffer();
    const { xml, ...names } = await readSheet(new Uint8Array(bytes), file.name);
    const id = `sheet-${fingerprint(xml)}`;
    if (this.byId(id)) return false;
    const { title, composer } = betterNames({ id, ...names }, this.renames);
    const sheet: Sheet = { id, title, composer, opening: await drawFirstBars(xml), added: Date.now() };
    await this.write((sheets, stored) => {
      sheets.put(sheet);
      stored.put({ name: file.name, bytes } satisfies StoredFile, id);
    });
    this.sheets.push(sheet);
    return true;
  }

  /** Keep what the player changed. Without a new title, the old one stays. */
  async save(id: string, title: string, composer: string, { xml, drawings }: Music) {
    const sheet = this.byId(id);
    if (!sheet) return;
    const file = await this.fileOf(id);
    const opening = await drawFirstBars(inScale(xml, this.scaleOf(id)).xml);
    const changed = { ...sheet, title: title.trim() || sheet.title, composer: composer.trim(), opening };
    await this.write((sheets, files) => {
      sheets.put(changed);
      files.put({ ...file, edited: xml, drawings } satisfies StoredFile, id);
    });
    Object.assign(sheet, changed);
  }

  /** The scale is another one, which shows on the card too. */
  async redraw(id: string) {
    const { xml } = await this.musicOf(id);
    const opening = await drawFirstBars(inScale(xml, this.scaleOf(id)).xml);
    const sheet = this.byId(id);
    if (!sheet) return;
    await this.write((sheets) => sheets.put({ ...sheet, opening }));
    sheet.opening = opening;
  }

  async remove(id: string) {
    await this.write((sheets, files) => {
      sheets.delete(id);
      files.delete(id);
    });
    this.sheets = this.sheets.filter((sheet) => sheet.id !== id);
  }

  /** The music of a sheet, with everything the player changed, in the scale it was written in. */
  async musicOf(id: string): Promise<Music> {
    const { bytes, name, edited, drawings = [] } = await this.fileOf(id);
    return { xml: edited ?? (await readSheet(new Uint8Array(bytes), name)).xml, drawings };
  }

  private async fileOf(id: string): Promise<StoredFile> {
    if (!this.store) throw new SheetError('storage');
    const file: StoredFile | undefined = await done(this.store.transaction(FILES).objectStore(FILES).get(id));
    if (!file) throw new SheetError('storage');
    return file;
  }

  private async write(change: (sheets: IDBObjectStore, files: IDBObjectStore) => void) {
    const { store } = this;
    if (!store) throw new SheetError('storage');
    await new Promise<void>((resolve, reject) => {
      const refuse = () => reject(new SheetError('storage'));
      const transaction = store.transaction([SHEETS, FILES], 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = refuse;
      change(transaction.objectStore(SHEETS), transaction.objectStore(FILES));
    });
  }

  private sort() {
    this.sheets.sort((a, b) => b.added - a.added);
  }
}
