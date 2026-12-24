/**
 * 调试台:`npm run dev` 的 `/preview`。左边一台手机,右边是控件;换机型、转屏、合上展开只动手机,控件都在原处。
 *
 * - 手机的屏幕多大、圆角、挖孔、状态栏和导航条由 `phones.js` 给,照外壳(MainActivity)的写法告诉页面;
 * - 返回、回主屏幕、键盘、锁屏都是真的能用的:键盘出来时页面变矮,返回先交给页面,没有可收的才回主屏幕;
 * - 鼠标当手指用(`touch.js`);
 * - `app/` 里的样式改了当场换上,脚本改了重新装载手机画面,再回到刚才点的场景。
 */
import { gather, look, creases, NAV } from './phones.js';
import { asFinger } from './touch.js';
import { createKeys } from './keys.js';

const $ = (s) => document.querySelector(s), frame = $('#app'), slot = $('#slot'), device = $('#device'), screen = $('#screen'), area = $('#area'), keysEl = $('#keys');
const keep = { get: (k) => sessionStorage.getItem(`workbench.${k}`), set: (k, v) => sessionStorage.setItem(`workbench.${k}`, v) };
const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const app = () => frame.contentWindow?.coolink, doc = () => frame.contentDocument;
const still = matchMedia('(prefers-reduced-motion:reduce)');

/* ---------- 现在是哪台、怎么拿着 ---------- */
const phones = gather(await fetch('/preview/devices').then((r) => r.json()).catch(() => []));
let phone = phones.find((p) => p.id === keep.get('phone')) ?? phones[0], open = keep.get('open') === '1';
let turn = [1, 3].find((t) => String(t) === keep.get('turn')) ?? 0, nav = keep.get('nav') in NAV ? keep.get('nav') : 'gesture', text = Number(keep.get('text')) || 1, full = keep.get('full') === '1';
let typing = false, home = false, asleep = false, now, k = 1;
const record = () => phone.screens[open ? phone.screens.length - 1 : 0], floating = () => !!doc()?.body?.classList.contains('floating');

