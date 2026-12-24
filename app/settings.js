/**
 * The settings page and the computers page. A setting is its name, its control and a line on what the choice means; names
 * and lines are the ones Coopanion's 「习惯」 page uses. A row with a switch is pressed anywhere, as on any phone.
 */
import { redraw } from './focus.js';
import { esc } from './talk.js';
import { T as S } from './text.js';

const el = (cls, html = '', tag = 'div') => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };
const button = (cls, html, go) => { const b = el(cls, html, 'button'); b.type = 'button'; b.addEventListener('click', go); return b; };
const sec = (title, ...nodes) => { const s = el('sec', `<h3>${title}</h3>`, 'section'); s.append(...nodes); return s; };

/** The top of a page: its name, and the cross that puts it away. */
export const head = (name, icons, close, more = '') => { const h = el('p-head', `<h2>${name}</h2>${more}<button class="p-close" type="button" aria-label="${S.close}">${icons.cross}</button>`, 'header'); h.lastChild.addEventListener('click', close); return h; };

export function createSettings({ icons, store, link, apply, open, close, can, version }) {
  const page = el('page settings', '<div class="p-body scroll"></div>');
  page.prepend(head(S.nav.settings, icons, close));
  page.dataset.page = 'settings';
  const body = page.lastChild;
  const words = (name, hint) => `<span class="w"><b>${name}</b>${hint ? `<small>${hint}</small>` : ''}</span>`;
  const toggle = (name, on, hint, flip, off = false) => { const r = button('set', `${words(name, hint)}<span class="switch"><i></i></span>`, () => { flip(); draw(); }); r.setAttribute('role', 'switch'); r.setAttribute('aria-checked', String(on)); r.disabled = off; return r; };
  const flag = (name, key, hint) => toggle(name, store.get()[key], hint, () => apply({ [key]: !store.get()[key] }));
  /** `hint` says what the choice in force means. */
  const pick = (name, values, key, hint = '') => {
    const r = el('set stack', `<b>${name}</b><div class="seg" role="radiogroup" aria-label="${name}"></div>${hint ? `<small>${hint}</small>` : ''}`), box = r.querySelector('.seg');
    for (const [id, label] of Object.entries(values)) { const b = button('', label, () => { apply({ [key]: id }); draw(); }), on = id === store.get()[key]; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); box.append(b); }
    return r;
  };

  const draw = () => redraw(body, paint);
  function paint() {
    const p = store.get(), { phase, computer } = link.state, up = phase === 'connected', top = body.scrollTop, computers = link.lives === 'computer', pause = up ? [flag(S.pauseCoo, 'paused', S.pauseHint)] : [];
    const user = el('set', `${words(S.callMe, computers ? S.callMeHint : S.callMeAlone)}<input class="text" maxlength="20" placeholder="${S.callMeNone}" enterkeyhint="done" aria-label="${S.callMe}">`, 'label'), name = user.querySelector('input');
    name.value = p.user;
    name.addEventListener('change', () => apply({ user: name.value.trim() }));
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
    const font = el('set stack', `<b>${S.fontSize}</b><span class="slide"><input type="range" aria-label="${S.fontSize}" min="80" max="160" step="5" value="${Math.round(p.font * 100)}"><output></output></span>`), range = font.querySelector('input');
    const fill = () => { font.querySelector('output').textContent = `${range.value}%`; range.style.setProperty('--at', `${(range.value - 80) / .8}%`); };
    range.addEventListener('input', () => { fill(); apply({ font: range.value / 100 }); });
    fill();
    body.replaceChildren(
      ...(computers ? [sec(S.computer,
        button('set', `${words(up ? S.current : S.computer)}<span class="to">${esc(up ? computer.name : phase === 'connecting' ? S.connecting : S.connectComputer)}${icons.next}</span>`, () => open('connect')),
        // Coopanion turns computer use on only once its risks were read and accepted on that computer; until then the phone does not either
        ...(up && p.hasCua ? [toggle(S.cua, p.cua, p.cuaConfirmed ? S.cuaHint : S.cuaFirst, () => apply({ cua: !p.cua }), !p.cuaConfirmed)] : []),
        ...pause)] : []),
      sec(S.behavior, pick(S.roam, S.roams, 'roam'), pick(S.wake, S.wakes, 'wake', S.wakeHints[p.wake]), user, ...(computers ? [] : pause)),
      sec(S.bubbles, font),
      sec(S.display, toggle(S.night, p.theme === 'dark', '', () => apply({ theme: p.theme === 'dark' ? 'light' : 'dark' })), flag(S.sound, 'sound'), flag(S.vibrate, 'vibrate', S.vibrateHint)),
      ...(can.notify || can.float ? [sec(S.away, ...(can.notify ? [flag(S.notify, 'notify', S.notifyHint)] : []), ...(can.float ? [flag(S.floating, 'floating', S.floatingHint)] : []))] : []),
      Object.assign(document.createElement('p'), { className: 'version', textContent: `CooLink ${version}` }),
    );
    body.scrollTop = top;
  }
  return { el: page, draw };
}

export function createConnect({ icons, link, pairWith, back, scanned }) {
  const page = el('page connect', `<header class="p-head"><button class="p-back" type="button" aria-label="${S.settings}">${icons.back}</button><h2>${S.computer}</h2></header><div class="p-body scroll"></div>`);
  page.dataset.page = 'connect';
  const body = page.querySelector('.p-body');
  page.querySelector('.p-back').addEventListener('click', back);
  let found = [], run = 0, scanning = false;
  const draw = () => redraw(body, paint);
  function paint() {
    const { phase, computer } = link.state;
    body.replaceChildren();
    if (computer) {
      const c = el('where', `<div><b>${esc(computer.name)}</b><small>${esc(computer.address)}${phase === 'connected' ? '' : ` · ${phase === 'connecting' ? S.connecting : S.offline}`}</small></div>`);
      c.append(button(`d-pill ${phase === 'offline' ? 'primary' : ''}`, phase === 'offline' ? S.connect : S.disconnect, () => { if (phase === 'offline') link.connect(computer); else link.disconnect(); }));
      if (phase === 'offline') c.lastChild.setAttribute('aria-label', S.connectTo(computer.name));
      body.append(sec(phase === 'offline' ? S.lastOne : S.current, c));
    }
    const rows = found.filter((x) => x.id !== computer?.id).map((f) => { const r = el('where', `<div><b>${esc(f.name)}</b><small>${esc(f.address)}</small></div>`); r.append(button('d-pill', S.connect, () => pairWith(f))); r.lastChild.setAttribute('aria-label', S.connectTo(f.name)); return r; });
    if (scanning) rows.push(el('scan', `<span class="spin"></span>${S.scanning}`));
    const form = el('where', `<input class="text" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="${S.addressHint}" aria-label="${S.address}"><button class="d-pill" type="submit">${S.connect}</button>`, 'form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = form.firstChild.value.trim();
      if (!v) return;
      form.lastChild.disabled = true;
      const c = await link.look(v);
      form.lastChild.disabled = false;
      if (c) pairWith(c); else note.textContent = S.unreachable(v);
    });
    const note = el('scan');
    body.append(...(link.canScan ? [sec(S.found, ...rows)] : []), sec(S.byAddress, form, note, ...(scanned ? [button('d-pill', S.scan, scanned)] : [])));
  }
  return {
    el: page, draw,
    async shown() { const mine = ++run; found = []; scanning = true; draw(); await link.scan((c) => { if (mine === run) { found.push(c); draw(); } }); if (mine === run) { scanning = false; draw(); } },
  };
}
