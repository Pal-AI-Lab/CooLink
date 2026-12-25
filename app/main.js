/**
 * Puts the screen together: Coo on the panel's edge or beside it, what is said over it, the line and the bar to write in,
 * the pages and the ways to them. docs/design.md says why each stands where it does. What the pieces do is in their own
 * files; here is only who knows whom, where things stand on the screen, and what a touch outside of them means.
 */
import { COO_CSS, normalizeSkin } from '/web/coo/coo.js';
import { createSfx } from '/web/sound.js';
import { approachShare } from '/web/motion-frames.js';
import { watchMotion } from '/web/motion-level.js';
import { createButtons } from './buttons.js';
import { hasCamera, scanCode } from './camera.js';
import { createChat } from './chat.js';
import { createChoices } from './choices.js';
import { createComposer } from './composer.js';
import { createComputer } from './computer.js';
import { createConversation } from './conversation.js';
import { $, button } from './dom.js';
import { createDress } from './dress.js';
import { edges, tier } from './edges.js';
import { createFloat } from './float.js';
import { createHome } from './home.js';
import { icons } from './icons.js';
import { createStore } from './keep.js';
import { createLatest } from './latest.js';
import { createOver } from './over.js';
import { createPanel } from './panel.js';
import { openPlatform } from './platform.js';
import { createConnect, createSettings } from './settings.js';
import { dismiss, sheet } from './sheet.js';
import { openSource } from './source.js';
import { createStage } from './stage.js';
import { createTalk } from './talk.js';
import { T as S } from './text.js';
import { createVoice } from './voice.js';

/* ---------- what this phone remembers ---------- */
/** Without a computer, a phone or a Core: the preview's script answers (mock.js). */
const scripted = window.COOLINK_STATIC || new URLSearchParams(location.search).has('mock');
// notifications wait for a yes (home.js)
const defaults = { skin: normalizeSkin(null), schemes: {}, looks: [], scale: 1, theme: 'light', sound: true, roam: 'calm', floating: false, notify: !!scripted, vibrate: true, font: 1, user: '', wake: 'poke', cua: false, cuaConfirmed: false, hasCua: true, paused: false, unsaid: [], draft: '' };
const store = createStore(defaults), saved = store.get();

/* ---------- the pieces ---------- */
const mock = scripted ? await import('./mock.js') : null;
/** What the device can do for the page (platform.js). */
const platform = mock ? mock.createMockPlatform({ packs: !window.COOLINK_STATIC }) : await openPlatform();
/** Coo is seen on this phone, in the app or over another. */
const front = () => document.visibilityState === 'visible';
/** The figure Coo wears here, for its prompt: the pack's own words and what is picked of its axes. */
const figure = () => {
  const p = stage.packs.find((x) => x.id === saved.skin.figure) ?? stage.packs[0];
  return p ? { name: p.name, about: p.about ?? {}, vocab: p.vocab, picks: dress.picked() } : null;
};
/** Where Coo's mind is (source.js). */
const link = mock ? mock.createMockLink({ lives: new URLSearchParams(location.search).get('mock') === 'alone' ? 'phone' : 'computer' })
  : await openSource({ platform, phone: { figure, front, notifies: () => saved.notify && platform.can.notify } });
const sfx = createSfx({ storageKey: 'coolink.sound' });
document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
watchMotion(window);
document.head.appendChild(document.createElement('style')).textContent = COO_CSS;
const buzz = (ms) => { if (saved.vibrate) navigator.vibrate?.(ms); };
const floating = () => over.on, scans = hasCamera && !window.COOLINK_STATIC;

/** The window's height above the keyboard. */
const screenH = () => window.visualViewport?.height ?? innerHeight;
/** The podium Coo stands on while it is dressed, over the floor: how far it is up, 0 to 1, and how high that is. */
let raised = 0;
const podium = $('#podium'), RISE = 40, PODIUM_RATE = 9, CRAMPED = 150;
function stepPodium(dt) {
  const to = panel.page === 'dress' && !over.on ? 1 : 0;
  raised = Math.abs(to - raised) < .004 ? to : raised + (to - raised) * approachShare(PODIUM_RATE, dt);
  podium.hidden = !raised;
  // too little over the page for the buttons and Coo both
  document.body.classList.toggle('cramped', to === 1 && !tier.wide && panel.top - edges.in.top < CRAMPED);
  if (!raised) return;
  podium.style.opacity = raised;
  podium.style.transform = `translate(${edges.left + (innerWidth - edges.left - edges.side) / 2}px, ${floorY()}px)`;
}
/** Coo's floor: the panel's edge, or near the bottom of the screen beside the panel and over another app; the podium's top where there is one. */
const floorY = () => (over.on || tier.wide ? screenH() - Math.max(26, edges.bottom + 6) : panel.y) - raised * (document.body.classList.contains('cramped') ? 24 : Math.max(RISE, (tier.wide ? screenH() : panel.y) * .1));
/** Nothing of Coo's goes higher than this: under the status bar and the camera cut-out, whose height differs by phone and changes as one unfolds or turns. */
const topY = () => Math.max(over.on ? 34 : 0, edges.in.top) + (over.on || document.body.classList.contains('cramped') ? 0 : raised * 52);
const wordsY = () => (over.on ? topY() + 4 : edges.in.top);

