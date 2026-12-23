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
    });
    $('close-settings').addEventListener('click', () => dialog.close());
    // The dialog's own box is covered by its content, so this is the space around it.
    dialog.addEventListener('pointerdown', ({ target }) => target === dialog && dialog.close());

    $('pianos').addEventListener('click', ({ target }) => {
      const button = (target as Element).closest('button');
      if (!button) return;
      if (button.id === 'add-piano') this.edit(null);
      else if (button.dataset.id !== pianos.chosen.id) {
        pianos.choose(button.dataset.id!);
        events.onPiano();
        this.render();
        this.focusChosen();
      }
    });
    $('edit-piano').addEventListener('click', () => this.edit(pianos.chosen));
    $('calibrate').addEventListener('click', () => {
      dialog.close();
      events.onCalibrate();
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
        const button = tile(pictureOf(piano.kind), this.nameOf(piano), piano === pianos.chosen);
        button.dataset.id = piano.id;
        const state = document.createElement('small');
        state.textContent = !piano.calibration
          ? strings.notCalibrated
          : piano.calibrated
            ? strings.calibratedOn(date.format(new Date(piano.calibrated)))
            : strings.calibrated;
        button.append(state);
        return button;
      }),
      Object.assign(tile(ICONS.add, strings.addPiano), { id: 'add-piano' }),
    );
    $('calibrate').textContent = pianos.chosen.calibration ? strings.calibrateAgain : strings.calibrate;

    $('languages').replaceChildren(
      ...LANGUAGES.map((id) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'key-button';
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
        const swatches = PALETTES[id].colours.map((colour) => `<i style="background:${colour}"></i>`).join('');
        button.innerHTML = `<span class="swatches">${swatches}</span><span class="palette-name">${PALETTES[id].name}</span>`;
        return button;
      }),
    );
    this.showPalette();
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
        const button = tile(pictureOf(kind), this.strings.kinds[kind]);
        button.dataset.kind = kind;
        return button;
      }),
    );
    this.showKind();
    this.name.focus();
  }

  private showKind() {
    this.name.placeholder = this.strings.kinds[this.kind];
    for (const button of $('kinds').querySelectorAll<HTMLElement>('[data-kind]')) {
      button.setAttribute('aria-pressed', String(button.dataset.kind === this.kind));
    }
  }

  private focusChosen() {
    $('pianos').querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
  }
}

function tile(picture: string, text: string, pressed?: boolean) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tile';
  if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
  button.innerHTML = `<span class="plate">${picture}</span><span class="tile-name"></span>`;
  button.querySelector('.tile-name')!.textContent = text;
  return button;
}
