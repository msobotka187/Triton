/** Fits the name of a song beside the buttons: on two smaller lines, and if those are too few without the words on the buttons. */
export function fitTitle(title: HTMLElement) {
  const top = title.closest('header')!;
  const isCut = () => title.scrollWidth > title.clientWidth;
  title.classList.remove('is-long');
  top.classList.remove('is-tight');
  if (!isCut()) return;
  title.classList.add('is-long');
  const line = parseFloat(getComputedStyle(title).lineHeight);
  if (!isCut() && title.scrollHeight < 2.5 * line) return;
  top.classList.add('is-tight');
  title.classList.remove('is-long');
  title.classList.toggle('is-long', isCut());
}
