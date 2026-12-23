/**
 * Lets the content of a scrolling area fade out where there is more of it: tells
 * style.css how much is hidden above and below, on the area itself or on `place`.
 *
 * @param content what the area scrolls, watched for changes of size
 * @returns a call for changes that neither scroll nor resize anything
 */
export function fadeEdges(area: Element, content?: Element, place = area as HTMLElement) {
  const update = () => {
    const { scrollTop, scrollHeight, clientHeight } = area;
    place.style.setProperty('--above', `${Math.max(0, scrollTop)}px`);
    // Rounding can leave a pixel that cannot be scrolled to.
    const below = scrollHeight - clientHeight - scrollTop;
    place.style.setProperty('--below', `${below > 1.5 ? below : 0}px`);
  };
  (area === document.scrollingElement ? document : area).addEventListener('scroll', update, { passive: true });
  const watch = new ResizeObserver(update);
  watch.observe(area);
  if (content) watch.observe(content);
  return update;
}
