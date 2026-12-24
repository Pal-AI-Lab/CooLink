/**
 * What the person reads and writes on. In a narrow window it stands at the bottom and Coo stands on it: the last line said,
 * the answers and the input bar, or a page pulled up behind them. Its top edge moves on a spring and follows the finger.
 * Three heights: `base` (no page), `mid`, and `full`, which leaves a strip for a small Coo.
 *
 * In a wide window (edges.js) it stands beside Coo from top to bottom and nothing is pulled: the conversation is always
 * there, and another page takes its place.
 *
 * A page is dragged by its handle or by itself, as sheets are on a phone: pulled down from its top it goes down, pushed up
 * from the middle height it grows before it scrolls.
 */
import { edges, tier } from './edges.js';

const STRIP = 84, K = 300, C = 2 * Math.sqrt(K) * .86, SLOP = 6;
/** The middle height, a share of the screen: dressing leaves Coo room to be looked at, settings are for reading. */
const MID = { chat: .64, dress: .6, settings: .7, connect: .64 };
/** Below this the middle height would leave neither the page nor Coo enough. */
const LOW = 560;

export function createPanel({ el, grab, pages, foot, onChange }) {
  let page = 'talk', detent = 'base', y = innerHeight, v = 0, drag = null, height = innerHeight;
  const baseH = () => grab.offsetHeight + foot.reduce((n, x) => n + x.offsetHeight, 0);
  const heightOf = (d) => (d === 'base' ? baseH() : d === 'mid' && height >= LOW ? Math.round(height * MID[page === 'talk' ? 'chat' : page]) : height - STRIP + 8 - edges.in.top);
  const target = () => (tier.wide ? 0 : height - heightOf(detent));

  function show(next, at = next === 'talk' ? 'base' : 'mid') {
    page = next; detent = at;
    el.dataset.page = page; el.dataset.detent = detent;
    onChange(page, detent);
  }

  /* ---------- following a finger ---------- */
  const begin = (at, t) => { drag = { y: at, from: y, last: at, t, v: 0, moved: false }; };
  function move(at, t) {
    drag.moved ||= Math.abs(at - drag.y) > SLOP;
    if (!drag.moved) return;
    // pulled up from the input bar, it is the conversation that comes
    if (page === 'talk') { page = 'chat'; el.dataset.page = page; onChange(page, 'mid'); }
    drag.v = .6 * drag.v + .4 * ((at - drag.last) / Math.max(1, t - drag.t)); drag.last = at; drag.t = t;
    y = Math.max(height - heightOf('full') - 16, Math.min(height - baseH(), drag.from + at - drag.y)); v = 0;
  }
  function drop() {
    if (!drag) return;
    const { moved, v: speed } = drag;
    drag = null;
    if (!moved) return;
    // where the finger was heading, a sixth of a second on
    const aim = y + speed * 160, best = ['full', 'mid', 'base'].reduce((a, b) => (Math.abs(height - heightOf(a) - aim) <= Math.abs(height - heightOf(b) - aim) ? a : b));
    v = speed * 1000;
    if (best === 'base') show('talk'); else show(page, best);
  }
  grab.addEventListener('pointerdown', (e) => { grab.setPointerCapture(e.pointerId); begin(e.clientY, e.timeStamp); });
  grab.addEventListener('pointermove', (e) => { if (drag) move(e.clientY, e.timeStamp); });
  grab.addEventListener('pointerup', () => { if (drag && !drag.moved) { drag = null; if (page === 'talk') show('chat'); else show(page, detent === 'full' ? 'mid' : 'full'); } else drop(); });
  grab.addEventListener('pointercancel', drop);

  let touch = null;
  pages.addEventListener('touchstart', (e) => { const p = e.touches[0]; touch = e.touches.length === 1 && !tier.wide ? { x: p.clientX, y: p.clientY, scroller: e.target.closest('.scroll'), whose: null } : null; }, { passive: true });
  pages.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const p = e.touches[0], dx = p.clientX - touch.x, dy = p.clientY - touch.y;
    if (!touch.whose) {
      // told apart on the first move the browser sends: a move later its own scrolling has begun and cannot be stopped
      if (!dx && !dy) return;
      const s = touch.scroller, down = dy > 0 && (s?.scrollTop ?? 0) <= 0, up = dy < 0 && detent === 'mid' && !!s && s.scrollHeight > s.clientHeight + 4;
      touch.whose = Math.abs(dy) > Math.abs(dx) && (down || up) ? 'panel' : 'page';
      if (touch.whose === 'panel') begin(p.clientY, e.timeStamp);
    }
    if (touch.whose !== 'panel') return;
    if (e.cancelable) e.preventDefault();
    move(p.clientY, e.timeStamp);
  }, { passive: false });
  const lift = () => { if (touch?.whose === 'panel') drop(); touch = null; };
  pages.addEventListener('touchend', lift); pages.addEventListener('touchcancel', lift);

  return {
    get page() { return page; },
    get detent() { return detent; },
    /** The conversation can be read. */
    get chatting() { return page === 'chat' || (tier.wide && page === 'talk'); },
    /** The top edge now, in screen pixels: Coo's floor in a narrow window. */
    get y() { return y; },
    show,
    /** The height left above the keyboard. */
    setHeight(h) { height = h; el.style.setProperty('--screen', `${h}px`); },
    step(dt) {
      const to = target();
      if (tier.wide) { drag = null; y = to; v = 0; } else if (!drag) {
        if (Math.abs(to - y) < .4 && Math.abs(v) < 4) { y = to; v = 0; } else { v += (K * (to - y) - C * v) * dt; y += v * dt; }
      }
      const top = Math.round(y * 2) / 2;
      if (el.__top !== top || el.__h !== height) { el.__top = top; el.__h = height; el.style.top = `${top}px`; el.style.height = `${Math.max(0, height - top)}px`; }
    },
    jump() { y = target(); v = 0; },
  };
}
