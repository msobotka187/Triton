import { STRINGS, type Language } from './i18n';
import { ICONS } from './icons';
import type { Player } from './play-keys';
import { addressOf, originOf, titleOf, type Song } from './songs';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** A page with a song, which can go on playing behind the menu. */
export interface SongPage extends Player {
  readonly current: Song | null;
  /** While it is, nothing the player does counts for it. */
  behind: boolean;
  /** The player performs it, which does not go on behind the menu. */
  readonly performing?: boolean;
  open(song: Song): void | Promise<void>;
  /** The next song, or with -1 the previous one. Null if there is no other. */
  beside(step: 1 | -1): Song | null;
  /** It shows again, after it was behind the menu. */
  comeBack(): void;
}

/** The small window in the menu, for a song that plays on. */
export class MiniPlayer {
  private readonly host = $('mini-player');
  private readonly song = $<HTMLAnchorElement>('mini-song');
  private readonly play = $<HTMLButtonElement>('mini-play');
  private readonly skip = $<HTMLButtonElement>('mini-skip');

  constructor(events: { onPlay(): void; onSkip(): void; onClose(): void; onOpen(): void }) {
    this.play.addEventListener('click', events.onPlay);
    this.skip.addEventListener('click', events.onSkip);
    $('mini-close').addEventListener('click', events.onClose);
    // The link itself leads to the song.
    this.song.addEventListener('click', events.onOpen);
  }

  show(page: SongPage | null, playing: boolean, language: Language) {
    const song = page?.current;
    this.host.hidden = !song;
    if (!page || !song) return;
    const strings = STRINGS[language];
    this.song.href = addressOf(song);
    $('mini-title').textContent = this.song.title = titleOf(song, language);
    $('mini-origin').textContent = originOf(song, language);
    this.play.innerHTML = playing ? ICONS.pause : ICONS.play;
    this.play.ariaLabel = this.play.title = playing ? strings.pause : strings.play;
    this.skip.disabled = !page.beside(1);
  }
}
