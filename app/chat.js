/**
 * The conversation page. What Coo says is set as text on the page, a paragraph to a line, and only the person's own words
 * stand in a bubble: a long answer reads as writing and not as messages. A question's options are over the input bar
 * (talk.js); here it is one more line of Coo's, and the answer one of the person's.
 *
 * Every line is kept in `lines`, and only those from `from` on are drawn: the last ones, and older ones as the person
 * scrolls up to them. So a long conversation opens as fast as a short one.
 */
import { linked } from '/web/ui.js';
import { clock, day, esc, make } from './dom.js';
import { icons } from './icons.js';
import { foldRuns, isOpen, liveRow, stepsRow } from './steps.js';
import { T as S } from './text.js';

/** Lines this far apart get the time between them. */
const GAP = 20 * 60_000;
/** Drawn at a time; this many more than that at the end, and the oldest drawn are let go of; and how near the top the next are fetched. */
const SOME = 60, MOST = 240, NEAR = 600;
const when = (ts) => `${day(ts) || S.today} ${clock(ts)}`;
const node = (className, innerHTML) => make('div', { className, innerHTML });

/** `onLast(m)`: a line came; null when there are none. */
export function createChat({ onLast }) {
  const el = node('page chat', `<h2 class="unseen">${S.nav.chat}</h2><div class="chat-list scroll"></div><button class="to-bottom" type="button" hidden>${S.toBottom}</button>`);
  el.dataset.page = 'chat';
  const list = el.querySelector('.chat-list'), jump = el.lastChild;
  const typing = node('doing', '<i></i><i></i><i></i><span></span>');
  let lines = [], from = 0;
  /** What stands under the last line: the row of steps under way, else the dots with `now` beside them. */
  let live = null, now = null;
  function tail() { if (live || now === null) typing.remove(); else list.append(typing); if (live) list.append(live.el); }
  /** The nodes of each line drawn. */
  const drawn = new Map();

  let atEnd = true;
  const nearEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  /** The line at the top of what is in sight and how far from the top it stands; how wide the list was, and how far down, when last seen. */
  let read = null, wide = 0, at = 0;
  const toEnd = (smooth) => { list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'instant' }); if (!smooth) at = list.scrollTop; };
  const under = () => { const top = list.getBoundingClientRect().top; for (const n of list.children) { const r = n.getBoundingClientRect(); if (r.bottom > top) return { n, y: r.top - top }; } return null; };
  list.addEventListener('scroll', () => {
    // the browser's own doing as the lines break anew: put right below
    if (wide && list.clientWidth !== wide) return;
    const up = list.scrollTop < at;
    at = list.scrollTop; read = under(); jump.hidden = nearEnd();
    // on its way down to the end it is as good as there
    if (jump.hidden) atEnd = true; else if (up) atEnd = false;
    if (from && list.scrollTop < NEAR) older();
  }, { passive: true });
  jump.addEventListener('click', () => toEnd(true));
  // the answers to a question, the keyboard or a fold take from its height: the last line stays in sight
  // in another width the lines break elsewhere, and the one being read stays
  new ResizeObserver(() => {
    const w = list.clientWidth, other = w !== wide && w > 0;
    if (other) wide = w;
    if (atEnd) toEnd(false); else if (other && read?.n.isConnected) list.scrollTop += read.n.getBoundingClientRect().top - list.getBoundingClientRect().top - read.y;
  }).observe(list);

  const pics = (m) => (m.images?.length ? `<div class="pics">${m.images.map((u) => `<img src="${u}" alt="${S.picture}">`).join('')}</div>` : '');
  const draw = {
    user: (m) => [node('msg me', `${pics(m)}${m.text ? `<div class="line">${esc(m.text)}</div>` : ''}${m.via === 'voice' ? `<span class="via">${icons.mic}${S.voice}</span>` : m.via === 'desk' ? `<span class="via">${icons.desk}${S.desk}</span>` : ''}`)],
    say(m) {
      const all = m.beats.filter((b) => b.text).map((b) => { const n = node('msg coo', '<p class="line"></p>'); n.firstChild.append(linked(b.text)); return n; });
      return m.images?.length ? [...all, node('msg coo', pics(m))] : all;
    },
    activity: (m) => [stepsRow(m, live && isOpen(live.el))],
    touch: (m) => [node('aside', `${m.touch ? icons.tap : icons.shirt}${esc(m.text ?? S.touch[m.touch])}`)],
    ask: (m) => [node('msg coo', `<p class="line">${esc(m.question)}</p>`)],
  };
  /** Line `i`, with the time over it where some has passed. */
  function put(into, i) {
    const m = lines[i], nodes = draw[m.kind](m);
    if (m.ts - (lines[i - 1]?.ts ?? 0) > GAP) nodes.unshift(Object.assign(node('chat-time', when(m.ts)), { ts: m.ts }));
    drawn.set(m, nodes); into.append(...nodes);
  }
  /** The ones before, put in over what the person is looking at without moving it. */
  function older() {
    const to = from, some = document.createDocumentFragment(), was = list.scrollHeight, at = list.scrollTop;
    from = Math.max(0, to - SOME);
    for (let i = from; i < to; i++) put(some, i);
    list.prepend(some); runs();
    list.scrollTop = at + list.scrollHeight - was;
  }
  const runs = () => foldRuns(list, lines.slice(from).map((m) => [m, drawn.get(m)]));
  function trim() {
    while (from < lines.length - SOME) { const m = lines[from++]; for (const n of drawn.get(m)) n.remove(); drawn.delete(m); }
  }

  return {
    el,
    add(m) {
      // what the person sends from here is shown to them, wherever they had scrolled to
      const follow = nearEnd() || (m.kind === 'user' && m.via !== 'desk');
      m.ts ??= Date.now();
      if (!lines.length) list.replaceChildren();
      lines.push(m); put(list, lines.length - 1); onLast(m);
      // the row under way becomes this one; what Coo says ends the dots, what the person does leaves them
      if (m.kind === 'activity') { live?.el.remove(); live = null; }
      if (m.kind !== 'user' && m.kind !== 'touch') now = null;
      if (follow && drawn.size > MOST) trim();
      runs(); tail();
      if (follow) toEnd(false);
    },
    /** The lines from the `n`th on. */
    since: (n) => lines.slice(n), get length() { return lines.length; },
    /** The whole conversation, in place of what is there; lines that stay may be among the new ones. */
    fill(items) {
      for (const m of lines) if (!items.includes(m)) for (const u of m.images ?? []) URL.revokeObjectURL(u);
      lines = [...items]; from = Math.max(0, lines.length - SOME); drawn.clear();
      const all = document.createDocumentFragment();
      if (!lines.length) all.append(node('chat-empty', S.empty));
      for (let i = from; i < lines.length; i++) put(all, i);
      list.replaceChildren(all); runs(); tail();
      onLast(null); for (const m of lines.slice(-SOME)) onLast(m);
      toEnd(false);
    },
    /** What Coo is doing now, in words; null when nothing. */
    doing(words) { const follow = nearEnd(); now = words; typing.lastChild.textContent = words ?? ''; tail(); if (follow && words !== null) toEnd(true); },
    /** The steps since the last line and the one Coo is at; none when they are over. */
    live(steps, at) {
      const follow = nearEnd();
      if (!steps.length) { live?.el.remove(); live = null; } else { live ??= liveRow(); live.set(steps, at); }
      tail(); if (follow && live) toEnd(true);
    },
    shown() { atEnd = true; toEnd(false); },
    /** Another day has begun: 「今天」 is 「昨天」 now. */
    redate() { for (const n of list.querySelectorAll('.chat-time')) n.textContent = when(n.ts); },
  };
}