const panel = createPanel({ el: $('#panel'), grab: $('.grab'), pages: $('#pages'), foot: [$('#last'), $('#answers'), $('#composer')], own: (page) => (page === 'dress' ? dress.height : 0), onChange: pageChanged });
const stage = createStage({
  el: $('#stage'), layer: $('#figureLayer'), hitArea: $('#wall'), theme: () => saved.theme,
  onEvent: bodyEvent,
  onSound: (name, kind, ...a) => sfx.play(name, kind, ...a),
  onFrame(dt) { panel.step(dt); stepPodium(dt); stage.setFloor(floorY(), Math.max(64, floorY() - (talk.need ? wordsY() + talk.need : topY()))); talk.step(dt); buttons.place(floorY(), topY()); if (over.on && !scripted) frames.step(performance.now()); },
  // while it is dressed they would lie over the look
  onNear: (how) => { if (over.on || (how === 'hold' && panel.page !== 'dress')) buttons.open(); },
  onFailed(pack, err) {
    console.error(err);
    if (pack.id !== saved.skin.figure) dress.refused(); else if (pack.id !== 'coo') choices.wearSkin({ ...saved.skin, figure: 'coo' }); else return;
    sheet({ title: S.figureFailed, text: String(err?.message ?? err) });
  },
});
const talk = createTalk({
  bubble: $('#bubble'), said: $('#said'), answers: $('#answers'), aloud: $('#aloud'), stage, sfx, top: wordsY, floor: floorY, flat: () => tier.short && !tier.wide, places: () => [$('#places'), $('#tries')], readAll: () => open('chat'), goAnswer: () => open('talk'), over: floating, openApp: platform.openApp,
  // in a low window the answers would take the conversation's place and leave no room to read the question
  onAsking: (it) => { if (it && tier.short && !tier.wide && panel.page === 'chat') panel.show('talk'); composer.setAsking(!!it?.own); document.body.classList.toggle('asking', !!it); },
});
const latest = createLatest({ read: () => open('chat') });
const chat = createChat({ onLast: latest.said });
const composer = createComposer({ link, panel, stage, talk, chat, sfx, store, lost: () => home.lost(), fitted: () => voice.draw(), sent: () => voice.done() });
const conversation = createConversation({ link, stage, talk, chat, panel, composer, platform, store, front, floating, buzz });
const choices = createChoices({ store, stage, talk, sfx, link, platform, buzz, redraw, paused: () => computer.draw(), failed: conversation.failed, allowFloat: () => over.allow() });
const { apply, change, stay, wearSkin, tryOn } = choices;
const buttons = createButtons({ left: $('#toolsL'), right: $('#toolsR'), glow: $('#glow'), stage, sfx, store, change, floating, openApp: platform.openApp, putAway: platform.putAway });
const voice = createVoice({ button: $('#btnTalk'), field: $('.c-field'), bar: $('#listen'), stage, talk, sfx, buzz, typed: composer.typed, write: composer.write, send: composer.send, ready: () => link.state.phase === 'connected', working: () => conversation.working, ears: platform.ears, trouble: (why) => talk.say([{ text: why === 'none' ? S.noEars : why === 'denied' ? S.micDenied : S.notHeard, actions: ['shake'] }]), onChange: () => composer.fit() });
const home = createHome({ link, stage, talk, sfx, chat, open, mayAskNotify: () => platform.can.notify && !saved.notify, wantNotify: (on) => change({ notify: on }), scan: scans ? scanCode : null });
const dress = createDress({ stage, tools: $('#tries'), store, sfx, buzz, close: () => leave('dress'), tryOn, wearSkin, worn: () => announce(stage.pack), platform });
const connect = createConnect({ link, pairWith: home.pairWith, back: () => open('settings'), scanned: scans ? home.scanned : null });
const settings = createSettings({ store, link, apply: change, open, close: () => leave('settings'), can: platform.can, version: platform.version });
const frames = createFloat({ stage, floor: floorY, parts: ['#bubble', '#said', '#toolsL', '#toolsR'].map($), frame: platform.frame });
const over = createOver({ scripted, stage, panel, talk, buttons, frames, platform, store, link, front, buzz, leave: () => { composer.blur(); voice.listen(false); }, face: dress.face, apply, stay, redraw, quiet: () => panel.chatting && !tier.wide });
const computer = createComputer({ latest, link, store, stage, talk, home, conversation, change, stay, open, redraw, floating, deafen: () => voice.listen(false) });
$('#pages').append(chat.el, dress.el, settings.el, connect.el);
$('.grab').setAttribute('aria-label', S.handle);

