import type { ColourWheel } from './colour-wheel';
import { Dropdown, type Choice } from './dropdown';
import { fadeEdges } from './fade';
import { countSongs, STRINGS } from './i18n';
import { ICONS } from './icons';
import { makeKeyBar } from './key-bar';
import type { Settings } from './settings';
import { detailsOf, exerciseOf, FILTERS, keyOf, originOf, search, SONGS, songOf, songsIn, songsWith, titleOf, type Filter, type Song } from './songs';
import type { Report, Sheets } from './sheets';
import { drawOpening } from './staff';
import { TagList } from './tag-list';
import { TagWindow } from './tag-window';
import { makeTag, tagsOf, toggleTag, type Tag } from './tags';

interface Card {
  song: Song;
  element: HTMLElement;
  /** Key the opening is drawn in. */
  drawnIn?: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface Events {
  onStar(id: string): void;
  onTags(tags: Tag[]): void;
}

/** Stands among the categories. */
const NEW_TAG = 'new-tag';

/** The page with all songs. */
export class Menu {
  /** A category, or the id of a tag. */
  private filter: Filter | Tag['id'] = 'all';
  private readonly heading = $('heading');
  private readonly count = $('count');
  private readonly field = $<HTMLInputElement>('search');
  private readonly grid = $('grid');
  private readonly nothing = $('nothing');
  private readonly note = $('sheets-note');
  private readonly add = $<HTMLButtonElement>('add-sheets');
  private readonly cards: Card[];
  /** Cards of the player's own sheets, which come and go. */
  private sheetCards: Card[] = [];
  private readonly categories: Dropdown;
  private readonly tagList: TagList;
  private readonly tagWindow: TagWindow;
  /** Where the page was scrolled to when a song was opened. */
  private scrolled = 0;

  constructor(
    private readonly settings: Settings,
    private readonly sheets: Sheets,
    wheel: ColourWheel,
    private readonly events: Events,
  ) {
    this.cards = SONGS.map((song) => ({ song, element: this.makeCard(song) }));
    this.grid.append(...this.cards.map(({ element }) => element));
    const choose = (id: string) => {
      if (id === NEW_TAG) return this.addTag();
      this.filter = id;
      this.field.value = '';
      this.say('');
      this.render();
      scrollTo(0, 0);
    };
    this.categories = new Dropdown($('category'), choose, (id) => this.editTag(id));
    this.tagWindow = new TagWindow($<HTMLDialogElement>('tag-window'), wheel);
    this.tagList = new TagList($('tag-list'), {
      onToggle: (tag, song) => this.setTags(toggleTag(settings.tags, tag, song)),
      onNew: (song) => this.addTag(song),
      onClose: () => this.render(),
    });
    this.field.addEventListener('input', () => {
      this.render();
      scrollTo(0, 0);
    });

    const picker = $<HTMLInputElement>('sheet-files');
    this.add.addEventListener('click', () => picker.click());
    picker.addEventListener('change', () => {
      const files = [...picker.files!];
      picker.value = ''; // so that the same file can be chosen again
      void this.addSheets(files);
    });
    // Files can be dropped on the menu too. Anywhere else the browser would leave the page to open them.
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files');
    document.addEventListener('dragover', (event) => hasFiles(event) && event.preventDefault());
    document.addEventListener('drop', (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (document.body.dataset.page === 'menu') void this.addSheets([...event.dataTransfer!.files]);
    });

    // The browser would otherwise scroll by itself before the songs are back.
    history.scrollRestoration = 'manual';
    makeKeyBar($('key-bar'));
    fadeEdges(document.scrollingElement!, document.body, this.grid.closest<HTMLElement>('.menu')!);
    const up = $('to-top');
    addEventListener('scroll', () => (up.hidden = scrollY < innerHeight / 2), { passive: true });
    up.addEventListener('click', () => {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
      // The button is about to hide, so the keyboard goes on from the top.
      $('category').querySelector('button')!.focus({ preventScroll: true });
    });
  }

