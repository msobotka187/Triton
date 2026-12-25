import type { ColourWheel } from './colour-wheel';
import { STRINGS, type Language } from './i18n';
import { EDITOR } from './i18n-editor';
import { ICONS } from './icons';
import { freeColour, isPale, isTaken, TAG_COLOURS, type Tag, type TagColour } from './tags';

interface Events {
  onSave(name: string, colour: string): void;
  /** Only for a tag there is already. */
  onRemove?(): void;
}

/** The window for a new tag, or to change one. */
export class TagWindow {
  private readonly title: HTMLElement;
  private readonly name: HTMLInputElement;
  private readonly problem: HTMLElement;
  private readonly colours: HTMLElement;
  private readonly remove: HTMLButtonElement;
  private language: Language = 'en';
  private tags: readonly Tag[] = [];
  private tag: Tag | undefined;
  private events: Events | null = null;
  private colour = '';
  /** One from the wheel, which stays to choose from. */
  private own = '';
  private sure = false;

  constructor(
    private readonly dialog: HTMLDialogElement,
    wheel: ColourWheel,
  ) {
    const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
    this.title = find('h2');
    this.name = find('input');
    this.problem = find('.problem');
    this.colours = find('.tag-colours');
    this.remove = find('.remove');
    this.colours.addEventListener('click', ({ target }) => {
      const button = (target as Element).closest('button');
      if (!button) return;
      if (button.dataset.colour) return this.choose(button.dataset.colour);
      wheel.open(button, dialog, (colour) => this.choose(colour), this.own || undefined);
    });
    this.name.addEventListener('input', () => (this.problem.hidden = true));
    this.remove.addEventListener('click', () => {
      if (!this.sure) {
        this.sure = true;
        this.remove.textContent = STRINGS[this.language].reallyRemoveTag;
        return;
      }
      dialog.close();
      this.events?.onRemove?.();
    });
    find('.cancel').addEventListener('click', () => dialog.close());
    find('form').addEventListener('submit', (event) => {
      event.preventDefault();
      this.save();
    });
  }

  open(language: Language, tags: readonly Tag[], tag: Tag | undefined, events: Events) {
    const strings = STRINGS[language];
    Object.assign(this, { language, tags, tag, events, own: '', sure: false });
    this.title.textContent = tag ? strings.editTag : strings.newTag;
    this.name.value = tag?.name ?? '';
    this.problem.hidden = true;
    this.remove.hidden = !tag;
    this.remove.textContent = EDITOR[language].remove;
    this.choose(tag?.colour ?? freeColour(tags));
    this.dialog.showModal();
    this.name.focus();
  }

  close() {
    this.dialog.close();
  }

  private save() {
    const name = this.name.value.trim().replace(/\s+/g, ' ');
    const taken = isTaken(this.tags, name, this.tag?.id);
    this.problem.hidden = !taken;
    this.problem.textContent = taken ? STRINGS[this.language].tagTaken : '';
    if (!name || taken) return this.name.focus();
    this.dialog.close();
    this.events!.onSave(name, this.colour);
  }

  private choose(colour: string) {
    this.colour = colour;
    const names = Object.entries(TAG_COLOURS) as [TagColour, string][];
    if (!names.some(([, one]) => one === colour)) this.own = colour;
    const strings = STRINGS[this.language];
    const { addColour } = EDITOR[this.language];
    const all = names.map(([name, one]) => [one, strings.colourNames[name]]);
    if (this.own) all.push([this.own, this.own.toUpperCase()]);
    const within = this.colours.contains(document.activeElement);
    this.colours.innerHTML =
      all
        .map(
          ([one, name]) =>
            `<button type="button" data-colour="${one}" style="--colour:${one}" class="${isPale(one) ? 'is-pale' : ''}" aria-pressed="${one === colour}" aria-label="${name}" title="${name}">${one === colour ? ICONS.check : ''}</button>`,
        )
        .join('') + `<button type="button" class="another" aria-label="${addColour}" title="${addColour}">${ICONS.add}</button>`;
    if (within) this.colours.querySelector<HTMLElement>('[aria-pressed=true]')!.focus();
    this.dialog.style.setProperty('--picked', colour);
  }
}