/* ---------- the two ways in at the top; the conversation is under the hand (latest.js). Pressed again, a page goes ---------- */
$('#places').append(...Object.entries({ dress: icons.shirt, settings: icons.settings }).map(([page, icon]) => {
  const b = button({ innerHTML: icon, label: S.nav[page] }, () => open(b.hasAttribute('aria-current') ? 'talk' : page));
  b.dataset.page = page;
  return b;
}));
/** A page's own cross; the keyboard's place goes back to the button that brought the page. */
function leave(page) { open('talk'); $(`#places [data-page="${page}"]`).focus({ preventScroll: true }); }

/* ---------- the screen ---------- */
const fitScreen = () => panel.setHeight(screenH());
let seenH = screenH(), seenW = innerWidth;
window.visualViewport?.addEventListener('resize', () => {
  // Android's back key puts the keyboard away and leaves the field focused
  const h = screenH(), turned = innerWidth !== seenW;
  seenW = innerWidth;
  if (turned) { /* another window, not a keyboard gone */ } else if (h - seenH > 120) composer.blur();
  // the field being written in is not left under the keyboard
  else if (seenH - h > 120) setTimeout(() => { const n = document.activeElement; if (n?.closest('.scroll')) n.scrollIntoView({ block: 'center' }); }, 350);
  seenH = h;
  fitScreen();
});
let wasWide = tier.wide;
addEventListener('resize', () => {
  fitScreen();
  // unfolded or turned: everything is in its new place at once
  if (tier.wide !== wasWide) { wasWide = tier.wide; panel.jump(); pageChanged(panel.page); } else placeCoo();
});
function open(page) { if (over.on) platform.openApp(); composer.blur(); panel.show(page); }
/** Android's back: puts away the topmost thing; false when there is nothing left to put away. */
function back() {
  const camera = document.querySelector('.camera .p-back');
  if (camera) camera.click();
  else if (dismiss()) { /* it was a question */ }
  else if (composer.shut()) { /* the plus's own */ }
  else if (buttons.out) buttons.close();
  else if (document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea')) document.activeElement.blur();
  else if (voice.open) voice.listen(false);
  else if (panel.page === 'connect') open('settings');
  else if (panel.page !== 'talk') open('talk');
  else return false;
  return true;
}
/** Where Coo has no room to walk about: on the strip over a full page, away from the buttons, and in a low window, with its words beside it. */
function placeCoo() {
  if (!over.on && panel.page === 'dress') stage.keep(.5, 5);
  else if (over.on || tier.wide) stage.keep(null);
  else if (panel.detent === 'full') stage.keep(.13);
  else if (!document.body.classList.contains('typing')) stage.keep(tier.short ? .23 : null);
}
$('#tries').setAttribute('aria-label', S.nav.dress);
let was = 'talk', chatting = false;
function pageChanged(page) {
  // a page is opened at its beginning; back from the computers, the settings are where they were left
  if (page !== was && was !== 'connect') document.querySelector(`.page[data-page="${page}"] .p-body`)?.scrollTo(0, 0);
  if (was === 'dress' && page !== 'dress') dress.leave();
  was = page;
  composer.shut();
  // the page has no bar to show that the phone listens
  if (!['talk', 'chat'].includes(page)) voice.listen(false);
  document.body.dataset.page = page;
  for (const b of $('#places').children) { if (b.dataset.page === (page === 'connect' ? 'settings' : page)) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  talk.setQuiet(page === 'chat' && !tier.wide);
  if (page !== 'talk') talk.fadeSaid(0);
  placeCoo();
  buttons.close();
  // in sight already, it stays where it is read
  if (panel.chatting && !chatting) chat.shown();
  chatting = panel.chatting;
  if (page === 'dress') dress.enter();
  if (page === 'settings') settings.draw();
  if (page === 'connect') void connect.shown();
}
/** Something the open page shows has changed. */
function redraw() { if (panel.page === 'settings') settings.draw(); if (panel.page === 'connect') connect.draw(); }
// while the keyboard is out, only what is being written stands over it
document.addEventListener('focusin', (e) => { if (e.target.matches('textarea, input.text, .code input')) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => document.body.classList.remove('typing'));
document.addEventListener('visibilitychange', () => { link.presence(front()); if (document.hidden) voice.listen(false); else redate(); });
/** The dates on the screen go by 「今天」: midnight passes while the app is open, or asleep. */
let today = new Date().toDateString();
function redate() { const now = new Date().toDateString(); if (now === today) return; today = now; chat.redate(); latest.redate(); }
setInterval(redate, 30_000);
link.on('paused', (on) => apply({ paused: on }));
link.on('settings', (p) => { store.set(p); redraw(); });
// a tap away from Coo puts away its buttons, the keyboard or the page, whichever is out; not a look half put together, whose undo is near
let wallDown = null;
$('#wall').addEventListener('contextmenu', (e) => e.preventDefault());
$('#wall').addEventListener('pointerdown', (e) => { wallDown = { x: e.clientX, y: e.clientY, at: performance.now() }; });
$('#wall').addEventListener('click', (e) => {
  if (!wallDown || Math.hypot(e.clientX - wallDown.x, e.clientY - wallDown.y) > 10) return;
  // the finger that brought the buttons out is only being lifted
  if (buttons.openedAt > wallDown.at) return;
  if (buttons.out) { buttons.close(); return; }
  if (over.on) return;
  if (composer.focused) composer.blur(); else if (!['talk', 'dress'].includes(panel.page) && !(tier.wide && panel.chatting)) panel.show('talk');
});
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing && !document.querySelector('.ask-sheet')) back(); });