/** 机身比屏幕多出来的一圈。 */
const RIM = 9;
const BACK = 'M15 4 6 10.5 15 17z', HOME = 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', RECENT = 'M5 5h11v11H5z';
const px = (o) => Object.entries(o).map(([n, v]) => `${n}:${typeof v === 'number' ? `${v}px` : v}`).join(';');
function draw() {
  const d = record(), s = now = look(d, turn, nav), [top, right, bottom, left] = s.safe, W = s.w + RIM * 2, H = s.h + RIM * 2;
  const fit = Math.min(1, (area.clientWidth - 32) / W, (area.clientHeight - 36) / H);
  k = full ? 1 : fit;
  slot.style.cssText = px({ width: W * k, height: H * k });
  device.style.cssText = px({ width: W, height: H, transform: `scale(${k})`, 'border-radius': s.corner.map((r) => `${(r || 6) + RIM}px`).join(' ') });
  screen.style.cssText = px({ inset: `${RIM}px`, 'border-radius': s.corner.map((r) => `${r}px`).join(' ') });
  // 音量和电源在竖着拿时的右边
  for (const [el, at, long] of [[$('.volume'), .17, .11], [$('.power'), .31, .06]]) {
    const a = `${at * 100}%`, l = `${long * 100}%`;
    el.style.cssText = px([{ right: -8, top: a, height: l, width: 5 }, { top: -8, left: a, width: l, height: 5 }, { left: -8, bottom: a, height: l, width: 5 }, { bottom: -8, right: a, width: l, height: 5 }][turn]);
  }
  // 键盘占掉底下一截,页面就矮这么多,手势条画在键盘上
  const tall = s.h < 480 ? 34 : 46, gap = s.h < 480 ? 5 : 8, ready = s.h < 480 ? 34 : 42, high = Math.min(s.h * .6, ready + 4 * tall + 5 * gap + bottom);
  keysEl.hidden = !typing; keysEl.style.cssText = px({ height: high, 'padding-bottom': bottom + gap, 'padding-left': left + 4, 'padding-right': right + 4, '--gap': gap, '--ready': ready });
  frame.style.width = `${s.w}px`; frame.style.height = `${s.h - (typing ? high : 0)}px`;
  drawStatus(s); drawNav(s);
  const [x, y, w, h] = s.hole ?? [0, 0, 0, 0], wide = Math.max(w, h) > 70, camera = Math.min(w, h, 26) * .5;
  $('#hole').hidden = !s.hole;
  // 刘海贴着边,药丸和圆孔不贴
  const flat = wide && [y <= 0, x + w >= s.w, y + h >= s.h, x <= 0], R = Math.min(w, h) / 2, round = (a, b) => (flat && (flat[a] || flat[b]) ? 0 : wide ? Math.min(R, 20) : R);
  $('#hole').style.cssText = px({ left: x, top: y, width: w, height: h, 'border-radius': [round(0, 3), round(0, 1), round(2, 1), round(2, 3)].map((r) => `${r}px`).join(' ') });
  $('#hole').innerHTML = (s.low ? [.3, .7] : [.5]).map((at) => { const z = s.low ? Math.min(w, h) * .62 : camera, along = w >= h; return `<i style="${px({ width: z, height: z, left: `calc(${along ? at * 100 : 50}% - ${z / 2}px)`, top: `calc(${along ? 50 : at * 100}% - ${z / 2}px)` })}"></i>`; }).join('');
  $('#creases').innerHTML = creases(d).map(([axis, at]) => { const a = turn % 2 ? (axis === 'x' ? 'y' : 'x') : axis; return `<i class="${a}" style="${a === 'x' ? 'left' : 'top'}:${(turn === 1 && axis === 'x' || turn === 2 || turn === 3 && axis === 'y' ? 1 - at : at) * 100}%"></i>`; }).join('') + (d.curved ? `<i style="inset:0;box-shadow:inset ${turn % 2 ? '0 18px 16px -10px #0006, inset 0 -18px' : '18px 0 16px -10px #0006, inset -18px 0'} 16px -10px #0006"></i>` : '');
  for (const e of document.querySelectorAll('.edge')) e.hidden = nav === 'three' || asleep;
  $('.edge[data-side="bottom"]').style.height = `${Math.max(12, Math.min(bottom, 24))}px`;
  $('#home').style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  $('#home > div').hidden = s.h < 480;
  tell(s); caption(d, s); mark(); tint();
}
/** 和外壳告诉页面的一样:四边归系统的、四个圆角;键盘盖住底边时底边是 0。 */
function tell({ safe, corner }) {
  const root = doc()?.documentElement; if (!root || !doc().body) return;
  ['top', 'right', 'bottom', 'left'].forEach((side, i) => root.style.setProperty(`--safe-${side}`, `${typing && i === 2 ? 0 : safe[i]}px`));
  ['top-left', 'top-right', 'bottom-right', 'bottom-left'].forEach((c, i) => root.style.setProperty(`--corner-${c}`, `${corner[i]}px`));
  frame.contentWindow.dispatchEvent(new Event('resize'));
}
function drawStatus({ w, safe, corner, hole }) {
  const [top, right, , left] = safe, bar = $('#status'), edge = (r) => Math.max(18, r * .6);
  // 孔在角上时,那一头的字让到孔的里侧
  const inTop = hole && hole[1] < top && hole[2] < 90, from = inTop && hole[0] < 60 ? hole[0] + hole[2] + 8 : edge(corner[0]) + left, till = inTop && w - hole[0] - hole[2] < 60 ? w - hole[0] + 8 : edge(corner[1]) + right;
  bar.hidden = top < 14; bar.style.cssText = px({ height: top, padding: `0 ${till}px 0 ${from}px` });
}
function drawNav({ safe, side, low }) {
  const [, right, bottom, left] = safe, bar = $('#nav'), three = nav === 'three', at = three && side && bottom < 40 ? (right >= 40 ? 'right' : 'left') : 'bottom';
  bar.hidden = nav === 'hidden' || (low && !side && !three);
  bar.style.cssText = px(at === 'bottom' ? { left: 0, right: low && !side ? record().hole[2] : 0, bottom: 0, height: three ? Math.max(40, bottom) : Math.min(24, bottom || 16) } : { top: 0, bottom: 0, [at]: 0, width: at === 'right' ? right : left, 'flex-direction': 'column-reverse' });
  bar.innerHTML = three ? [['back', '返回', BACK], ['home', '主屏幕', HOME], ['recent', '最近任务', RECENT]].map(([go, label, d]) => `<button type="button" data-go="${go}" aria-label="${label}"><svg viewBox="0 0 21 21"><path d="${d}"/></svg></button>`).join('') : '<b></b>';
}
function caption(d, s) {
  const round = (n) => Math.round(n), c = s.corner.map(round), [t, r, b, l] = s.safe.map(round);
  $('#name').textContent = `${/典型/.test(phone.brand) ? phone.name : phone.id}${d.screen ? ` ${d.screen}` : ''}`; $('#name').title = phone.id;
  $('#spec').textContent = `${round(s.w)}×${round(s.h)}，圆角 ${c.every((v) => v === c[0]) ? c[0] : c.join(' ')}，系统占上 ${t} 下 ${b}${l || r ? ` 左 ${l} 右 ${r}` : ''}。${s.source}，显示 ${round(k * 100)}%`;
}
/**
 * 转屏、合上展开时的过渡:浏览器拍下旧画面(View Transition),机身转过去,画面一直朝上,旧的淡出、新的淡入。
 * 应用只换一次尺寸,和真机一样。机身、画面、折痕、挖孔各是一层,都绕手机的中心转;控件不参与。
 */
