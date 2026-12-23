/** Puts the screen together: Coo on the panel's edge, what is said over it, the input bar, the tabs and their pages. docs/design.md says why each stands where it does. */
import { COO_CSS, normalizeSkin, skinCss } from '/web/coo/coo.js';
import { accentColors, bubbleCss } from '/web/stage.js';
import { createSfx } from '/web/sound.js';
import { watchMotion } from '/web/motion-level.js';
import { ICONS } from '/web/ui.js';
import { createStage } from './stage.js';
import { createTalk, esc } from './talk.js';
import { createPanel } from './panel.js';
import { createChat } from './chat.js';
import { createDress } from './dress.js';
import { createConnect, createSettings } from './settings.js';
import { createButtons } from './buttons.js';
import { canScan, scan } from './scan.js';
import { connectShell } from './shell.js';
import { createVoice } from './voice.js';
import { createFloat } from './float.js';
import { createHome } from './home.js';
import { paintSea } from './sea.js';
import { T as S } from './text.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const icons = {
  ...ICONS, star: ICONS.addLook,
  cross: line('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'), back: line('<path d="M14.5 5.5 8 12l6.5 6.5"/>'), next: line('<path d="M9.5 6l6 6-6 6"/>'),
  coo: line('<path d="M17.6 7.6a7.6 7.6 0 1 0 0 8.8"/><circle cx="10.6" cy="11.4" r="1.5"/><circle cx="15.4" cy="11.4" r="1.5"/>'), stop: line('<rect x="7.5" y="7.5" width="9" height="9" rx="1.8" fill="currentColor"/>'),
  image: line('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 4.8-4.2 3.2 2.6 3-2.8 4 3.6"/>'),
  desk: line('<rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16.5V20"/>'),
  tap: line('<path d="M9.2 12.5V5.8a1.7 1.7 0 0 1 3.4 0v4.9l4.4 1a2 2 0 0 1 1.5 2.3l-.8 4.3a2.6 2.6 0 0 1-2.6 2.2h-3.3a3 3 0 0 1-2.3-1.1l-3.4-4.200a1.500 1.500 0 0 1 2.200-2z"/>'),
};

/* ---------- what this phone remembers ---------- */
const KEY = 'coolink.v2';
/** Without a computer, a phone or a Core: the preview's script answers (mock.js). */
const scripted = window.COOLINK_STATIC || new URLSearchParams(location.search).has('mock');
// notifications wait for a yes (home.js)
const defaults = { skin: normalizeSkin(null), schemes: {}, looks: [], scale: 1, theme: 'light', sound: true, roam: 'calm', floating: false, notify: !!scripted, vibrate: true, font: 1, user: '', wake: 'poke', cua: false, cuaConfirmed: false, hasCua: true, paused: false };
let saved = { ...defaults };
try { saved = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* first run, or storage refused */ }
const store = { get: () => saved, set(p) { saved = { ...saved, ...p }; try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* kept for this run */ } } };

/* ---------- the pieces ---------- */
/** The app's shell, when there is one (docs/android.md). */
const native = scripted ? null : await connectShell();
const mock = scripted ? await import('./mock.js') : null;
/** Coo is seen on this phone, in the app or over another. */
const front = () => document.visibilityState === 'visible';
/** The figure Coo wears here, for its prompt: the pack's own words and what is picked of its axes. */
const figure = () => {
  const p = stage.packs.find((x) => x.id === saved.skin.figure) ?? stage.packs[0];
  return p ? { name: p.name, about: p.about ?? {}, vocab: p.vocab, picks: dress.picked() } : null;
};
const link = mock ? mock.createMockLink()
  : (await import('./link.js')).createLink({ phone: { figure, front, notifies: () => saved.notify && !!native }, native, keep: { get: () => JSON.parse(localStorage.getItem('coolink.pair') ?? 'null'), set: (v) => localStorage.setItem('coolink.pair', JSON.stringify(v)) } });
const sfx = createSfx({ storageKey: 'coolink.sound' });
document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
watchMotion(window);
const styles = ['coo', 'skin', 'accent', 'bubble'].map(() => document.head.appendChild(document.createElement('style')));
styles[0].textContent = COO_CSS;

