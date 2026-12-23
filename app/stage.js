/**
 * Coo's body on the phone: the figure pack's own, in Coopanion's sandboxed frame (/web/body-host.js, unchanged). The
 * stage is the whole screen; its floor is the top edge of the panel at the bottom, which rises with the keyboard, with the answers to a question and
 * with a page pulled up, so Coo rides on it. `setFloor(y, room)` moves it each frame; the body is drawn at the size
 * setting, and smaller where the room above the floor does not hold it.
 *
 * A finger is not a pointer that hovers. Rubbing inside the body reaches the pack as a pointer passing over it (a pat),
 * a finger that leaves the body takes it along (picked up, thrown), a tap is a poke. `onNear` hears of
 * a tap and of a finger held still (`'tap'`, `'hold'`), which bring out the buttons beside Coo.
 */
import { loadBody, onBody } from '/web/body-host.js';
import { runFrames, RESTING_FPS } from '/web/frame-loop.js';
import { RESTYLE_MS, SWAP_MS, restyle, springSize, swapIn, swapOut } from '/web/swap-motion.js';

/** The scale of a body at size 100%: 190 px, half of a 390 px wide screen. */
export const BASE = .74;
/** The most of the room between the floor and the top bar a body fills; the rest is its bubble's. */
const FILL = .74;
const HOLD_MS = 420, SLOP = 8;