const moving = document.head.appendChild(make('style'));
const EASE = [.35, 0, .15, 1];
let latest = 0;
function change(spin = 0) {
  if (still.matches || !document.startViewTransition) { draw(); return; }
  const mine = ++latest, root = document.documentElement, was = slot.getBoundingClientRect(), wasK = k;
  root.classList.add('moving');
  const shift = document.startViewTransition(() => { draw(); moving.textContent = moves(was, wasK, spin); });
  shift.ready.catch(() => {}); // 又转了一次,前一次就不演了
  shift.finished.finally(() => { if (mine === latest) { root.classList.remove('moving'); moving.textContent = ''; } });
}
function moves(was, wasK, spin) {
  const is = slot.getBoundingClientRect(), a = area.getBoundingClientRect(), cx = is.left + is.width / 2, cy = is.top + is.height / 2, d = doc(), oldW = was.width - RIM * 2 * wasK, oldH = was.height - RIM * 2 * wasK;
  // 转之前的机身,放在新的朝向里看有多宽多高
  const [w0, h0] = spin % 2 ? [was.height, was.width] : [was.width, was.height], round = now.corner.map((c) => `${c * k}px`).join(' ');
  const box = (w, h) => `left:${cx - w / 2}px;top:${cy - h / 2}px;width:${w}px;height:${h}px`;
  const layer = (name, rim) => `@keyframes ${name}{from{${box(w0 - rim * wasK, h0 - rim * wasK)};rotate:${spin * 90}deg}to{${box(is.width - rim * k, is.height - rim * k)};rotate:0deg}}`;
  const hole = $('#hole').getBoundingClientRect(), size = (w, h) => `width:${w}px;height:${h}px`;
  // 斜着的手机比正着的占地方:放不下的那几步缩小一点。时间和进度按 EASE 那条曲线对上
  const [x1, y1, x2, y2] = EASE, along = (p, q, u) => 3 * p * u * (1 - u) ** 2 + 3 * q * u * u * (1 - u) + u ** 3, mix = (from, to, p) => from + (to - from) * p;
  const fits = Array.from({ length: 21 }, (_, i) => {
    const p = along(y1, y2, i / 20), t = Math.abs(spin) * (1 - p) * Math.PI / 2, w = mix(w0, is.width, p), h = mix(h0, is.height, p), sin = Math.abs(Math.sin(t)), cos = Math.abs(Math.cos(t));
    return `${along(x1, x2, i / 20) * 100}%{scale:${full ? 1 : Math.min(1, (a.width - 20) / (w * cos + h * sin), (a.height - 20) / (w * sin + h * cos))}}`;
  }).join('');
  const wall = d?.body && getComputedStyle(d.documentElement).getPropertyValue('--view').trim();
  return `::view-transition{--ease:cubic-bezier(${EASE}); transform-origin:${cx}px ${cy}px${full ? `; clip-path:inset(${a.top}px ${innerWidth - a.right}px ${innerHeight - a.bottom}px ${a.left}px)` : ''}}
@keyframes fits{${fits}}
${layer('body', 0)}${layer('glass', RIM * 2)}
@keyframes upright{from{rotate:${spin * -90}deg}}
@keyframes hole{from{rotate:${spin * 90}deg;scale:${spin ? w0 / is.width : 1};opacity:${spin ? 1 : 0}}}
@keyframes was{to{scale:${k / wasK}}} @keyframes is{from{scale:${wasK / k}}}
::view-transition-group(page), ::view-transition-group(creases){border-radius:${round}}
::view-transition-group(page){background:${asleep ? '#000' : home ? '#748CAB' : wall || '#fff'}}
::view-transition-old(page){${size(oldW, oldH)}} ::view-transition-new(page){${size(now.w * k, now.h * k)}}
${spin ? '' : '::view-transition-new(creases){animation:in .46s both}\n'}::view-transition-group(hole){left:${hole.left}px;top:${hole.top}px;${size(hole.width, hole.height)};transform-origin:${cx - hole.left}px ${cy - hole.top}px}`;
}
function rotate(to) { if (to === turn) return; const by = ((to - turn + 6) % 4) - 2; turn = to; keep.set('turn', to); change(by); }
function fold() { open = !open; keep.set('open', open ? '1' : ''); change(); }
function take(p) { if (p === phone) return; phone = p; keep.set('phone', p.id); draw(); }

