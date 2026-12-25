import { Dropdown } from './dropdown';
import { keyLabel, STRINGS, type Language } from './i18n';
import type { Key } from './theory';

/** The button with the scale of a song. Basic and Pro share it. */
export class ScaleMenu {
  private readonly dropdown: Dropdown;
  private readonly name: HTMLElement;
  private onChoose: (id: string) => void = () => {};

  constructor(private readonly host: HTMLElement) {
    this.name = host.querySelector('#scale-name')!;
    this.dropdown = new Dropdown(host, (id) => this.onChoose(id));
  }

  /** @param written the scale that a sheet of the player's own came in, to find the way back */
  show(keys: readonly Key[], chosen: Key, language: Language, onChoose: (id: string) => void, written?: Key) {
    this.host.hidden = false;
    this.onChoose = onChoose;
    this.name.textContent = keyLabel(chosen, language);
    this.dropdown.show(
      keys.map((key, i) => ({
        id: key.id,
        text: keyLabel(key, language),
        note: key === written ? STRINGS[language].original : undefined,
        apart: i > 0 && key.mode !== keys[i - 1].mode,
      })),
      chosen.id,
    );
  }

  /** Until the scale of a sheet is known. */
  hide() {
    this.host.hidden = true;
  }
}
