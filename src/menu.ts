import { Dropdown } from './dropdown';
import { fadeEdges } from './fade';
import { countSongs, STRINGS } from './i18n';
import { ICONS } from './icons';
import { makeKeyBar } from './key-bar';
import type { Settings } from './settings';
import { detailsOf, exerciseOf, FILTERS, keyOf, search, SONGS, songsIn, titleOf, type Filter, type Song } from './songs';
import { drawOpening } from './staff';

interface Card {
  song: Song;
  element: HTMLElement;
  /** Key the opening is drawn in. */
  drawnIn?: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** The page with all songs. */
export class Menu {
  private filter: Filter = 'all';
  private readonly heading = $('heading');
  private readonly count = $('count');
  private readonly field = $<HTMLInputElement>('search');
  private readonly grid = $('grid');
  private readonly nothing = $('nothing');
  private readonly cards: Card[];
  private readonly categories: Dropdown;
  /** Where the page was scrolled to when a song was opened. */
  private scrolled = 0;

  constructor(
    private readonly settings: Settings,
    private readonly onStar: (id: string) => void,
  ) {
    this.cards = SONGS.map((song) => ({ song, element: this.makeCard(song) }));
    this.grid.append(...this.cards.map(({ element }) => element));
    this.categories = new Dropdown($('category'), (id) => {
      this.filter = id as Filter;
      this.field.value = '';
      this.render();
      scrollTo(0, 0);
    });
    this.field.addEventListener('input', () => {
      this.render();
      scrollTo(0, 0);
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

  private makeCard({ id, category }: Song) {
    const card = document.createElement('article');
    card.className = 'card';
    card.innerHTML = `
      <div class="opening" aria-hidden="true"></div>
      <div class="caption">
        <div class="about">
          <h2><a href="#/song/${id}"></a></h2>
          <p><span class="dot ${category}"></span><span class="details"></span></p>
        </div>
        <button class="star" type="button">${ICONS.star}</button>
      </div>`;
    card.querySelector('.star')!.addEventListener('click', () => this.onStar(id));
    return card;
  }

  /** Bring everything in line with the settings, the chosen category and the search. */
  render() {
    const { settings, filter } = this;
    const { language, favourites, scales } = settings;
    const strings = STRINGS[language];
    const text = this.field.value.trim();

    for (const card of this.cards) {
      const { song, element } = card;
      const key = keyOf(song, scales);
      if (card.drawnIn !== key.id) {
        drawOpening(element.querySelector('.opening')!, exerciseOf(song, key), key);
        card.drawnIn = key.id;
      }
      element.querySelector('a')!.textContent = titleOf(song, language);
      element.querySelector('.details')!.textContent = detailsOf(song, scales, language);
      showStar(element.querySelector('.star')!, favourites.includes(song.id), strings);
    }

    // A search from "All songs" also finds the exercises.
    const within = text && filter === 'all' ? [...SONGS] : songsIn(filter, favourites);
    const shown = new Set(search(within, text, scales, language));
    for (const { song, element } of this.cards) element.hidden = !shown.has(song);

    this.heading.textContent = strings[filter];
    this.count.textContent = countSongs(language, shown.size);
    this.nothing.hidden = shown.size > 0;
    this.nothing.textContent = text ? strings.noMatch(text) : strings.noFavourites;
    this.categories.show(
      FILTERS.map((id) => ({
        id,
        text: strings[id],
        count: songsIn(id, favourites).length,
        mark: id === 'all' ? '' : id === 'favourites' ? ICONS.star : `<span class="dot ${id}"></span>`,
        apart: id === 'classical' || id === 'exercises',
      })),
      filter,
    );
  }

  /** A song starts at its top; the menu comes back where it was. */
  leave() {
    this.scrolled = scrollY;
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