/* ---------- 键盘 ---------- */
const WRITES = 'textarea:not([readonly]), input:not([readonly]):not([type="file"]):not([type="checkbox"]):not([type="range"])';
const field = () => { const n = doc()?.activeElement; return n?.matches?.(WRITES) ? n : null; };
const keys = createKeys({ el: keysEl, field, hide: () => type(false) });
function type(on) {
  if (on === typing || (on && !field())) return;
  typing = on; if (on) keys.open();
  draw();
  if (on && !still.matches) keysEl.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' });
}

/* ---------- 离开和回来 ---------- */
/** 页面以为自己不在前台。 */
function away(on) {
  const d = doc(); if (!d || d.hidden === on) return;
  Object.defineProperty(d, 'hidden', { configurable: true, value: on }); Object.defineProperty(d, 'visibilityState', { configurable: true, value: on ? 'hidden' : 'visible' });
  d.dispatchEvent(new Event('visibilitychange'));
}
/** 允许了悬浮,Coo 就留在主屏幕上。 */
function goHome() {
  if (asleep || home || floating() || !app()) return;
  field()?.blur(); type(false);
  if (app().store.get().floating) app().setFloating(true); else { home = true; away(true); }
  leaving();
}
function openApp() { if (asleep) sleep(false); if (floating()) app().setFloating(false); if (home) { home = false; away(false); } leaving(); }
function leaving() { screen.classList.toggle('gone', home); tint(); mark(); }
function goBack() { if (asleep || home || floating()) return; if (typing) { type(false); return; } if (!app()?.back()) goHome(); }
function sleep(on) { asleep = on; $('#dark').hidden = !on; if (on) type(false); away(on || home); draw(); }
function tint() {
  const night = doc()?.documentElement?.dataset.theme === 'dark', out = home || floating();
  screen.classList.toggle('light', !typing && out || night); screen.classList.toggle('night', night);
}
const COO = '<svg viewBox="22 22 64 64"><path d="M66.5 38.5A20 20 0 1 0 66.5 66.5" fill="none" stroke="#1B1724" stroke-width="9"/><path d="M46.8 70v7.5M58.4 70v7.5" stroke="#1B1724" stroke-width="7"/><g fill="none" stroke="#00A870" stroke-width="3.2"><ellipse cx="53.4" cy="51.5" rx="4" ry="4.6"/><ellipse cx="64.6" cy="51.5" rx="4" ry="4.6"/></g></svg>';
const LINE = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
$('#home').innerHTML = `<div><time></time><p></p></div><span></span><div class="icons">${[['电话', '#2EA65A', LINE('M6 4h3l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z')], ['信息', '#2F7CF6', LINE('M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z')], ['相机', '#5A6168', LINE('M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 10a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z')], ['CooLink', '#fff', COO]].map(([name, bg, icon]) => `<button type="button"${bg === '#fff' ? ' class="coo" data-coo' : ''}><i style="background:${bg}">${icon}</i>${name}</button>`).join('')}</div>`;
$('#home').addEventListener('click', (e) => { if (e.target.closest('[data-coo]')) openApp(); });
$('#status').innerHTML = '<b></b><span><svg viewBox="0 0 17 12" width="17" height="12"><path d="M0 8h3v4H0zM4.7 5.5h3V12h-3zM9.4 2.8h3V12h-3zM14 0h3v12h-3z"/></svg><svg viewBox="0 0 16 12" width="16" height="12"><path d="M8 12 5.4 8.9a4 4 0 0 1 5.2 0zM3.9 7.2 2.2 5.1a9 9 0 0 1 11.6 0l-1.7 2.1a6.3 6.3 0 0 0-8.2 0zM1 3.6-.2 2.1a13 13 0 0 1 16.4 0L15 3.6a11 11 0 0 0-14 0z"/></svg><svg viewBox="0 0 26 12" width="26" height="12"><rect x=".6" y=".6" width="22" height="10.8" rx="3" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".5"/><rect x="2.3" y="2.3" width="14" height="7.4" rx="1.6"/><path d="M24 4v4c1 0 1.7-1 1.7-2S25 4 24 4z" opacity=".5"/></svg></span>';
const tick = () => { const t = new Date(), at = t.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }); $('#status b').textContent = $('#home time').textContent = at; $('#home p').textContent = t.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }); };
tick(); setInterval(tick, 5000);

