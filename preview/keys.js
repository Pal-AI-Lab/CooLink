/** 手机的键盘:点得动,把字写进画面里正在写的那一格。中文先备了几句在候选栏里,也可以直接用电脑键盘打。 */
const LETTERS = ['qwertyuiop', 'asdfghjkl', '⇧zxcvbnm⌫'], MARKS = ['1234567890', '-/：；（）@“”', '⇧。，、？！.⌫'], DIGITS = ['123', '456', '789', '.0⌫'];
const READY = ['你好呀', '今天有点累', '跳个舞吧', '晚上七点要出门', '电脑上的导出跑完了吗？'];
const HIDE = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** `field()`:正在写的那一格。`hide()`:键盘收起来。 */
export function createKeys({ el, field, hide }) {
  let shift = false, marks = false, digits = false;
  function type(text) {
    const n = field(); if (!n) return;
    const win = n.ownerDocument.defaultView;
    if (text === '⌫') { if (n.selectionStart === n.selectionEnd) { if (!n.selectionStart) return; n.setSelectionRange(n.selectionStart - ([...n.value.slice(0, n.selectionStart)].pop().length), n.selectionEnd); } n.setRangeText(''); } else {
      const room = n.maxLength > 0 ? n.maxLength - n.value.length + (n.selectionEnd - n.selectionStart) : Infinity;
      if (room <= 0) return;
      n.setRangeText(text.slice(0, room), n.selectionStart, n.selectionEnd, 'end');
    }
    n.dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text, inputType: text === '⌫' ? 'deleteContentBackward' : 'insertText' }));
  }
  function enter() {
    const n = field(); if (!n) return;
    const win = n.ownerDocument.defaultView, go = n.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    if (go && n.matches('input')) { if (n.form) n.form.requestSubmit(); else n.blur(); }
  }
  function draw() {
    const rows = digits ? DIGITS : marks ? MARKS : LETTERS, key = (k) => `<button type="button" data-k="${k}"${'⇧⌫'.includes(k) ? ` class="fn"${k === '⇧' && shift ? ' data-on' : ''}` : ''}>${shift && !marks ? k.toUpperCase() : k}</button>`;
    el.innerHTML = `<div class="k-ready">${digits ? '<span></span>' : `<div>${READY.map((t) => `<button type="button" data-say="${t}">${t}</button>`).join('')}</div>`}<button type="button" data-do="hide" aria-label="收起键盘">${HIDE}</button></div>
      ${rows.map((r) => `<div class="k-row">${[...r].map(key).join('')}</div>`).join('')}
      ${digits ? '<div class="k-row"><button type="button" class="go" data-do="enter">完成</button></div>' : `<div class="k-row"><button type="button" class="fn" data-do="marks">${marks ? 'ABC' : '123'}</button><button type="button" data-k="，">，</button><button type="button" class="space" data-k=" ">空格</button><button type="button" data-k="。">。</button><button type="button" class="go" data-do="enter">${field()?.matches('textarea') ? '发送' : '完成'}</button></div>`}`;
    el.classList.toggle('digits', digits);
  }
  // 按键不能把光标从那一格里带走
  el.addEventListener('mousedown', (e) => e.preventDefault());
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const { k, say, do: act } = b.dataset;
    if (say) type(say); else if (act === 'hide') hide(); else if (act === 'enter') enter(); else if (act === 'marks') { marks = !marks; draw(); } else if (k === '⇧') { shift = !shift; draw(); } else if (k) { type(shift && /[a-z]/.test(k) ? k.toUpperCase() : k); if (shift) { shift = false; draw(); } }
  });
  return { open() { digits = field()?.inputMode === 'numeric'; marks = shift = false; draw(); } };
}
