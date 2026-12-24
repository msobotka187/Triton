import { STRINGS } from './i18n';
import type { Settings } from './settings';
import type { Sheet, Sheets } from './sheets';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The window to rename or delete one of the player's own sheets. */
export class SheetEditor {
  private sheet: Sheet | null = null;
  private readonly dialog = $<HTMLDialogElement>('sheet-dialog');
  private readonly name = $<HTMLInputElement>('sheet-title');
  private readonly composer = $<HTMLInputElement>('sheet-composer');
  private readonly removal = $<HTMLButtonElement>('remove-sheet');

  constructor(
    private readonly settings: Settings,
    sheets: Sheets,
    onChanged: () => void,
    onRemoved: (id: string) => void,
  ) {
    const { dialog } = this;
    for (const button of [dialog.querySelector('.close')!, $('cancel-sheet')]) {
      button.addEventListener('click', () => dialog.close());
    }
    dialog.addEventListener('pointerdown', ({ target }) => target === dialog && dialog.close());
    dialog.querySelector('form')!.addEventListener('submit', async (event) => {
      event.preventDefault();
      await sheets.change(this.sheet!.id, this.name.value, this.composer.value);
      dialog.close();
      onChanged();
    });
    this.removal.addEventListener('click', async () => {
      if (!this.removal.classList.contains('is-sure')) {
        this.removal.classList.add('is-sure');
        this.removal.textContent = this.strings.reallyRemoveSheet;
        return;
      }
      const { id } = this.sheet!;
      await sheets.remove(id);
      dialog.close();
      onRemoved(id);
    });
  }

  private get strings() {
    return STRINGS[this.settings.language];
  }

  open(sheet: Sheet) {
    this.sheet = sheet;
    this.name.value = sheet.title;
    this.composer.value = sheet.composer;
    this.removal.classList.remove('is-sure');
    this.removal.textContent = this.strings.removeSheet;
    this.dialog.showModal();
  }

  close() {
    this.dialog.close();
  }
}