/* ---------- 系统手势:两边往里滑是返回,底下往上滑是回主屏幕 ---------- */
for (const edge of document.querySelectorAll('.edge')) {
  const { side } = edge.dataset, arrow = $('#arrow'); let from = null;
  const far = (e) => (side === 'left' ? e.clientX - from.x : side === 'right' ? from.x - e.clientX : from.y - e.clientY) / k;
  edge.addEventListener('mousedown', (e) => e.preventDefault());
  edge.addEventListener('pointerdown', (e) => { edge.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY }; });
  edge.addEventListener('pointermove', (e) => {
    if (!from || side === 'bottom') return;
    const d = Math.max(0, Math.min(40, far(e) / 2));
    arrow.style.cssText = px({ top: (e.clientY - screen.getBoundingClientRect().top) / k, [side]: d - 32, opacity: String(Math.min(1, d / 16)), transform: side === 'right' ? 'scaleX(-1)' : 'none' });
  });
  const end = (e) => {
    if (!from) return;
    const d = far(e), tap = Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8; from = null; arrow.style.opacity = 0;
    if (e.type === 'pointercancel') return;
    if (tap) {
      // 只是点一下的,还给底下的东西
      const r = frame.getBoundingClientRect(), n = home || typing && side === 'bottom' ? null : doc()?.elementFromPoint((e.clientX - r.left) / k, (e.clientY - r.top) / k);
      if (side === 'bottom' && nav === 'gesture') goHome(); else n?.closest('button, a, input, textarea')?.click();
    } else if (d > 36) (side === 'bottom' ? goHome : goBack)();
  };
  edge.addEventListener('pointerup', end); edge.addEventListener('pointercancel', end);
}
$('#nav').addEventListener('mousedown', (e) => e.preventDefault());
$('#nav').addEventListener('click', (e) => { const go = e.target.closest('button')?.dataset.go; if (go === 'back') goBack(); else if (go) goHome(); });
$('.power').addEventListener('click', () => sleep(!asleep)); $('#dark').addEventListener('click', () => sleep(false));

