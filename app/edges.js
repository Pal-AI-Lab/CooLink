/**
 * The window: how much of each side is the system's (bars, gesture strip, camera cut-out) and which of the three layouts it
 * gets (docs/architecture.md 「窗口分档」). The shell sets `--safe-*` and sends a resize; elsewhere they are the browser's own (style.css).
 *
 * The screen's own corners are round, by how much differs by phone (`--corner-*`, 48 where nobody says). What stands at an edge
 * stands `--edge-*` from the side of the window: past the system's part, and far enough in for its corner to stay NEAR from the round.
 */
/** `in`: how far in things stand (`--edge-*`). `side`: what lies to the right of Coo's part of the window: the panel where it stands beside Coo, else the system's side. */
export const edges = { top: 0, right: 0, bottom: 0, left: 0, side: 0, in: { top: 14, right: 14, bottom: 14, left: 14 } };
/** `wide`: the panel stands beside Coo and not under it. `short`: there is little height. */
export const tier = { wide: false, short: false };
const WIDE = 600, SHORT = 480, BESIDE = 420;
/** An unfolded phone: about as wide as high, and smaller than a tablet. Its fold is in the middle. */
const unfolded = () => innerWidth < 960 && Math.max(innerWidth / innerHeight, innerHeight / innerWidth) < 1.3;
/** The least from a side; from the system's part above and below, where that is there; from the round of a corner; and the round of the buttons and the input bar themselves. */
const LEAST = 14, UNDER = 8, OVER = 10, NEAR = 12, ROUND = 22;

/** What is left between the round of the screen's corner and that of a thing standing `x`, `y` from its two sides. */
export function clearance(corner, x, y, round = ROUND) {
  const dx = corner - x - round, dy = corner - y - round;
  return dx > 0 && dy > 0 ? corner - Math.hypot(dx, dy) - round : Math.min(x, y);
}
let full = 0, fullW = 0;
/** The keyboard has the bottom of the screen, and its corners with it. */
function keyboard() {
  if (innerWidth !== fullW) { fullW = innerWidth; full = 0; }
  full = Math.max(full, innerHeight);
  return !!document.activeElement?.matches('textarea, input') && innerHeight < full - 120;
}
function stand(px) {
  const to = { top: Math.max(LEAST, edges.top + UNDER), right: LEAST + edges.right, bottom: Math.max(LEAST, edges.bottom + OVER), left: LEAST + edges.left }, low = !keyboard();
  for (const [v, h] of [['top', 'left'], ['top', 'right'], ...(low ? [['bottom', 'left'], ['bottom', 'right']] : [])]) {
    const corner = px(`--corner-${v}-${h}`);
    // both sides by the same, and none that is far enough already
    for (let t = LEAST; clearance(corner, to[h], to[v]) < NEAR && t < corner; t += .5) { to[h] = Math.max(to[h], t); to[v] = Math.max(to[v], t); }
  }
  return to;
}

export function measure() {
  const root = document.documentElement, s = getComputedStyle(root), px = (k) => parseFloat(s.getPropertyValue(k)) || 0, { classList } = document.body, over = classList.contains('floating');
  for (const k of ['top', 'right', 'bottom', 'left']) edges[k] = px(`--safe-${k}`);
  edges.in = stand(px);
  for (const k in edges.in) root.style.setProperty(`--edge-${k}`, `${edges.in[k]}px`);
  tier.wide = innerWidth >= WIDE && !over; tier.short = innerHeight < SHORT;
  const half = Math.round(innerWidth / 2);
  // the fold runs between the two, and through neither's buttons
  edges.side = !tier.wide ? edges.right : unfolded() ? half : Math.min(BESIDE + edges.right, half);
  root.style.setProperty('--side', `${edges.side}px`);
  classList.toggle('wide', tier.wide); classList.toggle('short', tier.short);
}
addEventListener('resize', measure);
measure();