const composer = $('#composer'), text = $('#text');
let floating = false, asking = false;
/** The window's height above the keyboard. */
const screenH = () => window.visualViewport?.height ?? innerHeight;
/** Coo's floor: the panel's edge, or near the bottom of the screen over another app. */
const floorY = () => (floating ? screenH() - Math.max(26, safeBottom + 6) : panel.y);
/** The system's gesture bar at the bottom of the screen. */
let safeBottom = 0;
addEventListener('resize', () => { safeBottom = parseFloat(getComputedStyle(root).getPropertyValue('--safe-bottom')) || 0; });
/** Nothing of Coo's goes higher than this: under the system's status bar, whose height the bar at the top is padded by. */
let topY = 34;
new ResizeObserver(() => { topY = Math.max(34, $('#top').offsetHeight); }).observe($('#top'));

const panel = createPanel({ el: $('#panel'), grab: $('.grab'), pages: $('#pages'), foot: [$('#answers'), composer, $('#nav')], onChange: pageChanged });
const stage = createStage({
  el: $('#stage'), layer: $('#figureLayer'), hitArea: $('#wall'), theme: () => saved.theme,
  onEvent: bodyEvent,
  onSound: (name, kind, ...a) => sfx.play(name, kind, ...a),
  onFrame(dt) { panel.step(dt); stage.setFloor(floorY(), floorY() - topY); talk.step(dt); buttons.place(floorY(), topY); if (floating && !scripted) overlay.step(performance.now()); },
  onNear: (how) => { if (how === 'hold' || floating) buttons.open(); },
  onFailed: (pack, err) => { console.error(err); if (pack?.id !== 'coo') { wearSkin({ ...saved.skin, figure: 'coo' }); sheet({ title: S.importFailed, text: String(err?.message ?? err) }); } },
});
const talk = createTalk({
  bubble: $('#bubble'), said: $('#said'), answers: $('#answers'), stage, sfx, icons, top: () => topY + 4, over: () => floating, openApp: () => native?.openApp(),
  onAsking(it) { asking = !!it?.own; placeholder(); },
});
const buttons = createButtons({ left: $('#toolsL'), right: $('#toolsR'), glow: $('#glow'), stage, sfx, icons, store, change, floating: () => floating, openApp: () => (native ? native.openApp() : setFloating(false)), putAway: () => (native ? native.putAway() : setFloating(false)) });
const overlay = createFloat({ stage, floor: floorY, parts: ['#bubble', '#said', '#toolsL', '#toolsR'].map($), frame: (r) => native?.frame(r) });
const voice = createVoice({ button: $('#btnMain'), bar: $('#listen'), stage, talk, sfx, icons, buzz, typed, submit, send, ready: () => link.state.phase === 'connected', working: () => working, ears: mock?.createMockEars() ?? native?.ears ?? { start: async () => 'none', enough() {}, drop() {} }, trouble: (why) => talk.say([{ text: why === 'none' ? S.noEars : why === 'denied' ? S.micDenied : S.notHeard, actions: ['shake'] }]), onChange: placeholder });
const home = createHome({ link, stage, talk, sfx, chat: { fill: (x) => chat.fill(x) }, open, mayAskNotify: () => !!native && !saved.notify, wantNotify: (on) => change({ notify: on }), scan: canScan && !window.COOLINK_STATIC ? () => scan(icons) : null });
const chat = createChat({ icons, onAnswer: (m, a) => { settleAsk(m, a); talk.clear(); } });
const dress = createDress({ stage, icons, store, wearSkin, sheet, savePack: window.COOLINK_STATIC ? null : savePack, removePack });
const connect = createConnect({ icons, link, pairWith: home.pairWith, back: () => open('settings'), scanned: canScan && !window.COOLINK_STATIC ? home.scanned : null });
const settings = createSettings({ icons, store, link, apply: change, open, can: { notify: scripted || !!native }, version: native?.version ?? '' });
$('#pages').append(chat.el, dress.el, settings.el, connect.el);
$('#btnImage').innerHTML = icons.image;

/* ---------- the tabs; pressing the one that is on does what it does in any app: back to its beginning ---------- */
const TABS = { talk: icons.coo, chat: icons.chat, dress: icons.shirt, settings: icons.settings };
$('#nav').append(...Object.entries(TABS).map(([page, icon]) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', innerHTML: `${icon}<span>${S.nav[page]}</span>` });
  b.dataset.page = page;
  b.addEventListener('click', () => {
    if (panel.page !== page) { open(page); return; }
    if (page === 'talk') { stage.walk(.5); stage.do('wave'); } else ({ chat: chat.end, dress: dress.top, settings: settings.top })[page]();
  });
  return b;
}));