/* ---------- 工具条 ---------- */
const TOOLS = [
  ['旋转', 'M5 9a8 8 0 0 1 14-1M19 3.5V8h-4.5M19 15a8 8 0 0 1-14 1M5 20.5V16h4.5', () => rotate(turn ? 0 : 1), () => ({ on: turn % 2 === 1 })],
  ['展开', 'M12 4v16M4 6l8-2 8 2v12l-8 2-8-2z', fold, () => ({ off: phone.screens.length < 2, name: open && phone.screens.length > 1 ? '合上' : '展开' })],
  ['返回', 'M14.5 5.5 8 12l6.5 6.5', goBack, () => ({ off: asleep || home || floating() })],
  ['主屏幕', 'M4.5 11 12 4.5 19.5 11M6.5 9.5V19h11V9.5', () => (home || floating() ? openApp() : goHome()), () => ({ off: asleep, name: home || floating() ? '回应用' : '主屏幕' })],
  ['键盘', 'M3.5 7h17v10h-17zM7 10.2h.01M10.3 10.2h.01M13.7 10.2h.01M17 10.2h.01M8.5 13.8h7', () => { if (typing) { type(false); return; } openApp(); if (!field()) { app().open('talk'); doc().getElementById('text').focus(); } frame.contentWindow.focus(); type(true); }, () => ({ on: typing, off: asleep })],
  ['锁屏', 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z', () => sleep(!asleep), () => ({ on: asleep, name: asleep ? '亮屏' : '锁屏' })],
  ['重开', 'M12 4v7M7.5 6.5a7.5 7.5 0 1 0 9 0', () => { keep.set('scene', ''); if (asleep) sleep(false); frame.contentWindow.location.reload(); }, () => ({})],
  ['原大', 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', () => { full = !full; keep.set('full', full ? '1' : ''); draw(); }, () => ({ on: full })],
  ['只看手机', 'M4 5h16v14H4zM14.5 5v14', () => { document.body.classList.toggle('alone'); keep.set('alone', document.body.classList.contains('alone') ? '1' : ''); }, () => ({ on: document.body.classList.contains('alone') })],
].map(([name, d, go, state]) => {
  const b = make('button', { type: 'button', innerHTML: `<svg viewBox="0 0 24 24"><path d="${d}"/></svg><span>${name}</span>` });
  b.addEventListener('mousedown', (e) => e.preventDefault()); b.addEventListener('click', () => { go(); mark(); });
  $('#tools').append(b);
  return () => { const s = state(); b.disabled = !!s.off; b.lastChild.textContent = s.name ?? name; if ('on' in s) b.setAttribute('aria-pressed', String(s.on)); };
});
document.body.classList.toggle('alone', keep.get('alone') === '1');

/* ---------- 系统 ---------- */
const PICKS = [
  // 手机倒过来拿,系统还是按竖着显示,所以没有「倒」
  ['拿法', { 0: '竖', 1: '左横', 3: '右横' }, () => turn, (v) => rotate(Number(v))],
  ['导航', NAV, () => nav, (v) => { nav = v; keep.set('nav', v); draw(); }],
  ['外观', { light: '日间', dark: '夜间' }, () => app()?.store.get().theme, (v) => app()?.apply({ theme: v })],
  ['系统字号', { .85: '85%', 1: '100%', 1.3: '130%', 2: '200%' }, () => text, (v) => { text = Number(v); keep.set('text', v); app()?.sizeText(text); }],
].map(([name, list, value, go]) => {
  const row = make('div', { className: 'pick', innerHTML: `<span>${name}</span><div role="group" aria-label="${name}"></div>` });
  // 键名像整数的会被排到前面,字号的次序另写
  const order = name === '系统字号' ? ['0.85', '1', '1.3', '2'] : Object.keys(list);
  for (const v of order) { const b = make('button', { type: 'button', textContent: list[v] }); b.dataset.v = v; b.addEventListener('click', () => { go(v); mark(); }); row.lastChild.append(b); }
  $('#system').append(row);
  return () => { for (const b of row.lastChild.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(value()))); };
});
function mark() { for (const f of [...TOOLS, ...PICKS]) f(); }

/* ---------- 机型 ---------- */
const list = $('#list'), rows = new Map();
const ALIAS = { Xiaomi: '小米 红米 redmi', OnePlus: '一加', Realme: '真我', Nubia: '努比亚 红魔', Lenovo: '联想', Meizu: '魅族', ZTE: '中兴', Samsung: '三星', Google: '谷歌', OPPO: '欧珀' };
for (const p of phones) {
  const d = p.screens.at(-1), el = make('div', { innerHTML: `<span></span><span>${p.screens.length > 1 ? '折叠 ' : ''}${Math.round(d.w)}×${Math.round(d.h)}</span>` });
  el.firstChild.textContent = p.name; el.setAttribute('role', 'option'); el.title = p.name; el.addEventListener('click', () => { take(p); chosen(); });
  rows.set(p, { el, words: `${p.id} ${ALIAS[p.brand] ?? ''} ${p.screens.length > 1 ? '折叠 fold' : ''}`.toLowerCase() });
}
let shown = [];
function search() {
  const words = $('#find').value.toLowerCase().split(/\s+/).filter(Boolean); let brand = '';
  shown = phones.filter((p) => words.every((w) => rows.get(p).words.includes(w)));
  list.replaceChildren(...shown.flatMap((p) => { const head = p.brand === brand ? [] : [make('h3', { textContent: brand = p.brand })]; return [...head, rows.get(p).el]; }), ...(shown.length ? [] : [make('p', { textContent: '没有这台。' })]));
}
function chosen(scroll = false) {
  for (const [p, { el }] of rows) el.setAttribute('aria-selected', String(p === phone));
  const { el } = rows.get(phone); if (!el.isConnected) return;
  const a = el.offsetTop - list.offsetTop; if (scroll || a < list.scrollTop + 28 || a > list.scrollTop + list.clientHeight - 32) list.scrollTop = a - list.clientHeight / 2;
}
$('#find').addEventListener('input', () => { search(); chosen(); });
// 上下键一台一台换,在搜索框里也行
$('#panel').addEventListener('keydown', (e) => {
  if (!e.target.closest('#find, #list') || !['ArrowDown', 'ArrowUp'].includes(e.key) || !shown.length) return;
  e.preventDefault(); const i = shown.indexOf(phone), by = e.key === 'ArrowDown' ? 1 : -1;
  take(shown[i < 0 ? 0 : (i + by + shown.length) % shown.length]); chosen();
});

/* ---------- 场景 ---------- */
// 每点一次换一样的,结果本来就存着,重新装载时不重放
const STEPS = ['换个配色'], scenes = new Map();
function play(name) { const a = app(); if (!a) return; openApp(); type(false); keep.set('scene', STEPS.includes(name) ? '' : name); scenes.get(name).go(a); for (const [n, { b }] of scenes) b.setAttribute('aria-pressed', String(n === name)); }
for (const [title, items] of Object.entries(window.COOLINK_SCENES)) {
  const box = make('div', { className: 'scenes' });
  for (const [name, go] of Object.entries(items)) { const b = make('button', { type: 'button', textContent: name }); b.addEventListener('click', () => play(name)); scenes.set(name, { go, b }); box.append(b); }
  $('#scenes').append(make('h2', { textContent: title }), box);
}

/* ---------- 手机画面装载好以后 ---------- */
let watch;
async function loaded() {
  const w = frame.contentWindow, d = frame.contentDocument;
  if (home) { home = false; leaving(); }
  if (typing) type(false);
  while (!w.coolink) { await new Promise((r) => setTimeout(r, 50)); if (frame.contentDocument !== d) return; }
  // 悬浮时底下是这里的主屏幕,不是页面自己画的那张替身
  d.head.append(Object.assign(d.createElement('style'), { textContent: '#other{display:none !important} html:has(> body.floating), body.floating{background:none !important}' }));
  asFinger(w);
  d.addEventListener('focusin', () => type(true));
  d.addEventListener('focusout', () => setTimeout(() => { if (!field()) type(false); }));
  d.addEventListener('click', (e) => {
    if (e.target.closest?.(WRITES)) type(true);
    if (!floating() || e.target.closest('button, .bubble, #banner')) return;
    const r = frame.getBoundingClientRect(), i = $('#home [data-coo]').getBoundingClientRect(), x = r.left + e.clientX * k, y = r.top + e.clientY * k;
    if (x > i.left && x < i.right && y > i.top && y < i.bottom) openApp();
  });
  watch?.disconnect(); watch = new MutationObserver(() => { tint(); mark(); });
  watch.observe(d.documentElement, { attributeFilter: ['data-theme'] }); watch.observe(d.body, { attributeFilter: ['class'] });
  w.coolink.sizeText(text); draw();
  const again = keep.get('scene');
  // 等开场那句「你来啦」说出口,场景才清得掉它
  if (scenes.has(again)) setTimeout(() => { if (frame.contentDocument === d) play(again); }, 1000);
}
frame.addEventListener('load', loaded);
search(); draw(); chosen(true);
new ResizeObserver(draw).observe(area);
if (doc()?.readyState === 'complete' && frame.contentWindow.location.href !== 'about:blank') void loaded();

/* ---------- 热更新 ---------- */
function restyle() {
  const old = doc().querySelector('link[href^="/app/style.css"]'), next = old.cloneNode();
  next.href = `/app/style.css?${Date.now()}`;
  next.onload = () => { old.remove(); frame.contentWindow.dispatchEvent(new Event('resize')); };
  old.after(next);
}
let lost = false;
const changes = new EventSource('/preview/changes');
changes.onerror = () => { lost = true; };
// 开发服务重启过,中间改了什么不知道
changes.onopen = () => { if (lost) location.reload(); };
changes.onmessage = ({ data }) => {
  const files = JSON.parse(data);
  if (files.some((f) => f.startsWith('preview/'))) location.reload();
  else if (files.every((f) => f === 'app/style.css')) restyle();
  else frame.contentWindow.location.reload();
};