export function createStage({ el, layer, hitArea, theme, onEvent, onSound, onFrame, onNear, onFailed }) {
  let body = null, words = new Map(), pack = null, packs = [], skinOn = null, loading = null;
  let floorY = innerHeight, room = innerHeight, T = 0, smoothUntil = 0;
  const size = springSize(1);
  const state = { roam: 'calm', listening: false, thinking: false, thoughtShown: true, dialogOpen: false, still: false, status: null };
  const S = () => Math.max(.12, Math.min(BASE * size.value, FILL * room / (256 * (pack?.intrinsicScale ?? 1))));
  const bounds = () => ({ W: innerWidth, H: innerHeight, floorY, S: S() });
  let sent = '';
  const pushBounds = () => { const b = bounds(), k = `${b.W},${b.H},${b.floorY.toFixed(1)},${b.S.toFixed(3)}`; if (k === sent) return; sent = k; body?.set({ bounds: b }); };
  const smooth = (ms) => { smoothUntil = Math.max(smoothUntil, performance.now() + ms); };

  /* ---------- the figure ---------- */
  async function listPacks() { packs = await (await fetch('/api/figures')).json(); return packs; }
  async function wear(skin) {
    skinOn = skin;
    if (loading) { if (loading.figure === skin.figure) return; loading.stop.abort(); loading = null; }
    if (body?.pack === skin.figure) {
      body.set({ skin });
      restyle(body, el); smooth(RESTYLE_MS);
      if (skin.figure !== 'coo') await body.setScheme(skin.scheme, { fade: .3 });
      return;
    }
    if (!packs.length) await listPacks();
    const next = packs.find((p) => p.id === skin.figure) ?? packs[0];
    const mine = loading = { figure: skin.figure, stop: new AbortController() };
    const was = body?.layout, x = was?.x ?? innerWidth / 2, holder = {};
    const old = pack; pack = next;
    let loaded;
    try {
      loaded = await loadBody({
        layer, pack: next, signal: mine.stop.signal, theme: theme(), bounds: bounds(),
        start: { x, facing: was?.facing ?? 1, enter: body ? undefined : 'drop', skin, scheme: skin.scheme },
        onEvent: (kind, d) => { if (body === holder.body) event(kind, d); },
        onSound: (name, kind, ...a) => { if (body === holder.body) onSound(name, kind, ...a); },
        onError: (err) => { if (body === holder.body) onFailed(next, err); },
      });
    } catch (err) {
      pack = old;
      if (loading === mine) loading = null;
      onFailed(next, err);
      return;
    }
    if (loading === mine) loading = null;
    if (!loaded) return;
    holder.body = loaded;
    const before = body;
    body = loaded;
    body.set({ ...state, theme: theme(), bounds: bounds() });
    words = new Map(next.vocab.map((w) => [w.id, w]));
    if (before) { swapOut(before, el); swapIn(body, el, body.layout); smooth(SWAP_MS); }
    onEvent('worn', { pack: next, skin });
    if (skinOn !== skin && skinOn.figure === next.id) void wear(skinOn);
  }

  /* ---------- words, one after another ---------- */
  const acts = [];
  let actUntil = 0, actWord = null;
  function stepActs() {
    if (T < actUntil || !acts.length || !body?.layout || body.layout.busy) return;
    actWord = acts.shift();
    body.do(actWord);
    actUntil = T + (words.get(actWord)?.seconds ?? 1);
    body.set({ hold: 12 });
  }
  function event(kind, d) {
    if (kind === 'done' && d.word === actWord) actUntil = T;
    onEvent(kind, d);
  }

  /* ---------- fingers ---------- */
  /** The finger on the body: `mode` is `rub` until it leaves the body (`carry`) or has been held still (`held`). */
  let finger = null;
  const at = (e) => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  hitArea.addEventListener('pointerdown', (e) => {
    const p = at(e);
    if (finger || !body?.layout || !onBody(grown(body.layout), p)) return;
    e.preventDefault();
    hitArea.setPointerCapture(e.pointerId);
    finger = { id: e.pointerId, start: p, last: p, mode: 'rub', moved: false };
    finger.timer = setTimeout(() => { if (finger && !finger.moved) { finger.mode = 'held'; onNear('hold'); } }, HOLD_MS);
    // a body falling or flying is caught at once
    if (body.layout.mode === 'air') { finger.mode = 'carry'; body.pointer('down', p); }
  });
  hitArea.addEventListener('pointermove', (e) => {
    if (finger?.id !== e.pointerId) return;
    const p = at(e);
    if (!finger.moved && Math.hypot(p.x - finger.start.x, p.y - finger.start.y) > SLOP) { finger.moved = true; clearTimeout(finger.timer); }
    if (finger.mode === 'rub' && finger.moved && !onBody(body.layout, p)) {
      // the kit picks a body up only from a point on it
      finger.mode = 'carry';
      body.pointer('down', { ...(onBody(body.layout, finger.last) ? finger.last : middle(body.layout)), t: p.t });
    }
    if (finger.mode !== 'held') body.pointer('move', p);
    finger.last = p;
  });
  const lift = (e) => {
    if (finger?.id !== e.pointerId) return;
    const f = finger, p = at(e);
    finger = null;
    clearTimeout(f.timer);
    if (f.mode === 'carry') body.pointer(e.type === 'pointercancel' ? 'cancel' : 'up', p);
    else if (f.mode === 'rub' && !f.moved && e.type === 'pointerup') { body.pointer('down', f.start); body.pointer('up', p); onNear('tap'); }
    // nothing hovers once the finger is off
    body.pointer('leave', p);
  };
  hitArea.addEventListener('pointerup', lift);
  hitArea.addEventListener('pointercancel', lift);
  /** A small body is hard to hit: its circles reach a 44 px finger target. */
  const grown = (l) => ({ box: { x: l.box.x - 12, y: l.box.y - 12, w: l.box.w + 24, h: l.box.h + 24 }, hit: l.hit.map((c) => ({ ...c, r: Math.max(c.r, 24) })) });
  const middle = (l) => ({ x: l.hit[0]?.x ?? l.x, y: l.hit[0]?.y ?? l.box.y + l.box.h / 2 });

  /* ---------- frames ---------- */
  runFrames((steps, now) => {
    const visible = document.visibilityState === 'visible';
    for (const dt of steps) {
      T += dt;
      const growing = size.step(dt);
      onFrame(dt, T);
      pushBounds();
      stepActs();
      body?.tick(dt, visible);
      if (growing) smooth(60);
    }
    const l = body?.layout;
    const moving = now < smoothUntil || !!finger || l?.moving || l?.pressing;
    return { fps: moving ? 60 : RESTING_FPS, refresh: moving };
  });

  return {
    get layout() { return body?.layout ?? null; },
    get pack() { return pack; },
    get packs() { return packs; },
    get time() { return T; },
    /** A finger is on the body, or has it. */
    get held() { return !!finger; },
    listPacks, wear, smooth,
    setFloor(y, above) { floorY = y; room = above; },
    setSize(v) { size.set(v); smooth(600); },
    do: (...list) => { acts.push(...list.filter((w) => words.has(w))); },
    hush() { acts.length = 0; },
    set(s) { Object.assign(state, s); body?.set(s); },
    cue: (k) => body?.cue(k),
    talk: () => body?.talk(),
    /** Puts the body at `share` of the width, facing the middle. */
    walk: (share, run = false) => body?.walk(share * innerWidth, run, `w${T}`),
  };
}
