/** The app's own questions, one over the other if it comes to that; what Coo itself asks is in its bubble (talk.js). */
import { modal } from './focus.js';
import { esc } from './talk.js';
import { T as S } from './text.js';

const open = [];
/** `go` on yes, `closed` on anything else. `plain`: nothing to answer, it stays until the function this gives back is called. */
export function sheet({ title, text, picture, ok, go, closed, plain }) {
  const el = document.createElement('div');
  el.className = 'ask-sheet';
  el.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">${picture ? `<img src="${picture}" alt="">` : ''}<h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${plain ? '<span class="spin"></span>' : `<div class="d-row">${go ? `<button type="button" class="d-pill">${S.cancel}</button>` : ''}<button type="button" class="d-pill primary">${ok ?? S.ok}</button></div>`}</div>`;
  const away = modal(el, el.firstChild), close = () => { const i = open.indexOf(no); if (i >= 0) open.splice(i, 1); away(); };
  const no = () => { close(); closed?.(); };
  open.push(no);
  if (!plain) {
    const bs = el.querySelectorAll('.d-pill');
    bs[bs.length - 1].addEventListener('click', async () => { if (!go) { no(); return; } close(); await go(); });
    if (go) bs[0].addEventListener('click', no);
    el.addEventListener('click', (e) => { if (e.target === el) no(); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') no(); });
  }
  return close;
}
/** Android's back: answers the topmost with no; false when none is open. */
export function dismiss() { const no = open.at(-1); no?.(); return !!no; }
