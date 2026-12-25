/**
 * The settings page and the computers page. A setting is its name, its control and a line on what the choice means; names
 * and lines are the ones Coopanion's 「习惯」 page uses. A row with a switch is pressed anywhere, as on any phone.
 */
import { button as press, esc, head, make } from './dom.js';
import { redraw } from './focus.js';
import { icons } from './icons.js';
import { T as S } from './text.js';

const el = (className, innerHTML = '', tag = 'div') => make(tag, { className, innerHTML });
const button = (className, innerHTML, go, label) => press({ className, innerHTML, label }, go);
const sec = (title, ...nodes) => make('section', { className: 'sec' }, make('h3', { textContent: title }), ...nodes);

export function createSettings({ store, link, apply, open, close, can, version }) {
  const page = el('page settings', '<div class="p-body scroll"></div>');
  page.prepend(head(S.nav.settings, close));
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
    // not `change`: a page drawn anew under the keyboard makes that forget what was typed before
    name.addEventListener('blur', () => { const user = name.value.trim(); if (user !== store.get().user) apply({ user }); });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) name.blur(); });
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
      make('p', { className: 'version', textContent: `CooLink ${version}` }),
    );
    body.scrollTop = top;
  }
  return { el: page, draw };
}

/** An address as a Chinese keyboard may have it (full-width signs), or copied from a browser. */
const addressIn = (text) => text.normalize('NFKC').replace(/。/g, '.').replace(/\s/g, '').replace(/^\w+:\/\//, '').replace(/\/.*$/, '');

export function createConnect({ link, pairWith, back, scanned }) {
  const page = el('page connect', `<header class="p-head"><button class="p-back" type="button" aria-label="${S.nav.settings}">${icons.back}</button><h2>${S.computer}</h2></header><div class="p-body scroll"></div>`);
  page.dataset.page = 'connect';
  const body = page.querySelector('.p-body');
  page.querySelector('.p-back').addEventListener('click', back);
  let found = [], run = 0, scanning = false, why = '';
  // stays as it is while the lists over it are drawn anew
  const form = el('where', `<input class="text" inputmode="url" autocapitalize="off" autocomplete="off" placeholder="${S.addressHint}" aria-label="${S.address}"><button class="d-pill" type="submit">${S.connect}</button>`, 'form'), note = el('scan');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = addressIn(form.firstChild.value);
    if (!v) return;
    form.lastChild.disabled = true; note.textContent = S.connecting;
    const c = await link.look(v);
    form.lastChild.disabled = false; note.textContent = c ? '' : S.unreachable(v);
    // the person may have gone elsewhere meanwhile
    if (c && page.offsetParent) pairWith(c);
  });
  const typed = sec(S.byAddress, form, note, ...(scanned ? [button('d-pill', S.scan, scanned)] : []));
  body.append(typed);
  const draw = () => redraw(body, paint);
  function paint() {
    const { phase, computer } = link.state, over = [];
    if (computer) {
      const c = el('where', `<div><b>${esc(computer.name)}</b><small>${esc(computer.address)}${phase === 'connected' ? '' : ` · ${phase === 'connecting' ? S.connecting : S.offline}`}</small></div>`);
      c.append(button(`d-pill ${phase === 'offline' ? 'primary' : ''}`, phase === 'offline' ? S.connect : S.disconnect, () => { if (phase === 'offline') link.connect(computer); else link.disconnect(); }, phase === 'offline' && S.connectTo(computer.name)));
      over.push(sec(phase === 'offline' ? S.lastOne : S.current, c));
    }
    const rows = found.filter((x) => x.id !== computer?.id).map((f) => { const r = el('where', `<div><b>${esc(f.name)}</b><small>${esc(f.address)}</small></div>`); r.append(button('d-pill', S.connect, () => pairWith(f), S.connectTo(f.name))); return r; });
    if (scanning) rows.push(el('scan', `<span class="spin"></span>${S.scanning}`));
    else if (!found.length) rows.push(make('div', { className: 'scan', textContent: `${S.inTheWay[why] ?? ''}${S.foundNone}` }));
    if (link.canScan) over.push(sec(S.found, ...rows));
    for (const n of [...body.children]) if (n !== typed) n.remove();
    typed.before(...over);
  }
  return {
    el: page, draw,
    async shown() { const mine = ++run; note.textContent = ''; found = []; scanning = true; draw(); const w = await link.scan((c) => { if (mine === run) { found.push(c); draw(); } }); if (mine === run) { scanning = false; why = w; draw(); } },
  };
}
