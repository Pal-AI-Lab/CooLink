/**
 * The view behind Coo: open water under a low sun, a moon at night. The picture is drawn once per size and theme; only
 * the swells (style.css .swell) move. It keeps to pale, close tones, so that Coo and what it says stand out from it.
 */
const DAY = { sky: ['#A9DAF0', '#D3EDF8', '#FBEBDD'], sea: ['#A3DDE6', '#BFECE6', '#9BDADB'], light: '#FFF6D6', disc: '#FFFBE4', far: '#BBDEE6', near: '#92CBD4', glint: '255,251,214' };
const NIGHT = { sky: ['#0F1A38', '#223F70', '#7F6F98'], sea: ['#2A6F87', '#134E70', '#0A2C50'], light: '#A9DDF2', disc: '#E4F4FC', far: '#3A4A72', near: '#173756', glint: '190,236,252' };
/** Where the water meets the sky, as a share of the screen's height. */
const HORIZON = .45;

/** A steady pseudo-random share for `i`, the same picture at every start. */
const seeded = (i, salt) => { const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453; return v - Math.floor(v); };

export function paintSea(canvas, night) {
  const W = innerWidth, H = Math.max(innerHeight, canvas.__h ?? 0), dpr = Math.min(2, devicePixelRatio || 1), c = night ? NIGHT : DAY;
  canvas.__h = H;
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const hy = H * HORIZON, sun = { x: W * .74, y: hy - H * .15, r: W * (night ? .066 : .092) };
  const fill = (from, to, stops) => { const l = g.createLinearGradient(0, from, 0, to); stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s)); g.fillStyle = l; g.fillRect(0, from, W, to - from); };
  fill(0, hy, c.sky);
  fill(hy, H, c.sea);

  // the light round the sun, over the sky and the water near it
  g.globalAlpha = night ? .34 : .5;
  const halo = g.createRadialGradient(sun.x, sun.y, 6, sun.x, sun.y, W * .5);
  halo.addColorStop(0, c.light); halo.addColorStop(1, `${c.light}00`);
  g.fillStyle = halo; g.fillRect(0, 0, W, H);
  g.fillStyle = c.disc;
  for (const [k, a] of [[1.55, .16], [1.25, .2], [1, .97]]) { g.globalAlpha = a; g.beginPath(); g.arc(sun.x, sun.y, sun.r * k, 0, 7); g.fill(); }
  g.globalAlpha = 1;

  if (night) {
    g.fillStyle = '#fff';
    for (let i = 0; i < 44; i++) { g.globalAlpha = .3 + .55 * seeded(i, 3); g.beginPath(); g.arc(seeded(i, 1) * W, seeded(i, 2) * hy * .78, i % 7 ? .8 : 1.4, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
  // flat clouds: rows of round tops on one base line
  g.fillStyle = `rgba(255,255,255,${night ? .07 : .5})`;
  for (const [x, y, w] of [[.17, .5, .4], [.9, .77, .34], [.42, .86, .22]]) {
    const cx = x * W, cy = y * hy, cw = w * W;
    g.beginPath(); g.ellipse(cx, cy, cw / 2, cw * .035, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(cx - cw * .1, cy - cw * .03, cw * .24, cw * .045, 0, 0, 7); g.fill();
  }
  // two rows of land on the horizon, the nearer one darker
  const land = (color, hills) => { g.fillStyle = color; for (const [x, w, h] of hills) { g.beginPath(); g.moveTo((x - w) * W, hy + 1); g.bezierCurveTo((x - w * .45) * W, hy - h * H, (x + w * .3) * W, hy - h * .92 * H, (x + w) * W, hy + 1); g.fill(); } };
  land(c.far, [[.08, .4, .05], [1.02, .34, .058]]);
  land(c.near, [[-.03, .27, .032], [1.04, .17, .026]]);

  // the sun's road on the water, wider toward the viewer
  g.lineCap = 'round';
  for (let i = 0; i < 18; i++) {
    const u = i / 18, y = hy + 3 + H * .25 * u ** 1.8, half = W * (.012 + .035 * seeded(i, 5)), x = sun.x + (seeded(i, 6) - .5) * W * (.06 + .3 * u);
    g.strokeStyle = `rgba(${c.glint},${(.6 * (1 - u)).toFixed(2)})`; g.lineWidth = 1.2 + u * 1.2;
    g.beginPath(); g.moveTo(x - half, y); g.lineTo(x + half, y); g.stroke();
  }
}