  private setTags(tags: Tag[]) {
    this.events.onTags(tags);
    this.render();
  }

  /** @param song gets the new tag */
  private addTag(song?: string) {
    const { settings, strings } = this;
    this.tagWindow.open(settings.language, settings.tags, undefined, {
      onSave: (name, colour) => {
        this.setTags([...settings.tags, makeTag(settings.tags, name, colour, song ? [song] : [])]);
        // Nothing else would show that it is there.
        if (!song) this.say(strings.tagAdded(name));
      },
    });
  }

  private editTag(id: string) {
    const { settings } = this;
    const tag = settings.tags.find((one) => one.id === id);
    this.tagWindow.open(settings.language, settings.tags, tag, {
      onSave: (name, colour) => this.setTags(settings.tags.map((one) => (one.id === id ? { ...one, name, colour } : one))),
      onRemove: () => {
        if (this.filter === id) this.filter = 'all';
        this.setTags(settings.tags.filter((one) => one.id !== id));
      },
    });
  }

  private async addSheets(files: File[]) {
    if (!files.length || this.add.disabled) return;
    this.add.disabled = true;
    try {
      const report = await this.sheets.add(files, (number) => this.say(this.strings.adding(number, files.length)));
      if (report.added || report.already) {
        this.filter = 'sheets';
        this.field.value = '';
      }
      this.render();
      this.say(this.describe(report));
      scrollTo(0, 0);
    } finally {
      this.add.disabled = false;
    }
  }

  private get strings() {
    return STRINGS[this.settings.language];
  }

  private describe({ added, already, refused }: Report): string {
    const { strings } = this;
    const files = refused.map(({ name, reason }) => `${name} (${strings.refusals[reason]})`).join(', ');
    return [added && strings.added(added), already && strings.already(already), files && strings.refused(files)]
      .filter(Boolean)
      .join(' ');
  }

  private say(text: string) {
    this.note.textContent = text;
    this.note.hidden = !text;
  }

  /** Bring the cards in line with the sheets there are, which come before the songs. */
  private updateSheetCards() {
    const old = new Map(this.sheetCards.map((card) => [card.song.sheet, card]));
    this.sheetCards = this.sheets.all.map((sheet) => {
      const known = old.get(sheet);
      const song = known?.song ?? songOf(sheet);
      const element = known?.element ?? this.makeCard(song);
      const src = `data:image/svg+xml,${encodeURIComponent(sheet.opening)}`;
      const opening = element.querySelector('.opening')!;
      // Editing a sheet changes it.
      if (opening.querySelector('img')?.src !== src) {
        const picture = new Image();
        picture.alt = '';
        picture.src = src;
        opening.replaceChildren(picture);
      }
      return known ?? { song, element };
    });
    for (const [sheet, card] of old) if (!this.sheets.all.includes(sheet!)) card.element.remove();
    this.grid.prepend(...this.sheetCards.map(({ element }) => element));
  }

