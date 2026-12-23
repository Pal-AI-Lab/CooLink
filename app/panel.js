/**
 * What stands at the bottom of the screen and Coo stands on: the answers, the input bar and the tabs, or a page pulled up
 * behind them. Its top edge moves on a spring and follows the finger. Three heights: `base` (no page), `mid`, and `full`,
 * which leaves a strip for a small Coo.
 *
 * A page is dragged by its handle or by itself, as sheets are on a phone: pulled down from its top it goes down, pushed up
 * from the middle height it grows before it scrolls.
 */
const STRIP = 132, K = 300, C = 2 * Math.sqrt(K) * .86, SLOP = 6;
/** The middle height, a share of the screen: dressing leaves Coo room to be looked at, settings are for reading. */
const MID = { chat: .66, dress: .64, settings: .72, connect: .64 };

export function createPanel({ el, grab, pages, foot, onChange }) {
  let page = 'talk', detent = 'base', y = innerHeight, v = 0, drag = null, height = innerHeight;
  const safeTop = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;
  const baseH = () => grab.offsetHeight + foot.reduce((n, x) => n + x.offsetHeight, 0);
  const heightOf = (d) => (d === 'base' ? baseH() : d === 'mid' ? Math.round(height * MID[page === 'talk' ? 'chat' : page]) : height - STRIP - safeTop());
  const target = () => height - heightOf(detent);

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
  pages.addEventListener('touchstart', (e) => { const p = e.touches[0]; touch = e.touches.length === 1 ? { x: p.clientX, y: p.clientY, scroller: e.target.closest('.scroll'), whose: null } : null; }, { passive: true });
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
    /** The top edge now, in screen pixels: Coo's floor. */
    get y() { return y; },
    show,
    /** The height left above the keyboard. */
    setHeight(h) { height = h; },
    step(dt) {
      const to = target();
      if (!drag) {
        if (Math.abs(to - y) < .4 && Math.abs(v) < 4) { y = to; v = 0; } else { v += (K * (to - y) - C * v) * dt; y += v * dt; }
      }
      const top = Math.round(y * 2) / 2;
      if (el.__top !== top || el.__h !== height) { el.__top = top; el.__h = height; el.style.top = `${top}px`; el.style.height = `${Math.max(0, height - top)}px`; }
    },
    jump() { y = target(); v = 0; },
  };
}
