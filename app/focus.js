/** Keeps the keyboard's place, and with it the screen reader's, while pages are drawn anew and dialogs come and go. */
const label = (n) => n.getAttribute('aria-label') || n.querySelector('b')?.textContent || n.textContent.trim();
const writes = (n) => n.matches('textarea, input:not([type="range"])');

/** Finds `n` again later: itself, or what was drawn in its place on the same page. */
function mark(n) {
  const page = n.closest('.page'), name = label(n), tag = n.tagName;
  return () => (n.isConnected ? n : page && [...page.querySelectorAll(tag)].find((x) => label(x) === name)) || null;
}
/** Draws `box` anew; what had the focus in it has it again, with what was being written. */
export function redraw(box, draw) {
  const n = document.activeElement;
  if (!n || !box.contains(n)) { draw(); return; }
  const find = mark(n), written = writes(n) && { value: n.value, at: n.selectionStart };
  draw();
  const to = find();
  if (!to || to === n) return;
  if (written) to.value = written.value;
  to.focus({ preventScroll: true });
  if (written && written.at !== null) to.setSelectionRange(written.at, written.at);
}
/** Puts `el` over everything: nothing under it can be reached until the function this gives back takes it away. */
export function modal(el, focus = el) {
  const n = document.activeElement, find = n && n !== document.body && !writes(n) ? mark(n) : () => null;
  const under = [...document.body.children].filter((x) => !x.inert && !x.matches('script, #banner, #aloud'));
  document.body.append(el);
  for (const x of under) x.inert = true;
  focus.focus({ preventScroll: true });
  return () => {
    if (!el.isConnected) return;
    el.remove();
    for (const x of under) x.inert = false;
    find()?.focus({ preventScroll: true });
  };
}
