/**
 * The conversation page. What Coo says is set as text on the page, a paragraph to a line, and only the person's own words
 * stand in a bubble: a long answer reads as writing and not as messages. A question's options are over the input bar
 * (talk.js); here it is one more line of Coo's, and the answer one of the person's.
 *
 * Every line is kept in `lines`, and only those from `from` on are drawn: the last ones, and older ones as the person
 * scrolls up to them. So a long conversation opens as fast as a short one.
 */
import { linked } from '/web/ui.js';
import { esc } from './talk.js';
import { T as S } from './text.js';

const DAY = 86_400_000;
/** Lines this far apart get the time between them. */
const GAP = 20 * 60_000;
/** Drawn at a time; this many more than that at the end, and the oldest drawn are let go of; and how near the top the next are fetched. */
const SOME = 60, MOST = 240, NEAR = 600;
const two = (n) => String(n).padStart(2, '0');
function when(ts) {
  const d = new Date(ts), t = `${two(d.getHours())}:${two(d.getMinutes())}`, days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / DAY);
  return `${days === 0 ? S.today : days === 1 ? S.yesterday : S.monthDay(d.getMonth() + 1, d.getDate())} ${t}`;
}
const node = (cls, html) => { const n = document.createElement('div'); n.className = cls; n.innerHTML = html; return n; };

/** `onLast(m)`: a line came; null when there are none. */
export function createChat({ icons, onLast }) {
  const el = document.createElement('div');
  el.className = 'page chat'; el.dataset.page = 'chat';
  el.innerHTML = `<h2 class="unseen">${S.nav.chat}</h2><div class="chat-list scroll"></div><button class="to-bottom" type="button" hidden>${S.toBottom}</button>`;
  const list = el.querySelector('.chat-list'), jump = el.lastChild;
  const typing = node('doing', '<i></i><i></i><i></i><span></span>');
  let lines = [], from = 0;
  /** The nodes of each line drawn. */
  const drawn = new Map();

  let atEnd = true;
  const nearEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  const toEnd = (smooth) => list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
  list.addEventListener('scroll', () => { atEnd = jump.hidden = nearEnd(); if (from && list.scrollTop < NEAR) older(); }, { passive: true });
  jump.addEventListener('click', () => toEnd(true));
  // the answers to a question, the keyboard or a fold take from its height: the last line stays in sight
  new ResizeObserver(() => { if (atEnd) toEnd(false); }).observe(list);

  const pics = (m) => (m.images?.length ? `<div class="pics">${m.images.map((u) => `<img src="${u}" alt="${S.picture}">`).join('')}</div>` : '');
  const draw = {
    user: (m) => [node('msg me', `${pics(m)}${m.text ? `<div class="line">${esc(m.text)}</div>` : ''}${m.via === 'voice' ? `<span class="via">${icons.mic}${S.voice}</span>` : m.via === 'desk' ? `<span class="via">${icons.desk}${S.desk}</span>` : ''}`)],
    say(m) {
      const all = m.beats.filter((b) => b.text).map((b) => { const n = node('msg coo', '<p class="line"></p>'); n.firstChild.append(linked(b.text)); return n; });
      return m.images?.length ? [...all, node('msg coo', pics(m))] : all;
    },
    activity(m) {
      const n = node('steps', `<button type="button" aria-expanded="false"><i class="chev"></i>${esc(m.steps.length === 1 ? m.steps[0] : S.steps(m.steps.length))}<span>${S.seconds((m.ms / 1000).toFixed(0))}</span></button><ol hidden>${m.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`), b = n.firstChild, ol = n.lastChild;
      b.addEventListener('click', () => { ol.hidden = !ol.hidden; b.setAttribute('aria-expanded', String(!ol.hidden)); });
      return [n];
    },
    touch: (m) => [node('aside', `${m.touch ? icons.tap : icons.shirt}${esc(m.text ?? S.touch[m.touch])}`)],
    ask: (m) => [node('msg coo', `<p class="line">${esc(m.question)}</p>`)],
  };
  /** Line `i`, with the time over it where some has passed. */
  function put(into, i) {
    const m = lines[i], nodes = draw[m.kind](m);
    if (m.ts - (lines[i - 1]?.ts ?? 0) > GAP) nodes.unshift(node('chat-time', when(m.ts)));
    drawn.set(m, nodes); into.append(...nodes);
  }
  /** The ones before, put in over what the person is looking at without moving it. */
  function older() {
    const to = from, some = document.createDocumentFragment(), was = list.scrollHeight, at = list.scrollTop;
    from = Math.max(0, to - SOME);
    for (let i = from; i < to; i++) put(some, i);
    list.prepend(some);
    list.scrollTop = at + list.scrollHeight - was;
  }
  function trim() {
    while (from < lines.length - SOME) { const m = lines[from++]; for (const n of drawn.get(m)) n.remove(); drawn.delete(m); }
  }

  return {
    el,
    add(m) {
      const follow = nearEnd();
      m.ts ??= Date.now();
      if (!lines.length) list.replaceChildren();
      typing.remove();
      lines.push(m); put(list, lines.length - 1); onLast(m);
      if (!follow) return;
      if (drawn.size > MOST) trim();
      toEnd(false);
    },
    /** The whole conversation, in place of what is there. */
    fill(items) {
      for (const m of lines) for (const u of m.images ?? []) URL.revokeObjectURL(u);
      lines = [...items]; from = Math.max(0, lines.length - SOME); drawn.clear();
      const all = document.createDocumentFragment();
      if (!lines.length) all.append(node('chat-empty', S.empty));
      for (let i = from; i < lines.length; i++) put(all, i);
      list.replaceChildren(all);
      onLast(null); for (const m of lines.slice(-SOME)) onLast(m);
      toEnd(false);
    },
    /** What Coo is doing now, in words; null when nothing. */
    doing(words) { const follow = nearEnd(); if (words === null) { typing.remove(); return; } typing.lastChild.textContent = words; list.append(typing); if (follow) toEnd(true); },
    shown() { atEnd = true; toEnd(false); },
    end: () => toEnd(true),
  };
}