/* ---------- Coo's body ---------- */
/** The figure last told of. */
let told = null;
/** The figure Coo wears is on; one only tried on is nobody's business. */
function announce(pack) {
  if (pack.id !== saved.skin.figure || told === pack.id) return;
  if (told) { link.figure(true); chat.add({ kind: 'touch', ts: Date.now(), text: S.worn(S.of(pack.name) ?? pack.id) }); }
  told = pack.id;
}
function bodyEvent(kind, d) {
  if (kind === 'worn') { announce(d.pack); choices.paintLook(); sfx.usePack?.(d.pack.base, d.pack.sounds, d.pack.voice); return; }
  if (kind !== 'touch') return;
  if (d.kind === 'grab') { buttons.close(); buzz(10); return; }
  if (d.kind === 'pet') buzz([6, 40, 6]);
  if (d.kind === 'throw' || d.kind === 'crash') buzz(18);
  chat.add({ kind: 'touch', ts: Date.now(), touch: d.kind });
  link.touch(d);
}
/** What fingers do to Coo, as buttons for who has the page read aloud or uses a keyboard. */
$('#forCoo').setAttribute('aria-label', 'Coo');
$('#forCoo').append(...[[S.pokeCoo, stage.poke], [S.petCoo, stage.pet], [S.cooButtons, () => { buttons.open(); $('#toolsR button').focus(); }]].map(([textContent, go]) => button({ className: 'unseen', textContent }, go)));
window.coolink = { back, platform, voice, dress, buttons, home, link, stage, talk, panel, open, apply, change, wearSkin, send: composer.send, pick: composer.pick, sizeText: choices.sizeText, setFloating: over.set, notify: over.notify, sheet, store, chat };

/* ---------- go ---------- */
fitScreen(); choices.sizeText(platform.textScale); apply(saved); composer.fit(); panel.jump(); pageChanged('talk'); computer.draw();
stage.setSize(saved.scale); choices.paintLook();
chat.fill([]);
await stage.wear(saved.skin);
if (panel.page === 'dress') dress.enter();
choices.allowed(platform.allowed);
stay();
if (platform.over) over.set(true);
link.start();
void platform.answers().then((l) => l.forEach(conversation.answered)).catch(console.error);
if (!link.paired) home.firstRun();
else if (scripted) setTimeout(() => { if (!talk.open) link.emit('say', mock.HELLO); }, 900);
