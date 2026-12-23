/** The conversation page: Coopanion's chat page (console/features/chat) for a narrow screen. Coo stands on the page's edge, so its lines carry no avatar. */
import { esc } from './talk.js';
import { T as S } from './text.js';

const DAY = 86_400_000;
/** Lines this far apart get the time between them. */
const GAP = 20 * 60_000;
const two = (n) => String(n).padStart(2, '0');
function when(ts) {
  const d = new Date(ts), t = `${two(d.getHours())}:${two(d.getMinutes())}`, days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / DAY);
  return `${days === 0 ? S.today : days === 1 ? S.yesterday : `${d.getMonth() + 1} 月 ${d.getDate()} 日`} ${t}`;
}

export function createChat({ icons, onAnswer }) {
  const el = document.createElement('div');
  el.className = 'page chat'; el.dataset.page = 'chat';
  el.innerHTML = `<div class="chat-list scroll"></div><button class="to-bottom" type="button" hidden>${S.toBottom}</button>`;
  const list = el.firstChild, jump = el.lastChild;
  let last = 0;
  const nearEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 60;
  const toEnd = (smooth) => list.scrollTo({ top: list.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
  list.addEventListener('scroll', () => { jump.hidden = nearEnd(); }, { passive: true });
  jump.addEventListener('click', () => toEnd(true));

  function put(node, ts = Date.now()) {
    const follow = nearEnd();
    if (ts - last > GAP) list.append(Object.assign(document.createElement('div'), { className: 'chat-time', textContent: when(ts) }));
    last = ts;
    typing.remove();
    list.append(node);
    if (follow) toEnd(false);
    return node;
  }
  const node = (cls, html) => { const n = document.createElement('div'); n.className = cls; n.innerHTML = html; return n; };
  const typing = node('msg coo', `<div class="line thinking" aria-label="${S.thinking}"><i></i><i></i><i></i></div>`);

  const add = {
    user: (m) => put(node('msg me', `${m.images?.length ? `<div class="pics">${m.images.map((u) => `<img src="${u}" alt="">`).join('')}</div>` : ''}${m.text ? `<div class="line">${esc(m.text)}</div>` : ''}${m.via === 'voice' ? `<span class="via">${icons.mic}${S.voice}</span>` : m.via === 'desk' ? `<span class="via">${icons.desk}${S.desk}</span>` : ''}`), m.ts),
    say: (m) => { let n; for (const b of m.beats) n = put(node('msg coo', `<div class="line">${esc(b.text)}</div>${b.mood ? `<span class="mood">${esc(b.mood)}</span>` : ''}`), m.ts); return n; },
    activity: (m) => {
      const n = put(node('steps', `<button type="button" aria-expanded="false"><i class="chev"></i>${esc(m.steps.length === 1 ? m.steps[0] : S.steps(m.steps.length))}<span>${(m.ms / 1000).toFixed(0)} 秒</span></button><ol hidden>${m.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`), m.ts);
      const b = n.firstChild, ol = n.lastChild;
      b.addEventListener('click', () => { ol.hidden = !ol.hidden; b.setAttribute('aria-expanded', String(!ol.hidden)); });
      return n;
    },
    touch: (m) => put(node('aside', `${m.touch ? icons.tap : icons.shirt}${esc(m.text ?? S.touch[m.touch])}`), m.ts),
    ask: (m) => {
      const n = put(node('msg coo', `<div class="line ask"><p>${esc(m.question)}</p>${m.options.map((o, i) => `<button class="b-opt" type="button">${esc(o)}</button>`).join('')}</div>`), m.ts);
      const opts = [...n.querySelectorAll('.b-opt')];
      opts.forEach((b, i) => b.addEventListener('click', () => { if (n.dataset.done) return; onAnswer(m, { index: i, text: m.options[i] }); }));
      m.settle = (a) => { n.dataset.done = '1'; opts.forEach((b, i) => { b.disabled = true; b.classList.add(i === a?.index ? 'chosen' : 'dim'); }); };
      if (m.over) m.settle({ index: m.chosen });
      return n;
    },
  };
  return {
    el,
    add(m) { list.querySelector('.chat-empty')?.remove(); add[m.kind](m); },
    fill(items) { list.innerHTML = ''; last = 0; if (!items.length) list.append(node('chat-empty', S.empty)); for (const m of items) add[m.kind](m); toEnd(false); },
    typing(on) { const follow = nearEnd(); if (on) list.append(typing); else typing.remove(); if (on && follow) toEnd(true); },
    shown() { toEnd(false); },
    end: () => toEnd(true),
  };
}
