/**
 * The buttons beside Coo. Over another app Coo is a guest on the person's screen as on the desktop, and every way in is on
 * its body: a touch brings them out. In the app the ways in are in plain sight, and a finger held on Coo brings out only the
 * switches one flips while looking at it; each is in the settings too. They stay until something else is touched. What a
 * button did is shown by Coo and by the button's own icon.
 */
import { edges } from './edges.js';
import { T as S } from './text.js';

const GAP = 9;
/** Three buttons, one over the other. */
const TALL = 166;

export function createButtons({ left, right, glow, stage, sfx, icons, store, change, floating, openApp, putAway }) {
  let out = false, openedAt = 0, room = Infinity;

  function fill(box, list) {
    box.replaceChildren(...list.map(([icon, label, cls, go], i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `tool ${cls} ${out ? '' : 'pop'}`; b.style.setProperty('--i', i);
      b.setAttribute('aria-label', label); b.innerHTML = `<span class="ic">${icon}</span>`;
      b.addEventListener('click', () => { sfx.play('tick', 'ui'); go(); });
      return b;
    }));
    box.classList.remove('away'); box.hidden = false;
  }
  function open() {
    // a small Coo on the edge of a page has no room for them; the settings have them all
    if (!floating() && room < TALL) return;
    openedAt = performance.now();
    const p = store.get(), roams = ['off', 'calm', 'free'], over = floating();
    const turn = (patch) => () => { change(patch); open(); };
    const run = [p.paused ? icons.play : icons.pause, p.paused ? S.resume : S.pause, `run ${p.paused ? 'paused' : ''}`, turn({ paused: !p.paused })];
    const roam = [icons[`roam_${p.roam}`], S.roamIs(S.roams[p.roam]), p.roam === 'off' ? 'off' : '', turn({ roam: roams[(roams.indexOf(p.roam) + 1) % 3] })];
    const sound = [p.sound ? icons.sound : icons.soundOff, S.sound, p.sound ? '' : 'off', turn({ sound: !p.sound })];
    const theme = [p.theme === 'dark' ? icons.moon : icons.sun, S.night, '', turn({ theme: p.theme === 'dark' ? 'light' : 'dark' })];
    fill(right, over ? [[icons.expand, S.openApp, '', openApp], roam, sound] : [roam, theme, sound]);
    fill(left, over ? [[icons.eyeOff, S.hide, '', putAway], run] : [run]);
    out = true;
    glow.classList.add('on');
  }
  function close() {
    if (!out) return;
    out = false;
    glow.classList.remove('on');
    for (const box of [left, right]) { box.classList.add('away'); setTimeout(() => { if (!out) box.hidden = true; }, 150); }
  }
  /** Beside the body, between `top` and the floor. At an edge of the screen both sides stand on the other one. */
  function place(floorY, top) {
    room = floorY - top;
    if (out && !floating() && room < TALL) close();
    const l = stage.layout;
    if (!l || (left.hidden && right.hidden)) return;
    const wl = left.offsetWidth, wr = right.offsetWidth, a = l.x - l.side.reachLeft - GAP, b = l.x + l.side.reachRight + GAP;
    let xr = b, xl = a - wl;
    if (b + wr > innerWidth - 6 - edges.side) { xr = a - wr; xl = xr - GAP - wl; } else if (xl < 6 + edges.left) xl = b + wr + GAP;
    // a window hardly wider than Coo: over the body rather than outside
    xl = Math.max(6 + edges.left, Math.min(xl, innerWidth - 6 - edges.side - wl)); xr = Math.max(6 + edges.left, Math.min(xr, innerWidth - 6 - edges.side - wr));
    const mid = l.box.y + l.box.h / 2;
    for (const [box, x] of [[left, xl], [right, xr]]) {
      box.style.left = `${x.toFixed(1)}px`;
      box.style.top = `${Math.max(top, Math.min(floorY - box.offsetHeight - 5, mid - box.offsetHeight / 2)).toFixed(1)}px`;
    }
    glow.style.transform = `translate(${l.x.toFixed(1)}px, ${mid.toFixed(1)}px)`;
  }
  return { open, close, place, get out() { return out; }, get openedAt() { return openedAt; } };
}