/* ---------- the screen ---------- */
const fitScreen = () => panel.setHeight(screenH());
let seenH = screenH();
window.visualViewport?.addEventListener('resize', () => {
  // Android's back key puts the keyboard away and leaves the field focused
  const h = screenH();
  if (h - seenH > 120) text.blur();
  seenH = h;
  fitScreen();
});
addEventListener('resize', () => { fitScreen(); if ($('#sea').__w !== innerWidth || innerHeight > ($('#sea').__h ?? 0)) drawSea(); });
function drawSea() { $('#sea').__w = innerWidth; paintSea($('#sea'), saved.theme === 'dark'); }
function open(page) { if (floating && native) native.openApp(); text.blur(); panel.show(page); }
/** Android's back: puts away the topmost thing; false when there is nothing left to put away. */
function back() {
  const dialog = document.querySelector('.ask-sheet'), camera = document.querySelector('.camera .p-back');
  if (camera) camera.click();
  else if (dialog) dialog.remove();
  else if (buttons.out) buttons.close();
  else if (document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea')) document.activeElement.blur();
  else if (voice.open) voice.listen(false);
  else if (panel.page === 'connect') open('settings');
  else if (panel.page !== 'talk') open('talk');
  else return false;
  return true;
}
function pageChanged(page) {
  document.body.dataset.page = page;
  for (const b of $('#nav').children) { if (b.dataset.page === (page === 'connect' ? 'settings' : page)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  talk.setQuiet(page === 'chat');
  if (page !== 'talk') talk.fadeSaid(0);
  buttons.close();
  if (page === 'chat') chat.shown();
  if (page === 'dress') dress.draw();
  if (page === 'settings') settings.draw();
  if (page === 'connect') void connect.shown();
}
// the keyboard takes the tabs' place
document.addEventListener('focusin', (e) => { if (e.target.matches('textarea, input.text, .code input')) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => document.body.classList.remove('typing'));
$('#btnLink').addEventListener('click', () => { if (saved.paused) change({ paused: false }); else open('connect'); });
// a tap away from Coo puts away its buttons, the keyboard or the page, whichever is out
let wallDown = null;
$('#wall').addEventListener('contextmenu', (e) => e.preventDefault());
$('#wall').addEventListener('pointerdown', (e) => { wallDown = { x: e.clientX, y: e.clientY, at: performance.now() }; });
$('#wall').addEventListener('click', (e) => {
  if (!wallDown || Math.hypot(e.clientX - wallDown.x, e.clientY - wallDown.y) > 10) return;
  // the finger that brought the buttons out is only being lifted
  if (buttons.openedAt > wallDown.at) return;
  if (buttons.out) { buttons.close(); return; }
  if (floating) return;
  if (document.activeElement === text) text.blur(); else if (panel.page !== 'talk') panel.show('talk');
});

/* ---------- the look ---------- */
function paintLook() {
  const s = saved.skin, pack = stage.pack;
  styles[1].textContent = skinCss(normalizeSkin(s));
  const a = accentColors(pack, s);
  styles[2].textContent = a ? `html:root{--skin-eye:${a.light}}html:root[data-theme="dark"]{--skin-eye:${a.dark}}` : '';
  styles[3].textContent = bubbleCss(pack, s);
}
function wearSkin(s) {
  const dressed = s.figure === saved.skin.figure;
  store.set({ skin: s, schemes: { ...saved.schemes, [s.figure]: s.scheme } });
  paintLook();
  void stage.wear(s).then(paintLook);
  if (dressed) { clearTimeout(dressTimer); dressTimer = setTimeout(() => link.figure(false), 4000); }
}
/** Trying things on is one change of dress, told when it settles. */
let dressTimer = 0;
function apply(p) {
  store.set(p);
  if (p.theme) { native?.bars(p.theme === 'dark'); root.dataset.theme = p.theme; stage.set({ theme: p.theme }); drawSea(); }
  if ('sound' in p) sfx.set(p.sound);
  if (p.roam) stage.set({ roam: p.roam });
  if (p.font) root.style.setProperty('--bubble-font', 1.06 * p.font);
  if ('paused' in p) { stage.set({ still: p.paused }); drawLink(); if (panel.page === 'settings') settings.draw(); }
}
/** Coo stays connected after the person leaves only where it may tell them something. */
function stay() { native?.stay((saved.notify || saved.floating) && link.paired, link.state.computer?.name); native?.float(saved.floating); }
async function allowNotify() {
  const ok = await native.allowNotify();
  apply({ notify: ok }); stay();
  if (panel.page === 'settings') settings.draw();
  if (!ok) sheet({ title: S.notify, text: S.notifyDenied });
}
/** A setting the person just changed: applied, and shown by Coo at once. */
function change(p) {
  if (p.notify && native) { void allowNotify(); return; }
  if (p.floating && native) { void allowFloat(); return; }
  if ('paused' in p) void link.pause(p.paused).catch(failed);
  if ('user' in p || 'wake' in p || 'cua' in p) void link.change(p).catch(failed);
  apply(p);
  if ('notify' in p || 'floating' in p) stay();
  if (p.roam) {
    stage.hush();
    if (p.roam === 'off') stage.do('nod');
    else if (p.roam === 'calm') stage.walk(.38);
    else { stage.walk(.8, true); setTimeout(() => { if (saved.roam === 'free') stage.walk(.25, true); }, 1500); }
  }
  if (p.font && !talk.open?.sample) talk.say([{ text: S.fontSample }], null, true);
  if (p.sound || p.vibrate) stage.do('happy');
  if (p.vibrate) buzz(20);
}

/* ---------- the computer: named only when something is up with it ---------- */
function drawLink() {
  const { phase } = link.state, chip = $('#btnLink'), paused = saved.paused && phase === 'connected';
  chip.hidden = phase === 'connected' && !paused;
  chip.className = paused ? 'paused' : '';
  chip.textContent = paused ? S.paused : phase === 'connecting' ? S.connecting : S.connectComputer;
  if (phase === 'connecting') chip.prepend(Object.assign(document.createElement('span'), { className: 'spin' }));
}
link.on('state', ({ phase }) => {
  drawLink();
  if (panel.page === 'settings') settings.draw();
  if (panel.page === 'connect') connect.draw();
  // away from the computer Coo sleeps where it stands
  if (phase === 'offline') { voice.listen(false); talk.clear(); stage.hush(); stage.do('sleep'); stage.set({ thinking: false }); }
  if (phase === 'connected') { stay(); stage.do('stand', 'happy'); home.connected(); void fillChat(); }
});
link.on('paused', (on) => apply({ paused: on }));
link.on('settings', (p) => { store.set(p); if (panel.page === 'settings') settings.draw(); });
link.on('act', (actions) => stage.do(...actions));
link.on('pair', (computer) => home.pairWith(computer));
link.on('unpaired', () => { stay(); chat.fill([]); open('talk'); home.find(S.removed); });
link.on('problem', (words) => { if (words && !floating) sheet({ title: S.offline, text: words }); });
const failed = (err) => { console.error(err); link.refresh(); };
async function fillChat() { try { chat.fill(await link.history()); } catch (err) { failed(err); } }
// what is said to Coo on the computer meanwhile
setInterval(async () => { if (panel.page === 'chat' && link.state.phase === 'connected' && front()) try { for (const m of await link.news()) chat.add(m); } catch { /* the next look gets it */ } }, 4000);
document.addEventListener('visibilitychange', () => { link.presence(front()); if (document.hidden) voice.listen(false); });
/** With the app away, what Coo says goes to the phone's notifications. */
const away = (d) => { if (native && saved.notify && document.hidden) native.notify(d); };
native?.on('floating', (on) => { setFloating(on); link.presence(front()); });
native?.on('answered', ({ askId, index, text: words }) => {
  const m = askId && asked?.askId === askId && !asked.done ? asked : null;
  if (m) { settleAsk(m, { index, text: words ?? m.options[index] }); talk.uncard(); talk.unask(); } else if (words) deliver(words);
});
let working = false;
link.on('status', (s) => { working = !!s; talk.status(s); stage.set({ thinking: s?.kind === 'think', status: s && s.kind !== 'think' ? s.kind : null }); chat.typing(!!s); });
link.on('say', (beats) => { chat.add({ kind: 'say', beats, ts: Date.now() }); talk.say(beats); away({ text: beats.map((b) => b.text).filter(Boolean).join('\n') }); if (floating) buzz(20); });
link.on('activity', (a) => chat.add({ kind: 'activity', ts: Date.now(), ...a }));
link.on('ask', (a) => {
  const m = asked = { kind: 'ask', ts: Date.now(), ...a };
  chat.add(m); away({ text: a.question, askId: a.askId, options: a.options });
  talk.ask({ question: a.question, options: a.options, actions: a.actions, done: (v) => { if (!m.done) settleAsk(m, v); } });
});
/** The question that stands. */
let asked = null;
function settleAsk(m, a) {
  m.done = true;
  m.settle?.(a);
  link.answer(m, a);
  if (!a) return;
  said(a.text); chat.add({ kind: 'user', ts: Date.now(), text: a.text });
}

/* ---------- saying something ---------- */
/** Pictures to go with the next message: their files, and an address to show each at. */
let pictures = [];
function said(t, { mic = false, note = '' } = {}) {
  if (panel.page === 'chat') return;
  talk.said(`${mic ? `<span class="said-mark">${icons.mic}</span>` : ''}<span class="b-text">${esc(t)}</span>${note ? `<span class="b-hint">${note}</span>` : ''}`);
}
function deliver(t, { via = 'chat', images = [] } = {}) {
  chat.add({ kind: 'user', ts: Date.now(), text: t, via, images: images.map((p) => p.url) });
  // while Coo is paused Core keeps what is said and hands it over on resuming
  said(t || S.images(images.length), { mic: via === 'voice', note: saved.paused ? S.heldBack : '' });
  void Promise.all(images.map(async (p) => ({ bytes: new Uint8Array(await p.file.arrayBuffer()), mime: p.file.type, name: p.file.name }))).then((files) => link.send(t, { via, images: files }));
}
/** False when there is no computer to hear it: Coo says so, and what was said stays in the bar. */
function send(t, o) {
  if (link.state.phase !== 'connected') {
    if (t && !text.value) { text.value = t; fitText(); }
    home.lost();
    return false;
  }
  if (talk.open?.kind === 'say') talk.clear();
  if (stage.layout?.mode === 'sleep') stage.do('stand');
  deliver(t, o);
  return true;
}
function submit() {
  const t = text.value.trim();
  if (!t && !pictures.length) return;
  if (asking && t && !pictures.length) { talk.answer(t); text.value = ''; fitText(); text.blur(); return; }
  if (!send(t, { images: pictures })) return;
  text.value = ''; pictures = []; drawPictures(); fitText(); sfx.play('pop', 'ui');
}
function typed() { return !!text.value.trim() || pictures.length > 0; }
function placeholder() { text.placeholder = asking ? S.ownAnswer : S.placeholder; }
function fitText() {
  text.style.height = 'auto'; text.style.height = `${Math.min(118, text.scrollHeight)}px`;
  voice.draw();
}
text.addEventListener('input', fitText);
text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
composer.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
$('#btnImage').addEventListener('click', () => $('#imageFile').click());
$('#imageFile').addEventListener('change', (e) => { pictures = [...pictures, ...[...e.target.files].map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, 4); e.target.value = ''; drawPictures(); fitText(); });
function drawPictures() {
  const box = $('#thumbs');
  box.hidden = !pictures.length;
  box.innerHTML = pictures.map((p, i) => `<span><img src="${p.url}" alt=""><button type="button" data-i="${i}" aria-label="${S.removeImage}">${icons.cross}</button></span>`).join('');
  for (const b of box.querySelectorAll('button')) b.addEventListener('click', () => { pictures.splice(Number(b.dataset.i), 1); drawPictures(); fitText(); });
}

/* ---------- Coo's body ---------- */
let first = true;
function bodyEvent(kind, d) {
  if (kind === 'worn') { if (!first) link.figure(true); if (!first) chat.add({ kind: 'touch', ts: Date.now(), text: S.worn(d.pack.name.zh ?? d.pack.id) }); first = false; paintLook(); sfx.usePack?.(d.pack.base, d.pack.sounds, d.pack.voice); return; }
  if (kind !== 'touch') return;
  if (d.kind === 'grab') { buttons.close(); buzz(10); return; }
  if (d.kind === 'pet') buzz([6, 40, 6]);
  if (d.kind === 'throw' || d.kind === 'crash') buzz(18);
  chat.add({ kind: 'touch', ts: Date.now(), touch: d.kind });
  link.touch(d);
}
function buzz(ms) { if (saved.vibrate) navigator.vibrate?.(ms); }

/* ---------- the app's own questions ---------- */
function sheet({ title, text: words, picture, ok, go, closed, plain }) {
  const back = document.createElement('div');
  back.className = 'ask-sheet';
  back.innerHTML = `<div role="dialog" aria-label="${esc(title)}">${picture ? `<img src="${picture}" alt="">` : ''}<h3>${esc(title)}</h3>${words ? `<p>${esc(words)}</p>` : ''}${plain ? '<span class="spin"></span>' : `<div class="d-row">${go ? `<button type="button" class="d-pill">${S.cancel}</button>` : ''}<button type="button" class="d-pill primary">${ok ?? S.ok}</button></div>`}</div>`;
  const close = () => back.remove();
  if (!plain) {
    const bs = back.querySelectorAll('.d-pill');
    bs[bs.length - 1].addEventListener('click', async () => { close(); await go?.(); });
    if (go) bs[0].addEventListener('click', () => { close(); closed?.(); });
    back.addEventListener('click', (e) => { if (e.target === back) { close(); closed?.(); } });
  }
  document.body.append(back);
  return close;
}
/** Keeps an imported pack: in the app's own files on the phone, in the dev server's memory in a browser. */
async function savePack(m, own) {
  const { id, name, about, thumb = null, entry, export: exp, model = null, axes, presets, vocab, sounds, can, needs, voice: pitch, effects, intrinsicScale, bubble = null } = m;
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const kept = { id, base: `/packs/${id}/`, name, about, thumb, entry, export: exp, model, axes, presets, vocab, sounds, can, needs, voice: pitch, effects, intrinsicScale, bubble, removable: true }, files = own.map(([p, b]) => [p, b64(b)]);
  if (native) await native.savePack(kept, files); else await fetch(`/packs/${id}`, { method: 'POST', body: JSON.stringify({ entry: kept, files: Object.fromEntries(files) }) });
}
async function removePack(id) { if (native) await native.removePack(id); else await fetch(`/packs/${id}`, { method: 'DELETE' }); }

/* ---------- over another app ---------- */
/** Coo is a guest there and smaller than at home. */
const GUEST = .72;
let leftAt = 'talk';
function setFloating(on) {
  if (on === floating) return;
  if (on) { leftAt = panel.page === 'connect' ? 'settings' : panel.page; panel.show('talk'); text.blur(); }
  floating = on;
  document.body.classList.toggle('floating', on); root.classList.toggle('over', on && !scripted);
  buttons.close(); talk.setQuiet(!on && panel.page === 'chat'); talk.moved();
  stage.setSize(saved.scale * (on ? GUEST : 1));
  if (scripted) { talk.clear(); otherApp(on); } else if (!on) { overlay.reset(); panel.show(leftAt); }
}
/** The preview's stand-in for an app under Coo. */
function otherApp(on) {
  if (!$('#other').firstChild) $('#other').innerHTML = `<i class="t"></i>${'<i></i>'.repeat(4)}<i style="width:62%"></i><i class="p"></i>${'<i></i>'.repeat(5)}<i style="width:40%"></i>`;
  $('#other').hidden = !on;
}
/** `floating` turned on: the system has to allow it, on a page of its own settings. */
async function allowFloat() {
  const ok = native.floats || await new Promise((resolve) => sheet({ title: S.floating, text: S.floatAllow, ok: S.floatGo, go: () => resolve(native.allowFloat()), closed: () => resolve(null) }));
  if (ok) native.floats = true;
  apply({ floating: !!ok }); stay();
  if (panel.page === 'settings') settings.draw();
  if (ok === false) sheet({ title: S.floating, text: S.floatDenied });
}
/* ---------- a line that comes while the phone is locked (the preview's stand-in) ---------- */
function notify(words) {
  const b = $('#banner');
  b.innerHTML = `<span class="face">${dress.face()}</span><div><b>Coo</b><p>${esc(words)}</p></div><time>现在</time>`;
  b.hidden = false; void b.offsetWidth; b.classList.add('on'); buzz([20, 60, 20]);
  const off = () => { b.classList.remove('on'); setTimeout(() => { b.hidden = true; }, 260); };
  b.onclick = () => { off(); setFloating(false); panel.show('talk'); talk.say([{ text: words, actions: ['wave'] }]); };
  setTimeout(off, 5200);
}
window.coolink = { back, voice, buttons, home, link, stage, talk, panel, open, apply, change, wearSkin, send, setFloating, notify, sheet, store, chat };

/* ---------- go ---------- */
fitScreen(); apply(saved); fitText(); placeholder(); panel.jump(); pageChanged('talk'); drawLink();
stage.setSize(saved.scale); paintLook();
chat.fill([]);
await stage.wear(saved.skin);
// allowed once, and taken back in the system's settings since
if (native && saved.floating && !native.floats) store.set({ floating: false });
stay();
link.start();
if (!link.paired) home.firstRun();
else if (scripted) setTimeout(() => { if (!talk.open) link.emit('say', [{ text: '你来啦！', actions: ['wave'], mood: '开心' }]); }, 900);
