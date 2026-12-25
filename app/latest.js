/**
 * The line over the input bar: what was said last, which opens the conversation. When something is up with the computer it
 * says that instead, with the button that puts it right; connected as usual, it says nothing of it.
 */
import { $, clock, day } from './dom.js';
import { icons } from './icons.js';
import { T as S } from './text.js';

const wordsOf = (m) => (m.kind === 'say' ? m.beats.map((b) => b.text).filter(Boolean).join(' ') || (m.images?.length ? S.picture : '')
  : m.kind === 'ask' ? m.question : m.kind === 'user' ? S.you(m.text || S.images(m.images?.length ?? 1)) : '');

/** `read()`: open the conversation. */
export function createLatest({ read }) {
  const row = $('#last'), line = $('#btnLast'), fix = $('#btnLink');
  let last = null, up = null;
  function draw() {
    row.classList.toggle('up', !!up);
    line.innerHTML = `${up?.busy ? '<span class="spin"></span>' : up ? '' : icons.chat}<span class="l-time"></span><span class="l-text"></span>${up ? '' : icons.up}`;
    line.querySelector('.l-time').textContent = up || !last ? '' : day(last.ts) || clock(last.ts);
    line.querySelector('.l-text').textContent = up ? up.text : last ? wordsOf(last) : S.nav.chat;
    if (up) line.removeAttribute('aria-label'); else line.setAttribute('aria-label', last ? `${S.nav.chat}：${wordsOf(last)}` : S.nav.chat);
    fix.hidden = !up?.label; fix.textContent = up?.label ?? '';
  }
  line.addEventListener('click', () => (up?.more ?? read)());
  fix.addEventListener('click', () => up?.go?.());
  draw();
  return {
    /** Another day has begun. */
    redate: draw,
    /** The newest of these lines that has words; null when there are none. */
    said(m) { if (m === null) last = null; else if (wordsOf(m)) last = m; draw(); },
    /** `{ text, label, go, more, busy }`: what is up, the button, and where a press on the words leads; null when all is well. */
    trouble(u) { up = u; draw(); },
  };
}
