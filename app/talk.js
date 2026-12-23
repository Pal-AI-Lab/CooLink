/**
 * What is said over Coo's head: Coo's bubble (lines that type out beat by beat, a question, a card of the app's own such
 * as pairing) and the person's last line above it. The answers to a question are things the person
 * says, so they stand on the person's side, over the input bar, and an answer in other words is written in the bar. The bubbles are drawn by Coopanion's own
 * style sheet (/web/pet.css), and timed as its pet page times them.
 */
import { balancedWidth, clamp, linked, tailAt, tailLine } from '/web/ui.js';
import { T as S } from './text.js';

const PAUSE = /[,.!?;:…，。！？；：、]/, SILENT = /[\s,.!?;:…，。！？；：、「」『』()（）]/;
const PER_SECOND = 20;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const CROSS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>';

export function createTalk({ bubble, said, answers, stage, sfx, icons, top, over, openApp, onAsking }) {
  const queue = [];
  let item = null, T = 0, quiet = false, status = null, statusShown = null;
  document.documentElement.style.setProperty('--tail-line', `${tailLine(devicePixelRatio)}px`);

  function open(kind, html) {
    bubble.className = `bubble ${kind}`;
    bubble.style.maxWidth = '';
    delete bubble.dataset.kind;
    bubble.innerHTML = html;
    bubble.hidden = false;
    void bubble.offsetWidth;
    bubble.classList.add('pop');
  }
  function leave() {
    if (bubble.hidden) return;
    const ghost = bubble.cloneNode(true);
    ghost.removeAttribute('id'); ghost.classList.remove('pop'); ghost.classList.add('leaving'); ghost.inert = true;
    bubble.before(ghost);
    setTimeout(() => ghost.remove(), 220);
    bubble.hidden = true; bubble.innerHTML = '';
  }
  function close() {
    leave();
    const was = item;
    item = null; statusShown = null;
    if (was?.kind === 'ask') { answers.hidden = true; answers.innerHTML = ''; onAsking(null); }
    stage.set({ dialogOpen: false });
    was?.closed?.();
    if (was?.kind === 'say') fadeSaid(1.2);
  }

  /** Coo's bubble as narrow as the whole line allows; the line types into it. */
  function fit(text) {
    const p = bubble.querySelector('.b-text');
    p.textContent = text;
    p.append(Object.assign(document.createElement('span'), { className: 'caret' }));
    bubble.style.maxWidth = `${balancedWidth(bubble)}px`;
    p.replaceChildren();
  }

  function start(it) {
    item = it; statusShown = null;
    if (it.kind === 'say') { it.i = -1; it.rest = true; it.until = 0; return; }
    stage.set({ dialogOpen: true });
    it.shown = 0; it.acc = 0;
    const cross = it.closable === false ? '' : `<div class="b-side"><button class="b-close" type="button" aria-label="${S.close}">${CROSS}</button></div>`;
    open(it.kind === 'ask' ? 'ask' : 'talk', `${cross}<p class="b-text"></p>${it.kind === 'ask' ? '' : '<div class="d-body" hidden></div>'}`);
    bubble.querySelector('.b-close')?.addEventListener('click', () => { const { done } = item; close(); done?.(null); });
    if (it.actions) stage.do(...it.actions);
    sfx.pop();
  }

  /** `anchors`: the words to act once the typing gets to them. */
  function type(it, text, dt, anchors = []) {
    const p = bubble.querySelector('.b-text');
    it.acc += dt * PER_SECOND;
    while (it.acc >= 1 && it.shown < text.length) {
      for (const a of anchors) if (a.at <= it.shown && !it.done.has(a)) { it.done.add(a); stage.do(...a.actions); }
      const ch = text[it.shown++];
      it.acc -= PAUSE.test(ch) ? 5 : 1;
      if (!SILENT.test(ch)) { if (!quiet) sfx.babble(ch); stage.talk(); }
    }
    p.replaceChildren(linked(text, it.shown));
  }

  function step(dt) {
    T += dt;
    if (!item && queue.length && stage.layout && !stage.layout.busy) start(queue.shift());
    if (!item) { stepStatus(); return; }
    const it = item;
    if (it.kind === 'say') {
      if (it.rest) {
        if (T < it.until) return;
        if (++it.i >= it.beats.length) { close(); return; }
        const b = it.beats[it.i];
        it.rest = false; it.shown = 0; it.acc = 0; it.done = new Set();
        stage.do(...(b.actions ?? []));
        if (!b.text) { it.rest = true; it.until = T + .5; for (const a of b.anchors ?? []) stage.do(...a.actions); return; }
        it.from = T + (b.actions?.length ? .45 : 0);
        if (quiet) bubble.hidden = true;
        else { open('say', '<p class="b-text"></p>'); fit(b.text); sfx.pop(); }
        return;
      }
      if (T < it.from) return;
      const b = it.beats[it.i];
      if (quiet && bubble.hidden) { bubble.innerHTML = '<p class="b-text"></p>'; }
      type(it, b.text, dt, b.anchors);
      if (it.shown < b.text.length) return;
      for (const a of b.anchors ?? []) if (!it.done.has(a)) { it.done.add(a); stage.do(...a.actions); }
      it.rest = true;
      it.until = T + (it.i === it.beats.length - 1 ? 1.6 + b.text.length * .07 : .9 + b.text.length * .03);
      return;
    }
    if (it.shown < it.text.length) { type(it, it.text, dt); return; }
    if (it.built) return;
    it.built = true;
    if (it.kind === 'ask') { options(it); return; }
    const box = bubble.lastElementChild;
    it.build(box, (v) => { close(); it.done?.(v); });
    box.hidden = false;
  }

  /** Over the input bar in the app; in the bubble over another app, where there is no bar and no keyboard. */
  function options(it) {
    bubble.querySelector('.b-opts')?.remove(); answers.innerHTML = '';
    const inside = over(), box = it.box = inside ? bubble.appendChild(Object.assign(document.createElement('div'), { className: 'b-opts' })) : answers;
    const add = (label, i, go) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = inside ? 'b-opt' : 'answer'; b.textContent = label;
      b.style.animationDelay = `${i * .06}s`;
      b.addEventListener('click', go);
      box.append(b);
    };
    it.options.forEach((label, i) => add(label, i, () => pick(it, { index: i, text: label })));
    if (inside && it.own) add(S.sayMyself, it.options.length, openApp);
    answers.hidden = inside;
    onAsking(it);
  }
  function pick(it, a) {
    if (it.answered || item !== it) return;
    it.answered = true;
    [...it.box.children].forEach((o, i) => o.classList.add(i === a.index ? 'chosen' : 'dim'));
    sfx.play('select', 'ui'); stage.cue('cheer');
    setTimeout(() => { if (item === it) close(); it.done?.(a); }, 380);
  }

  /* ---------- what Coo is doing, in the same bubble while nothing is said ---------- */
  function stepStatus() {
    const next = quiet ? null : status;
    if (next === statusShown) return;
    statusShown = next;
    if (!next) { leave(); return; }
    open('status', `<span class="status-icon">${icons[`status_${next.kind}`] ?? icons.status_work}</span><span class="status-text">${esc(next.text)}</span>`);
    bubble.dataset.kind = next.kind;
  }

  /* ---------- the person's line ---------- */
  let saidUntil = Infinity;
  function showSaid(html, live = false) {
    said.innerHTML = html;
    said.className = `bubble heard said ${live ? '' : 'settled pop'}`;
    said.hidden = false;
    saidUntil = live ? Infinity : T + 12;
  }
  const fadeSaid = (after) => { saidUntil = Math.min(saidUntil, T + after); };
  said.addEventListener('click', () => { saidUntil = 0; });
  // a tap ends a line of Coo's and writes out the rest of a question
  bubble.addEventListener('click', (e) => {
    if (!item || e.target.closest('a, button, input, .d-body')) return;
    if (item.kind === 'say') close(); else if (item.shown < item.text.length) { item.shown = item.text.length; bubble.querySelector('.b-text').replaceChildren(linked(item.text)); }
  });

  /* ---------- where they stand ---------- */
  function place() {
    const l = stage.layout;
    if (!l) return;
    if (T > saidUntil && !said.hidden) { said.classList.add('fading'); if (T > saidUntil + .4) said.hidden = true; }
    const lay = (el, bottom) => {
      const w = el.offsetWidth, h = el.offsetHeight, side = el.querySelector(':scope > .b-side') ? 36 : 0;
      const x = clamp(l.bubble.x - w / 2, 12, Math.max(12, innerWidth - w - 12 - side)), y = Math.max(top(), bottom - h);
      el.style.transform = ''; el.style.left = `${x.toFixed(1)}px`; el.style.top = `${y.toFixed(1)}px`;
      el.style.setProperty('--tail', `${tailAt(w, l.bubble.x - x).toFixed(1)}px`);
      return y;
    };
    let bottom = l.bubble.y - 12;
    if (!bubble.hidden) bottom = lay(bubble, bottom) - 8;
    if (!said.hidden) lay(said, bottom);
  }

  return {
    step(dt) { step(dt); place(); },
    get open() { return item; },
    /** An answer in the person's own words to the question that stands. */
    answer: (text) => pick(item, { text }),
    // lines said while nobody could see them do not line up for the return; they are on the conversation page
    say: (beats, closed, sample = false) => { if (document.hidden) drop('say'); queue.push({ kind: 'say', beats, closed, sample }); },
    ask: ({ question, options: o, own = true, actions, done }) => { drop('ask'); queue.push({ kind: 'ask', text: question, options: o, own, actions, done }); },
    /** The app's own step in Coo's bubble: `build(box, done)` fills it once the line is written. */
    card: ({ text, actions, build, done, closable }) => { drop('card'); queue.push({ kind: 'card', text, actions, build, done, closable }); },
    /** Coo went over another app or came back: a question that stands has its answers in another place. */
    moved() { if (item?.kind === 'ask' && item.built && !item.answered) options(item); },
    /** Takes back the app's own step, when what it is about has been settled. */
    uncard: () => drop('card'),
    /** Takes back a question that was answered somewhere else. */
    unask: () => drop('ask'),
    status: (s) => { status = s; },
    said: showSaid, fadeSaid, hideSaid: () => { said.hidden = true; },
    clear() { queue.length = 0; if (item) close(); status = null; fadeSaid(0); },
    /** The chat page shows the lines itself: the bubble over the head stays away, the body still acts them. */
    setQuiet(on) { if (on === quiet) return; quiet = on; if (on) { if (item?.kind === 'say') leave(); said.hidden = true; } },
  };
  function drop(kind) {
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i].kind === kind) queue.splice(i, 1);
    if (item?.kind === kind && !item.answered) close();
  }
}
export { esc };
