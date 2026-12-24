/** Marks words that only keep room for note names. Nothing else has this colour, and style.css hides it. */
export const ROOM = '#FFFFFE';

/** Whether words are sung too. Many sheets without any still name a <lyric-font>. */
export const isSung = (xml: string) => new RegExp(`<lyric(?=[\\s>])(?![^>]*${ROOM})`).test(xml);
