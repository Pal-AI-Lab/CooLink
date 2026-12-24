/** What the plus in the input bar brings out: the ways to add a picture, over the bar's left corner. A touch anywhere else puts it away. */
import { button as make } from './dom.js';

const GAP = 8;

/** `list()`: [[icon, label, go]]. `under`: the bar it stands over. */
export function createMenu({ button, under, list }) {
  const back = document.createElement('div');
  back.className = 'adds-back'; back.hidden = true;
  back.innerHTML = '<div class="adds" role="menu"></div>';
  const menu = back.firstChild;
  document.body.append(back);
  function place() {
    const r = under.getBoundingClientRect();
    menu.style.left = `${r.left}px`; menu.style.bottom = `${innerHeight - r.top + GAP}px`;
  }
  function open(byKey) {
    menu.replaceChildren(...list().map(([icon, label, go]) => make({ role: 'menuitem', innerHTML: `${icon}<span>${label}</span>` }, () => { close(); go(); })));
    back.hidden = false; button.setAttribute('aria-expanded', 'true');
    place();
    if (byKey) menu.firstChild.focus();
  }
  function close() {
    if (back.hidden) return false;
    const had = menu.contains(document.activeElement);
    back.hidden = true; button.setAttribute('aria-expanded', 'false');
    if (had) button.focus({ preventScroll: true });
    return true;
  }
  button.setAttribute('aria-haspopup', 'menu'); button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', (e) => { if (!close()) open(!e.detail); });
  // the keyboard stays out, and the bar where it is
  back.addEventListener('mousedown', (e) => e.preventDefault());
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  menu.addEventListener('keydown', (e) => {
    const all = [...menu.children], i = all.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); all[(to + all.length) % all.length].focus();
  });
  addEventListener('resize', () => { if (!back.hidden) place(); });
  return { close };
}
