import { LANGUAGE_NAMES, LANGUAGES, STRINGS, type Language } from './i18n';
import { FLAGS, ICONS } from './icons';
import { PALETTES, type Palette } from './palettes';
import { pictureOf } from './piano-pictures';
import { KINDS, type Kind, type Pianos, type SavedPiano } from './pianos';
import type { Settings } from './settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface Events {
  onLanguage(language: Language): void;
  onPalette(palette: Palette): void;
  /** Another piano was chosen, or the chosen one was removed. */
  onPiano(): void;
  onCalibrate(): void;
}

/** The window with the player's pianos, the language and the appearance. */
export class SettingsMenu {
  private readonly dialog = $<HTMLDialogElement>('settings');
  private readonly name = $<HTMLInputElement>('piano-name');
  private readonly removal = $<HTMLButtonElement>('remove-piano');
  /** The piano in the form: null for a new one, undefined while the form is closed. */
  private edited: SavedPiano | null | undefined;
  private kind: Kind = 'upright';

  constructor(
    private readonly settings: Settings,
    private readonly pianos: Pianos,
    events: Events,
  ) {
    const { dialog } = this;
    $('open-settings').addEventListener('click', () => {
      this.edit(undefined);
      dialog.showModal();
      this.fit();
    });
    for (const button of dialog.querySelectorAll('.close')) button.addEventListener('click', () => dialog.close());
    window.addEventListener('resize', () => this.fit());
    // The dialog's own box is covered by its content, so this is the space around it.
    dialog.addEventListener('pointerdown', ({ target }) => target === dialog && dialog.close());

    $('pianos').addEventListener('click', ({ target }) => {
      const button = (target as Element).closest('button');
      if (!button) return;
      if (button.id === 'add-piano') this.edit(null);
      else if (button.id === 'edit-piano') this.edit(pianos.chosen);
      else if (button.id === 'calibrate') {
        dialog.close();
        events.onCalibrate();
      } else if (button.dataset.id !== pianos.chosen.id) {
        pianos.choose(button.dataset.id!);
        events.onPiano();
        this.render();
        this.focusChosen();
      }
    });

    $('kinds').addEventListener('click', ({ target }) => {
      const kind = (target as Element).closest<HTMLElement>('[data-kind]')?.dataset.kind;
      if (!kind) return;
      this.kind = kind as Kind;
      this.showKind();
    });
    $('piano-form').addEventListener('submit', (event) => {
      event.preventDefault();
      if (this.edited) pianos.change(this.edited.id, this.name.value, this.kind);
      else {
        pianos.add(this.name.value, this.kind);
        events.onPiano();
      }
      this.edit(undefined);
      this.focusChosen();
    });
    $('cancel-piano').addEventListener('click', () => {
      this.edit(undefined);
      this.focusChosen();
    });
    this.removal.addEventListener('click', () => {
      // A calibration takes a while to make again, so ask once.
      if (!this.removal.classList.contains('is-sure')) {
        this.removal.classList.add('is-sure');
        this.removal.textContent = this.strings.reallyRemove;
        return;
      }
      pianos.remove(this.edited!.id);
      events.onPiano();
      this.edit(undefined);
      this.focusChosen();
    });

    $('languages').addEventListener('click', ({ target }) => {
      const id = (target as Element).closest('button')?.dataset.id;
      if (!id) return;
      events.onLanguage(id as Language);
      $('languages').querySelector<HTMLElement>(`[data-id=${id}]`)?.focus();
    });

    $('palettes').addEventListener('click', ({ target }) => {
      const id = (target as Element).closest('button')?.dataset.id;
      if (!id) return;
      events.onPalette(id as Palette);
      this.showPalette();
    });
  }

  private get strings() {
    return STRINGS[this.settings.language];
  }

  private nameOf({ name, kind }: SavedPiano) {
    return name || this.strings.kinds[kind];
  }