  private makeCard({ id, category }: Song) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <div class="opening" aria-hidden="true"></div>
      <div class="caption">
        <div class="about">
          <h2><a href="#/${category === 'sheets' ? 'sheet' : 'song'}/${id}"></a></h2>
          <p><span class="dot ${category}"></span><span class="details"></span><span class="own-tags"></span></p>
        </div>
        <div class="marks">
          <button class="tag-button" type="button" aria-expanded="false">${ICONS.tag}</button>
          <button class="star" type="button">${ICONS.star}</button>
        </div>
      </div>`;
    card.querySelector('.star')!.addEventListener('click', () => this.events.onStar(id));
    const tags = card.querySelector<HTMLElement>('.tag-button')!;
    tags.addEventListener('click', () => this.tagList.toggle(tags, id, this.settings.tags, this.strings));
    return card;
  }

  /** Bring everything in line with the settings, the chosen category and the search. */
  render() {
    const { settings, filter } = this;
    const { language, favourites, scales, tags } = settings;
    const { strings } = this;
    const text = this.field.value.trim();
    this.updateSheetCards();
    const sheets = this.sheetCards.map(({ song }) => song);
    const cards = [...this.sheetCards, ...this.cards];

    const tag = tags.find(({ id }) => id === filter);
    const category = tag ? null : (filter as Filter);

    for (const card of cards) {
      const { song, element } = card;
      if (!song.sheet) {
        const key = keyOf(song, scales);
        if (card.drawnIn !== key.id) {
          drawOpening(element.querySelector('.opening')!, exerciseOf(song, key), key);
          card.drawnIn = key.id;
        }
      }
      element.querySelector('a')!.textContent = titleOf(song, language);
      const own = tagsOf(song.id, tags);
      // Tags need the room of the scale.
      element.querySelector('.details')!.textContent = own.length ? originOf(song, language) : detailsOf(song, scales, language);
      showStar(element.querySelector('.star')!, favourites.includes(song.id), strings);
      this.showTags(element, own);
    }

    // A search from "All songs" also finds the exercises.
    const everything = [...sheets, ...SONGS];
    const within = !category ? songsWith(tag!, sheets) : text && filter === 'all' ? everything : songsIn(category, favourites, sheets);
    const shown = new Set(search(within, text, scales, language, tags));
    // A song whose tags are being ticked stays until that is done.
    for (const { song, element } of cards) element.hidden = !shown.has(song) && song.id !== this.tagList.song;
    this.tagList.update(tags);

    this.heading.textContent = category ? strings[category] : tag!.name;
    this.count.textContent = countSongs(language, shown.size);
    this.nothing.hidden = shown.size > 0;
    this.nothing.textContent = text
      ? strings.noMatch(text)
      : tag
        ? strings.noTagged
        : filter === 'sheets'
          ? strings.noSheets
          : strings.noFavourites;
    const choices: Choice[] = FILTERS.map((id) => ({
      id,
      text: strings[id],
      count: songsIn(id, favourites, sheets).length,
      mark: id === 'all' ? '' : id === 'favourites' ? ICONS.star : `<span class="dot ${id}"></span>`,
      apart: id === 'classical' || id === 'exercises',
    }));
    const ownChoices: Choice[] = tags.map((one, i) => ({
      id: one.id,
      text: one.name,
      count: songsWith(one, sheets).length,
      mark: `<span class="dot" style="background:${one.colour}"></span>`,
      apart: !i,
      edit: strings.editTag,
    }));
    choices.splice(FILTERS.indexOf('classical'), 0, ...ownChoices, { id: NEW_TAG, text: strings.newTag, mark: ICONS.add, apart: !tags.length });
    this.categories.show(choices, filter);
  }

  private showTags(card: HTMLElement, tags: Tag[]) {
    const button = card.querySelector<HTMLElement>('.tag-button')!;
    button.classList.toggle('has-tags', tags.length > 0);
    button.ariaLabel = button.title = this.strings.tags;
    card.querySelector('.own-tags')!.replaceChildren(
      ...tags.map(({ name, colour }) => {
        const tag = document.createElement('span');
        tag.className = 'own-tag';
        tag.title = name;
        tag.innerHTML = '<span class="dot"></span><span></span>';
        (tag.firstChild as HTMLElement).style.background = colour;
        tag.lastChild!.textContent = name;
        return tag;
      }),
    );
  }

  /** A song starts at its top; the menu comes back where it was. */
  leave() {
    this.scrolled = scrollY;
    this.tagList.close();
    this.tagWindow.close();
    this.say('');
    scrollTo(0, 0);
  }

  enter() {
    this.render();
    scrollTo(0, this.scrolled);
  }
}

export function showStar(
  star: HTMLElement,
  on: boolean,
  { addFavourite, removeFavourite }: { addFavourite: string; removeFavourite: string },
) {
  star.setAttribute('aria-pressed', String(on));
  star.ariaLabel = star.title = on ? removeFavourite : addFavourite;
}
