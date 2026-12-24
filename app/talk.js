/**
 * What is said over Coo's head: Coo's bubble (lines that type out beat by beat, a question, a card of the app's own such
 * as pairing) and the person's last line above it. The answers to a question are things the person
 * says, so they stand over the input bar, and an answer in other words is written in the bar. The bubbles are drawn by Coopanion's own
 * style sheet (/web/pet.css), and timed as its pet page times them. A long line is written into a few rows that move up,
 * and the whole of it is a press away in the conversation.
 */
import { balancedWidth, clamp, linked, tailAt, tailLine } from '/web/ui.js';
import { button, esc, make } from './dom.js';
import { edges } from './edges.js';
import { icons } from './icons.js';
import { T as S } from './text.js';

const PAUSE = /[,.!?;:…，。！？；：、]/, SILENT = /[\s,.!?;:…，。！？；：、「」『』()（）]/;
const PER_SECOND = 20;
const CROSS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>';

/** With less than this over the body, a line stands beside it, where there is at least so much. */
const ABOVE = 64, BESIDE = 150;
/** The rows of a line shown at most; the height of one in the letters' own (pet.css); what the bubble has round them; the rows of the person's own. */
const ROWS = 5, ROW = 1.55, ROUND = 26, SAID = 6;

/** `floor()`: nothing of the bubble's goes lower. `flat()`: a window with little height, where they stand beside Coo. `readAll()`: opens the conversation. `goAnswer()`: to where a question can be answered, from a page that has no room for it. */
export function createTalk({ bubble, said, answers, aloud, stage, sfx, top, floor, flat, places, over, openApp, onAsking, readAll, goAnswer }) {
  const queue = [];
  let wasBeside = false, wasRoom = 0, rows = 0, need = 0, item = null, T = 0, quiet = false, status = null, statusShown = null;
  document.documentElement.style.setProperty('--tail-line', `${tailLine(devicePixelRatio)}px`);

  function open(kind, html) {
    bubble.className = `bubble ${kind}${wasBeside && kind !== 'talk' ? ' beside' : ''}`;
    document.body.classList.toggle('card', kind === 'talk');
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
    document.body.classList.remove('card');
    leave();
    const was = item;
    item = null; statusShown = null;
    if (was?.kind === 'ask') { answers.hidden = true; answers.replaceChildren(); onAsking(null); }
    stage.set({ dialogOpen: false });
    was?.closed?.();
    if (was?.kind === 'say') fadeSaid(1.2);
  }

  /** For the screen reader; the same words again count as news only once the old ones are gone. */
  function tell(text) { aloud.textContent = ''; setTimeout(() => { aloud.textContent = text; }, 60); }

  /** Coo's bubble as narrow as the whole line allows; the line types into it. */
  function fit(text) {
    const p = bubble.querySelector('.b-text');
    p.textContent = text;
    p.append(make('span', { className: 'caret' }));
    // measured whole, before its height is held
    bubble.classList.remove('long'); bubble.classList.add('whole');
    // the window may get narrower while it is up
    bubble.style.maxWidth = `min(${balancedWidth(bubble)}px, var(--free))`;
    bubble.classList.remove('whole');
    bubble.classList.toggle('long', p.scrollHeight > p.clientHeight + 4);
    p.replaceChildren();
  }

  function start(it) {
    item = it; statusShown = null;
    if (it.kind === 'say') { it.i = -1; it.rest = true; it.until = 0; return; }
    stage.set({ dialogOpen: true });
    it.shown = 0; it.acc = 0;
    const cross = it.closable === false || (it.kind === 'ask' && !over()) ? '' : `<div class="b-side"><button class="b-close" type="button" aria-label="${S.close}">${CROSS}</button></div>`;
    open(it.kind === 'ask' ? 'ask' : 'talk', `${cross}<p class="b-text"></p>${it.kind === 'ask' ? '' : '<div class="d-body" hidden></div>'}`);
    bubble.querySelector('.b-close')?.addEventListener('click', () => { const { done } = item; close(); done?.(null); });
    if (it.actions) stage.do(...it.actions);
    sfx.pop(); tell(it.text);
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
    p.scrollTop = p.scrollHeight;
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
        tell(b.text);
        if (quiet) bubble.hidden = true;
        else { open('say', `<p class="b-text"></p>${over() ? '' : `<button class="b-all" type="button">${S.showAll}</button>`}`); fit(b.text); bubble.querySelector('.b-all')?.addEventListener('click', () => { close(); readAll(); }); sfx.pop(); }
        return;
      }
      if (T < it.from) return;
      const b = it.beats[it.i];
      // begun while the bubble was kept away; it may be wanted again by now (unfolded into a wide window)
      if (!bubble.querySelector('.b-text')) bubble.innerHTML = '<p class="b-text"></p>';
      type(it, b.text, dt, b.anchors);
      if (it.shown < b.text.length) return;
      for (const a of b.anchors ?? []) if (!it.done.has(a)) { it.done.add(a); stage.do(...a.actions); }
      it.rest = true;
      it.until = T + (it.i === it.beats.length - 1 ? 1.6 + b.text.length * .07 : .9 + b.text.length * .03);
      return;
    }
    // on the conversation page the question can be read at once
    if (quiet && it.kind === 'ask' && it.shown < it.text.length) { it.shown = it.text.length; bubble.querySelector('.b-text').replaceChildren(linked(it.text)); }
    if (it.shown < it.text.length) { type(it, it.text, dt); return; }
    if (it.built) return;
    it.built = true;
    if (it.kind === 'ask') { options(it); return; }
    const box = bubble.lastElementChild;
    // once: the card may have gone by itself while what was pressed was under way
    it.build(box, (v) => { if (item !== it) return; close(); it.done?.(v); });
    box.hidden = false;
  }

  /** Over the input bar in the app; in the bubble over another app, where there is no bar and no keyboard. */
  function options(it) {
    for (const n of bubble.querySelectorAll('.b-opts, .b-go')) n.remove();
    answers.innerHTML = `<div class="a-head"><span>${it.own ? S.choose : S.chooseOnly}</span><button type="button" aria-label="${S.notNow}">${icons.cross}</button></div><div class="a-list scroll" role="group" aria-label="${esc(it.text)}"></div>`;
    answers.querySelector('button').addEventListener('click', () => { if (it.answered || item !== it) return; close(); it.done?.(null); });
    const inside = over(), box = it.box = inside ? bubble.appendChild(make('div', { className: 'b-opts' })) : answers.lastChild;
    const add = (label, i, go) => {
      const b = button({ className: inside ? 'b-opt' : 'answer', innerHTML: `<span>${esc(label)}</span>${inside ? '' : icons.check}` }, go);
      b.style.animationDelay = `${i * .06}s`;
      box.append(b);
    };
    it.options.forEach((label, i) => add(label, i, () => pick(it, { index: i, text: label })));
    if (inside && it.own) add(S.sayMyself, it.options.length, openApp);
    if (!inside) bubble.append(button({ className: 'b-go', textContent: S.goAnswer }, goAnswer));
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
    tell(next.text);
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
  const rowOf = (el) => parseFloat(getComputedStyle(el).fontSize) * ROW;
  const crosses = (a, b, by = 0) => a.right + by > b.left && a.left - by < b.right && a.bottom + by > b.top && a.top - by < b.bottom;
  function place(dt) {
    const l = stage.layout;
    if (!l) return;
    if (T > saidUntil && !said.hidden) { said.classList.add('fading'); if (T > saidUntil + .4) said.hidden = true; }
    const spoken = bubble.offsetHeight > 0, kind = !spoken ? '' : bubble.classList.contains('talk') ? 'card' : bubble.classList.contains('ask') ? 'ask' : 'line';
    const least = edges.in.left, high = innerWidth - Math.max(12 + edges.side, edges.in.right), low = floor() - 8;
    let bottom = l.bubble.y - 12;
    const above = bottom - top(), reach = l.side, right = high - l.x - reach.reachRight - 14, left = l.x - reach.reachLeft - 14 - least, toLeft = left > right;
    const beside = !over() && kind !== 'card' && (flat() || (kind === 'line' && above < ABOVE)) && Math.max(left, right) >= BESIDE;
    for (const el of [bubble, said]) { el.classList.toggle('beside', beside); el.classList.toggle('to-left', beside && toLeft); el.style.setProperty('--wide', `${Math.max(left, right).toFixed(0)}px`); }
    if (beside !== wasBeside || high - least !== wasRoom) { wasBeside = beside; wasRoom = high - least; if (item?.kind === 'say' && !item.rest && spoken && bubble.querySelector('.b-text')) fit(item.beats[item.i].text); }

    // Coo's: what a card or a question asks for has to be read, over Coo if need be; a line stays off its face
    const all = low - top() - 4, most = Math.max(44, beside || over() || kind === 'card' ? all : above);
    let wants = 0;
    if (spoken) {
      bubble.style.setProperty('--most', `${most.toFixed(0)}px`);
      const p = bubble.querySelector('.b-text');
      if (p) {
        const row = rowOf(bubble), more = bubble.querySelector('.b-all')?.offsetHeight ?? 0, fits = clamp(Math.floor((most - ROUND - more) / row), 1, ROWS);
        if (fits !== rows) { rows = fits; bubble.style.setProperty('--rows', rows); p.scrollTop = p.scrollHeight; }
        if (!beside && !over() && kind !== 'line') wants = bubble.offsetHeight - p.clientHeight + Math.min(p.scrollHeight, ROWS * row) + 24;
      }
    }
    // Coo makes itself as small as that takes
    need += (wants - need) * Math.min(1, dt * 12);
    if (Math.abs(wants - need) < .5) need = wants;

    // the person's, over it: as many rows as are left, or none
    const heard = said.offsetHeight > 0, words = heard && said.querySelector('.b-text');
    if (words) {
      const room = beside ? all - (spoken ? bubble.offsetHeight + 8 : 0) : (spoken ? Math.min(bottom, low) - bubble.offsetHeight - 8 : bottom) - top(), n = clamp(Math.floor((room - (said.offsetHeight - words.offsetHeight)) / rowOf(said)), 0, SAID);
      said.style.setProperty('--rows', Math.max(1, n)); said.style.visibility = n ? '' : 'hidden';
      if (!said.classList.contains('settled')) words.scrollTop = words.scrollHeight;
    }
    if (beside) {
      const shown = [heard && said.style.visibility !== 'hidden' && said, spoken && bubble].filter(Boolean), tall = shown.reduce((h, el) => h + el.offsetHeight + 8, -8), mid = l.box.y + l.box.h * .42;
      let y = Math.max(top(), Math.min(low - tall, mid - tall / 2));
      for (const el of shown) {
        const h = el.offsetHeight;
        el.style.transform = ''; el.style.left = `${(toLeft ? l.x - reach.reachLeft - 14 - el.offsetWidth : l.x + reach.reachRight + 14).toFixed(1)}px`; el.style.top = `${y.toFixed(1)}px`;
        el.style.setProperty('--tail', `${clamp(mid - y, 22, h - 22).toFixed(1)}px`);
        y += h + 8;
      }
    } else {
      const lay = (el) => {
        const w = el.offsetWidth, h = el.offsetHeight, side = el.querySelector(':scope > .b-side') ? 36 : 0;
        const x = clamp(l.bubble.x - w / 2, least, Math.max(least, high - w - side)), y = Math.max(top(), bottom - h);
        el.style.transform = ''; el.style.left = `${x.toFixed(1)}px`; el.style.top = `${y.toFixed(1)}px`;
        el.style.setProperty('--tail', `${tailAt(w, l.bubble.x - x).toFixed(1)}px`);
        bottom = y - 8;
      };
      if (spoken) lay(bubble);
      if (heard) lay(said);
    }
    // what is said comes before the two buttons in the corner: they are back when it is over
    const corner = (spoken || heard) && !over() && places().map((x) => x.getBoundingClientRect()).filter((r) => r.width);
    document.body.classList.toggle('covered', !!corner && [bubble, said].some((el) => el.offsetHeight && el.style.visibility !== 'hidden' && corner.some((r) => crosses(el.getBoundingClientRect(), r, 4))));
  }

  return {
    step(dt) { step(dt); place(dt); },
    /** The height wanted over Coo's head, for what has to be read whole. */
    get need() { return need; },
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