  render() {
    const { strings, pianos, settings } = this;
    const date = new Intl.DateTimeFormat(settings.language, { dateStyle: 'medium' });

    $('pianos').replaceChildren(
      ...pianos.list.map((piano) => {
        const chosen = piano === pianos.chosen;
        const state = !piano.calibration
          ? strings.notCalibrated
          : piano.calibrated
            ? strings.calibratedOn(date.format(new Date(piano.calibrated)))
            : strings.calibrated;
        const row = document.createElement(chosen ? 'div' : 'button');
        row.className = 'row';
        row.dataset.id = piano.id;
        row.innerHTML = `<span class="plate">${pictureOf(piano.kind)}</span><span class="who"><b></b><small></small></span>`;
        row.querySelector('b')!.textContent = this.nameOf(piano);
        row.querySelector('small')!.textContent = state;
        if (chosen) {
          row.append(
            button('calibrate', piano.calibration ? strings.calibrateAgain : strings.calibrate),
            button('edit-piano', strings.editPiano),
          );
        }
        const tag = document.createElement('span');
        tag.className = chosen ? 'tag is-on' : 'tag';
        tag.textContent = chosen ? strings.inUse : strings.choose;
        row.append(tag);
        return row;
      }),
      addRow(strings.addPiano),
    );

    $('languages').replaceChildren(
      ...LANGUAGES.map((id) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.id = id;
        button.setAttribute('aria-pressed', String(id === settings.language));
        button.innerHTML = `${FLAGS[id]}<span></span>`;
        button.querySelector('span')!.textContent = LANGUAGE_NAMES[id];
        return button;
      }),
    );

    $('palettes').replaceChildren(
      // Numbers would come before `original` in the object's own order.
      ...(['original', ...Object.keys(PALETTES).filter((id) => id !== 'original')] as Palette[]).map((id) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'palette';
        button.dataset.id = id;
        const swatches = PALETTES[id].map((colour) => `<i style="background:${colour}"></i>`).join('');
        button.innerHTML = `<span class="swatches">${swatches}</span><span class="palette-name">${strings.palettes[id]}</span>`;
        return button;
      }),
    );
    this.showPalette();
    this.fit();
  }

  /** Make the window's content small enough to show all of it, down to 70 %. */
  private fit() {
    if (!this.dialog.open) return;
    for (const body of this.dialog.querySelectorAll<HTMLElement>('.settings-body:not([hidden])')) {
      // Narrower text may need more lines or fewer, so try until it fits.
      for (let size = 1; size >= 0.7; size -= 0.04) {
        body.style.setProperty('--fit', size.toFixed(2));
        if (body.scrollHeight <= body.clientHeight + 1) break;
      }
    }
  }

  private showPalette() {
    for (const button of $('palettes').querySelectorAll<HTMLElement>('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.id === this.settings.palette));
    }
  }

  private edit(piano: SavedPiano | null | undefined) {
    this.edited = piano;
    $('settings-list').hidden = piano !== undefined;
    $('piano-form').hidden = piano === undefined;
    this.render();
    if (piano === undefined) return;
    $('form-title').textContent = piano ? this.strings.editPiano : this.strings.addPiano;
    this.name.value = piano?.name ?? '';
    this.kind = piano?.kind ?? 'upright';
    this.removal.hidden = !piano || this.pianos.list.length < 2;
    this.removal.classList.remove('is-sure');
    this.removal.textContent = this.strings.removePiano;
    $('kinds').replaceChildren(
      ...KINDS.map((kind) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'kind';
        button.dataset.kind = kind;
        button.innerHTML = `<span class="plate">${pictureOf(kind)}</span><span class="kind-name"></span>`;
        button.querySelector('.kind-name')!.textContent = this.strings.kinds[kind];
        return button;
      }),
    );
    this.showKind();
    this.fit();
    this.name.focus();
  }

  private showKind() {
    this.name.placeholder = this.strings.kinds[this.kind];
    for (const button of $('kinds').querySelectorAll<HTMLElement>('[data-kind]')) {
      button.setAttribute('aria-pressed', String(button.dataset.kind === this.kind));
    }
  }

  private focusChosen() {
    $('edit-piano').focus();
  }
}

function button(id: string, text: string) {
  const made = document.createElement('button');
  made.type = 'button';
  made.id = id;
  made.className = 'button';
  made.textContent = text;
  return made;
}

function addRow(text: string) {
  const row = document.createElement('button');
  row.id = 'add-piano';
  row.className = 'row';
  row.innerHTML = `${ICONS.add}<span class="who"><b></b></span>`;
  row.querySelector('b')!.textContent = text;
  return row;
}
