/**
 * Ref for a sticky side menu: sticks under the header when it fits the window; when it is taller,
 * it scrolls with the page until its end is in view and sticks there, so every row stays reachable.
 */
export function stickSide(el: HTMLElement | null) {
  if (!el) return;
  const fit = () => {
    el.style.top = "";
    const top = parseFloat(getComputedStyle(el).top); // the class's top, under the header
    if (Number.isNaN(top)) return; // not sticky here (mobile)
    el.style.top = `${Math.min(top, innerHeight - el.offsetHeight - 16)}px`;
  };
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(el);
  addEventListener("resize", fit);
  return () => {
    observer.disconnect();
    removeEventListener("resize", fit);
  };
}
