/**
 * A dial: things in a row (or, where the style sheet stands them in a column, one under the other) turned past the
 * middle, and the one in the middle is picked. A finger turns it, a mouse drags it or turns its wheel, a tap brings a
 * thing to the middle, the arrow keys go one on. Each thing learns how far from the middle it is (`--far`, in steps),
 * for the style sheet to bend and fade it.
 *
 * `onTurn(i)`: another one is in the middle, at each on the way. `onRest(i)`: the dial has come to rest.
 */
import { motionLevel } from '/web/motion-level.js';

const REST_MS = 140, DRAG_PX = 4, WHEEL_PX = 50;

/** `ruler`: things too close together to be tapped, as the marks of a scale; the whole is one slider then. */
export function createDial({ label, cls = '', ruler = false, onTurn, onRest }) {
  const el = document.createElement('div');
  el.className = `dial ${cls}`;
  el.setAttribute('role', ruler ? 'slider' : 'radiogroup'); el.setAttribute('aria-label', label);
  if (ruler) el.tabIndex = 0;
  let list = [], at = -1, mute = true, timer = 0, drag = null, held = false, wheel = 0, up = false;
  const smooth = () => (motionLevel(window) === 'low' ? 'instant' : 'smooth');

  /* ---------- where things are ---------- */
  const size = () => (up ? el.clientHeight : el.clientWidth), now = () => (up ? el.scrollTop : el.scrollLeft);
  const middle = (n) => (up ? n.offsetTop + n.offsetHeight / 2 : n.offsetLeft + n.offsetWidth / 2);
  /** Where the dial is turned to with the thing `i` in the middle; and from one to the next. */
  const first = () => middle(el.firstChild) - size() / 2, step = () => (el.children[1] ? middle(el.children[1]) - middle(el.firstChild) : 1);
  const nearest = (pos = now()) => { const i = Math.round((pos - first()) / step()); return Number.isFinite(i) ? Math.max(0, Math.min(list.length - 1, i)) : at; };
  function shape() {
    if (!list.length || !size()) return;
    const from = first(), by = step(), pos = now();
    [...el.children].forEach((n, i) => { const far = Math.min(5, Math.abs((from + i * by - pos) / by)).toFixed(2); if (n.__far !== far) { n.__far = far; n.style.setProperty('--far', far); } });
  }
  function mark() {
    [...el.children].forEach((n, i) => {
      const on = i === at;
      n.classList.toggle('at', on);
      if (!ruler) { n.setAttribute('aria-checked', String(on)); n.tabIndex = on ? 0 : -1; }
    });
    if (ruler && list[at]) { el.setAttribute('aria-valuenow', list[at].value); el.setAttribute('aria-valuetext', list[at].label); el.setAttribute('aria-valuemin', list[0].value); el.setAttribute('aria-valuemax', list.at(-1).value); }
  }

  /* ---------- turning ---------- */
  /** At rest for a moment, and let go of: turned by a hand, whoever listens hears of it. Only a hand ends `mute`: on a busy phone the app's own turning may stand still for longer than this and then go on. */
  const later = () => { clearTimeout(timer); timer = setTimeout(() => { if (held || drag?.moved) return; if (!mute) onRest?.(at); }, REST_MS); };
  /** Turned by the app: nobody is told. */
  function turnTo(i, behavior) {
    at = i; mark(); mute = true;
    if (size() && list.length) el.scrollTo({ [up ? 'top' : 'left']: first() + i * step(), behavior });
    shape(); later();
  }
  /** Picked by a tap or a key. */
  function go(i) {
    i = Math.max(0, Math.min(list.length - 1, i));
    const other = i !== at;
    turnTo(i, smooth());
    if (other) { onTurn(i); onRest?.(i); }
  }
  el.addEventListener('scroll', () => {
    // put out of sight, it is turned back to its beginning by the browser; and a window just turned has not told it yet (below)
    if (!size() || !list.length || (getComputedStyle(el).flexDirection === 'column') !== up) return;
    shape(); later();
    if (mute) return;
    const i = nearest();
    if (i === at) return;
    at = i; mark(); onTurn(i);
  }, { passive: true });
  const seize = () => { mute = false; };
  el.addEventListener('touchstart', (e) => {
    seize(); held = true;
    // heard where the finger came down: that is where its end is told, wherever it is by then
    const off = (x) => { if (x.touches.length) return; held = false; for (const t of ['touchend', 'touchcancel']) e.target.removeEventListener(t, off); later(); };
    for (const t of ['touchend', 'touchcancel']) e.target.addEventListener(t, off);
  }, { passive: true });
  el.addEventListener('wheel', (e) => {
    const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    e.preventDefault();
    wheel = Math.sign(wheel) === Math.sign(by) ? wheel + by : by;
    if (Math.abs(wheel) < WHEEL_PX) return;
    go(at + Math.sign(wheel)); wheel = 0;
  }, { passive: false });
  // a mouse has no finger's way of scrolling
  el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button) return; const p = up ? e.clientY : e.clientX; drag = { p, across: up ? e.clientX : e.clientY, last: p, t: e.timeStamp, from: now(), v: 0, moved: false }; });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const p = up ? e.clientY : e.clientX;
    const across = Math.abs((up ? e.clientX : e.clientY) - drag.across);
    if (!drag.moved && Math.abs(p - drag.p) < DRAG_PX && across < DRAG_PX) return;
    // the page is being pulled, not the dial
    if (!drag.moved && across > Math.abs(p - drag.p)) { drag = null; return; }
    if (!drag.moved) { drag.moved = true; seize(); el.classList.add('dragged'); }
    drag.v = .6 * drag.v + .4 * (p - drag.last) / Math.max(1, e.timeStamp - drag.t); drag.last = p; drag.t = e.timeStamp;
    el[up ? 'scrollTop' : 'scrollLeft'] = drag.from - (p - drag.p);
  });
  const drop = () => {
    if (!drag) return;
    const { moved, v } = drag;
    drag = null;
    if (!moved) return;
    const to = first() + nearest(now() - v * 160) * step();
    el.scrollTo({ [up ? 'top' : 'left']: to, behavior: smooth() });
    // snapping again only once it is there, or it would jump
    setTimeout(() => { if (!drag) el.classList.remove('dragged'); }, 400);
    // the click a drag ends with is no tap
    const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
    el.addEventListener('click', swallow, true); setTimeout(() => el.removeEventListener('click', swallow, true));
    later();
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  el.addEventListener('click', (e) => { const n = e.target.closest('.dial > *'); if (n) go([...el.children].indexOf(n)); });
  el.addEventListener('keydown', (e) => {
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); go(to);
    if (!ruler) el.children[at]?.focus({ preventScroll: true });
  });
  new ResizeObserver(() => { up = getComputedStyle(el).flexDirection === 'column'; el.style.setProperty('--room', `${size()}px`); if (at >= 0) turnTo(at, 'instant'); }).observe(el);

  return {
    el,
    /** Shows `next` ([{ key, label, html, cls, vars }]) with the one at `i` in the middle. The same things stay in their place, only drawn anew where they look different. */
    set(next, i) {
      const same = next.length === list.length && next.every((x, n) => x.key === list[n].key);
      if (!same) el.replaceChildren(...next.map(() => { const n = document.createElement(ruler ? 'i' : 'button'); if (!ruler) { n.type = 'button'; n.setAttribute('role', 'radio'); } return n; }));
      next.forEach((x, n) => {
        const node = el.children[n], html = `<span class="w-pic">${x.html}</span><span class="w-name"></span>`;
        if (node.__html !== html || node.__label !== x.label) {
          node.__html = html; node.__label = x.label;
          node.innerHTML = html; node.lastChild.textContent = x.name ?? x.label;
          if (!ruler) node.setAttribute('aria-label', x.label);
        }
        node.className = x.cls ?? '';
        for (const [k, v] of Object.entries(x.vars ?? {})) node.style.setProperty(k, v);
      });
      list = next;
      if (!same) { up = getComputedStyle(el).flexDirection === 'column'; turnTo(i, 'instant'); } else if (i !== at) turnTo(i, smooth()); else mark();
    },
    get at() { return at; },
  };
}
