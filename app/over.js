/** Coo over another app: going there and coming back, the system's yes it needs, and the preview's stand-ins for that app and for a notification. */
import { measure } from './edges.js';
import { sheet } from './sheet.js';
import { esc } from './talk.js';
import { T as S } from './text.js';

/** Coo is a guest there and smaller than at home. */
const GUEST = .72;
const $ = (s) => document.querySelector(s);

export function createOver({ scripted, stage, panel, talk, buttons, frames, platform, store, link, front, buzz, blur, face, apply, stay, redraw, quiet }) {
  let on = false, leftAt = 'talk';
  function set(to) {
    if (to === on) return;
    if (to) { leftAt = panel.page === 'connect' ? 'settings' : panel.page; panel.show('talk'); blur(); }
    on = to;
    document.body.classList.toggle('floating', on); document.documentElement.classList.toggle('over', on && !scripted); measure();
    buttons.close(); talk.setQuiet(!on && quiet()); talk.moved();
    stage.setSize(store.get().scale * (on ? GUEST : 1));
    if (scripted) { talk.clear(); otherApp(); } else if (!on) { frames.reset(); panel.show(leftAt); }
  }
  platform.on('floating', (to) => { set(to); link.presence(front()); });
  /** `floating` turned on: the system has to allow it, on a page of its own settings. */
  async function allow() {
    const ok = platform.floats || await new Promise((resolve) => sheet({ title: S.floating, text: S.floatAllow, ok: S.floatGo, go: () => resolve(platform.allowFloat()), closed: () => resolve(null) }));
    if (ok) platform.floats = true;
    apply({ floating: !!ok }); stay(); redraw();
    if (ok === false) sheet({ title: S.floating, text: S.floatDenied });
  }
  function otherApp() {
    if (!$('#other').firstChild) $('#other').innerHTML = `<i class="t"></i>${'<i></i>'.repeat(4)}<i style="width:62%"></i><i class="p"></i>${'<i></i>'.repeat(5)}<i style="width:40%"></i>`;
    $('#other').hidden = !on;
  }
  /** A line that comes while the phone is locked. */
  function notify(words) {
    const b = $('#banner');
    b.innerHTML = `<span class="face">${face()}</span><div><b>Coo</b><p>${esc(words)}</p></div><time>${S.now}</time>`;
    b.hidden = false; void b.offsetWidth; b.classList.add('on'); buzz([20, 60, 20]);
    const off = () => { b.classList.remove('on'); setTimeout(() => { b.hidden = true; }, 260); };
    b.onclick = () => { off(); set(false); panel.show('talk'); talk.say([{ text: words, actions: ['wave'] }]); };
    setTimeout(off, 5200);
  }
  return { set, allow, notify, get on() { return on; } };
}
