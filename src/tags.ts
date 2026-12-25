/** A name and a colour that the player gives to songs, to find them together in the menu. */
export interface Tag {
  id: string;
  name: string;
  /** Such as #4f9d3a. */
  colour: string;
  /** Ids of the songs that have it. */
  songs: readonly string[];
}

export const NAME_LENGTH = 24;

export const TAG_COLOURS = {
  green: '#4f9d3a',
  teal: '#1f8a86',
  blue: '#2f6fc4',
  purple: '#8a2bb0',
  pink: '#c44a86',
  red: '#c2452d',
  brown: '#8a5a3a',
  grey: '#66758a',
} as const;
export type TagColour = keyof typeof TAG_COLOURS;

/** Take what is valid from stored settings. */
export function parseTags(stored: unknown): Tag[] {
  if (!Array.isArray(stored)) return [];
  const seen = new Set<string>();
  return stored.flatMap((one) => {
    const { id, name, colour, songs } = (one ?? {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !id.startsWith('tag-') || seen.has(id)) return [];
    if (typeof name !== 'string' || !name.trim()) return [];
    if (typeof colour !== 'string' || !/^#[\da-f]{6}$/.test(colour)) return [];
    seen.add(id);
    return [{ id, name, colour, songs: Array.isArray(songs) ? songs.filter((song) => typeof song === 'string') : [] }];
  });
}

export const tagsOf = (song: string, tags: readonly Tag[]) => tags.filter(({ songs }) => songs.includes(song));

export function makeTag(tags: readonly Tag[], name: string, colour: string, songs: string[] = []): Tag {
  let number = Date.now();
  while (tags.some(({ id }) => id === `tag-${number.toString(36)}`)) number++;
  return { id: `tag-${number.toString(36)}`, name, colour, songs };
}

/** Give the song the tag, or take it away. */
export const toggleTag = (tags: readonly Tag[], id: string, song: string): Tag[] =>
  tags.map((tag) => {
    if (tag.id !== id) return tag;
    const songs = tag.songs.filter((one) => one !== song);
    return { ...tag, songs: songs.length < tag.songs.length ? songs : [...songs, song] };
  });

/** For a sheet that is deleted. */
export const withoutSong = (tags: readonly Tag[], song: string): Tag[] =>
  tags.map((tag) => ({ ...tag, songs: tag.songs.filter((one) => one !== song) }));

/** Two tags of the same name could not be told apart. */
export const isTaken = (tags: readonly Tag[], name: string, except?: string) =>
  tags.some((tag) => tag.id !== except && tag.name.toLowerCase() === name.toLowerCase());

/** The first colour no tag has yet. */
export function freeColour(tags: readonly Tag[]): string {
  const colours = Object.values(TAG_COLOURS);
  return colours.find((colour) => tags.every((tag) => tag.colour !== colour)) ?? colours[tags.length % colours.length];
}

/** A white tick would not show on it. */
export function isPale(colour: string): boolean {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  return red * 0.299 + green * 0.587 + blue * 0.114 > 165;
}
