/**
 * Over other apps the page keeps the whole screen's layout, and the phone shows a window over the part of it there is
 * something to see in (android/, Floating.java). A touch inside that window is lost to the app under it, so it is kept
 * tight; every change of it costs a moment, so it is not changed for a small thing.
 */
const PAD = 10, OVER_HEAD = 46, AHEAD = 44, SHRINK_MS = 450, ROOMY = 1.5;

/** `frame({x,y,w,h})` moves the window; `floor()` is where Coo stands; `parts` are the elements that may stand beside Coo. */
export function createFloat({ stage, floor, parts, frame }) {
  let shown = null, tightSince = 0, flung = false;

  /** What has to be in the window now, or null for the whole screen. */
  function need() {
    const l = stage.layout;
    if (!l) return null;
    // from the finger until Coo has landed, it may be anywhere
    if (stage.held) flung = true; else if (!['drag', 'air', 'land'].includes(l.mode)) flung = false;
    if (flung) return null;
    // down to the ground it stands on, and room above from the moment it crouches for a jump
    const { box: b } = l, up = ['crouch', 'air', 'land'].includes(l.mode) ? b.h : OVER_HEAD, r = { l: b.x - PAD, t: Math.min(b.y - OVER_HEAD, floor() - b.h - up), r: b.x + b.w + PAD, b: Math.max(b.y + b.h, floor()) + PAD };
    for (const el of parts.flatMap((x) => (x.hidden ? [] : [x, ...x.querySelectorAll(':scope > .b-side')]))) {
      const e = el.getBoundingClientRect();
      if (!e.width) continue;
      r.l = Math.min(r.l, e.left - PAD); r.t = Math.min(r.t, e.top - PAD); r.r = Math.max(r.r, e.right + PAD); r.b = Math.max(r.b, e.bottom + PAD);
    }
    return r;
  }
  function step(now) {
    const screen = { l: 0, t: 0, r: innerWidth, b: innerHeight }, n = need() ?? screen, area = (a) => (a.r - a.l) * (a.b - a.t);
    const fits = shown && n.l >= shown.l && n.t >= shown.t && n.r <= shown.r && n.b <= shown.b;
    if (fits && area(shown) < area(n) * ROOMY) { tightSince = now; return; }
    if (fits && now - tightSince < SHRINK_MS) return;
    const ahead = stage.layout?.moving ? AHEAD : 0;
    shown = { l: Math.max(0, n.l - ahead), t: Math.max(0, n.t), r: Math.min(innerWidth, n.r + ahead), b: Math.min(innerHeight, n.b) };
    tightSince = now;
    frame({ x: shown.l, y: shown.t, w: shown.r - shown.l, h: shown.b - shown.t });
  }
  return { step, reset() { shown = null; tightSince = 0; flung = false; } };
}
