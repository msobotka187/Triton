/** Just enough XML to change sheet music with, in the page as well as in tests. */

export interface Tag {
  name: string;
  /** As written, with the space before the first one. */
  attributes: string;
  /** Tags, and everything between them as written. */
  children: (Tag | string)[];
}

const isTag = (child: Tag | string): child is Tag => typeof child !== 'string';

/** Reads one element, such as a measure. */
export function parse(xml: string): Tag {
  const top: Tag = { name: '', attributes: '', children: [] };
  const open = [top];
  const pattern = /<!--[^]*?-->|<!\[CDATA\[[^]*?\]\]>|<\?[^]*?\?>|<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let at = 0;
  for (let found = pattern.exec(xml); found; found = pattern.exec(xml)) {
    const [whole, closing, name, attributes, empty] = found;
    const inside = open[open.length - 1].children;
    if (found.index > at) inside.push(xml.slice(at, found.index));
    at = found.index + whole.length;
    if (!name) inside.push(whole);
    else if (closing) {
      if (open.length < 2 || open.pop()!.name !== name) throw new Error(`Unexpected </${name}>`);
    } else {
      const tag: Tag = { name, attributes: attributes.trimEnd(), children: [] };
      inside.push(tag);
      if (!empty) open.push(tag);
    }
  }
  const first = top.children.find(isTag);
  if (open.length > 1 || !first) throw new Error('Not closed');
  return first;
}

export function write({ name, attributes, children }: Tag): string {
  if (!children.length) return `<${name}${attributes}/>`;
  const inside = children.map((child) => (isTag(child) ? write(child) : child)).join('');
  return `<${name}${attributes}>${inside}</${name}>`;
}

export const make = (name: string, ...children: (Tag | string)[]): Tag => ({ name, attributes: '', children });

export const tags = (tag: Tag, name?: string): Tag[] =>
  tag.children.filter((child): child is Tag => isTag(child) && (!name || child.name === name));

export const find = (tag: Tag, name: string): Tag | undefined =>
  tag.children.find((child): child is Tag => isTag(child) && child.name === name);

/** The text of a tag inside, or an empty one. */
export const textIn = (tag: Tag, name: string): string =>
  find(tag, name)?.children.filter((child) => !isTag(child)).join('').trim() ?? '';

export const numberIn = (tag: Tag, name: string, otherwise = 0): number => {
  const text = textIn(tag, name);
  return text === '' || Number.isNaN(Number(text)) ? otherwise : Number(text);
};

/** Takes out the tags of that name, and the space before each. */
export function remove(tag: Tag, name: string) {
  tag.children = tag.children.filter((child) => !isTag(child) || child.name !== name);
}

export const attribute = (tag: Tag, name: string): string | undefined =>
  new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`).exec(tag.attributes)?.slice(1).find((value) => value !== undefined);

/** Null takes it away. */
export function setAttribute(tag: Tag, name: string, value: string | null) {
  tag.attributes = tag.attributes.replace(new RegExp(`\\s+${name}=(?:"[^"]*"|'[^']*')`), '');
  if (value !== null) tag.attributes += ` ${name}="${value}"`;
}

export const copy = (tag: Tag): Tag => ({
  ...tag,
  children: tag.children.map((child) => (isTag(child) ? copy(child) : child)),
});
