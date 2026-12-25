/**
 * The dressing page, after Coopanion's (Coopanion#995) on a screen a hand wide. Coo itself is the figure on the stage: it
 * stands on a podium over the page, or beside it in a wide window, and shows the look being put together (draft.js); it
 * wears that look for good, and the bot hears of it, once 「换上装扮」 is pressed. Leaving the page takes it off again and
 * keeps the draft for as long as the app runs.
 *
 * Two dials (dial.js): one turns through the parts, the other through what there is for the part in its middle, tried on
 * as it comes past. A piece with colours of its own has a third, small one.
 */
import { ACC_COLORS, LINKED, NO_BODY, PALETTES, ROLES, SLOTS, mini, normalizeSkin } from '/web/coo/coo.js';
import { createDial } from './dial.js';
import { button, esc, head, make } from './dom.js';
import { NOTHING, createDraft, picksOf, randomSkin, sameLook, slotsOf } from './draft.js';
import { icons } from './icons.js';
import { importPack } from './packs.js';
import { sheet } from './sheet.js';
import { T as S } from './text.js';

const CROP = { palette: '18 18 220 220', head: '18 -72 220 220', side: '-52 -4 220 220', glasses: '28 7 220 220', neck: '32 84 220 220' };
const BARE = { head: NOTHING, side: NOTHING, glasses: NOTHING, neck: NOTHING };
/** The sizes on the scale, in percent. */
const SIZES = Array.from({ length: 21 }, (_, i) => 60 + i * 5);
/** What comes past the middle of a dial is put on once it stays there this long: a quick turn does not flash them all. */
const TRY_MS = 110;
const nameOf = (n) => S.of(n) ?? '';

/** `tryOn(skin)`: Coo shows it without wearing it, null for what it wears. `worn()`: a look was put on for good. */
export function createDress({ stage, tools, store, sfx, buzz, close, tryOn, wearSkin, worn, platform }) {
  const el = make('div', { className: 'page dress', innerHTML: `<div class="w-body scroll"></div>
    <div class="w-acts"><button class="d-pill" type="button" data-revert>${S.revert}</button><button class="d-pill primary" type="button" data-wear>${icons.check}<span></span></button></div>
    <input type="file" accept=".zip,application/zip" hidden>` });
  const star = button({ className: 'p-act', innerHTML: icons.star }, save);
  star.dataset.save = '';
  el.dataset.page = 'dress'; el.prepend(head(S.nav.dress, close, star));
  const $ = (s) => el.querySelector(s), file = $('input'), title = $('h2'), more = make('div', { className: 'w-more' }), go = $('[data-wear]'), revert = $('[data-revert]');

  title.after(more); // in the title's place, so that the page is as high with it as without

  /* ---------- the look ---------- */
  const wearing = () => { const { skin, scale } = store.get(); return { skin, scale }; };
  const draft = createDraft(wearing(), () => { show(); paint(); });
  const skin = () => draft.now.skin, pack = (s = skin()) => stage.packs.find((p) => p.id === s.figure) ?? stage.packs[0];
  /** The page is open, and so Coo shows the draft. */
  let on = false, tried = 0;
  function show() {
    if (!on) return;
    stage.setSize(draft.now.scale);
    clearTimeout(tried);
    tried = setTimeout(() => tryOn(skin()), TRY_MS);
  }
  function wear() {
    const { skin: s, scale } = draft.now;
    clearTimeout(tried);
    store.set({ scale }); wearSkin(s);
    draft.wore({ skin: s, scale }); worn();
    sfx.play('sparkle', 'ui'); buzz(12); stage.do('happy');
    paint();
  }

  /* ---------- pictures ---------- */
  const thumb = (src) => `<img src="${esc(src)}" alt="" draggable="false">`;
  const coo = (crop, s) => { const p = PALETTES.find((x) => x.id === s.palette) ?? PALETTES[0]; return `<svg class="coo-pic" viewBox="${crop}" aria-hidden="true" style="--sl-ink:${p.l[0]};--sl-eye:${p.l[1]};--sd-ink:${p.d[0]};--sd-eye:${p.d[1]}">${mini('neutral', s)}</svg>`; };
  function faceOf(s) {
    if (s.figure === 'coo') return coo(CROP.palette, normalizeSkin(s));
    const p = stage.packs.find((x) => x.id === s.figure), a = p?.axes[0];
    return p ? thumb(p.base + (a?.options.find((o) => o.id === picksOf(p, s.scheme)[a.id])?.thumb ?? p.thumb)) : icons.shirt;
  }
  /** What option `o` of a part looks like, for Coo on what else it has on; a word where a pack shows nothing for it. */
  function pictureOf(slot, o) {
    if (pack().id === 'coo') { const s = slot.pick(o.id); return coo(CROP[slot.id] ?? CROP.palette, slot.id === 'palette' ? { ...s, ...BARE } : s); }
    return o.thumb ? thumb(pack().base + o.thumb) : o.accent ? `<i class="dot-pick" style="background:${esc(o.accent)}"></i>` : `<b>${esc(nameOf(o.name))}</b>`;
  }

  /* ---------- the parts: each { key, name, pic, items, at, pick(i) } ---------- */
  /** A look not among the favourites keeps its place on their dial while that is turned. */
  let loose = null;
  const looks = () => store.get().looks, saved = () => looks().findIndex((l) => sameLook(l.skin, skin()));
  function parts() {
    const p = pack(), s = skin(), all = looks(), known = saved();
    if (known < 0) loose = s;
    const rows = [...(loose ? [{ name: S.unsaved, skin: loose, cls: 'loose' }] : []), ...all];
    return [
      { key: 'size', name: S.size, pic: `<b>${Math.round(draft.now.scale * 100)}</b>`, ruler: true, items: SIZES.map((n) => ({ key: n, value: n, label: `${n}%`, name: n % 20 ? '' : String(n), html: '', cls: n % 20 ? '' : 'big' })), at: SIZES.reduce((b, n, i) => (Math.abs(n - draft.now.scale * 100) < Math.abs(SIZES[b] - draft.now.scale * 100) ? i : b), 0), pick: (i) => ({ scale: SIZES[i] / 100 }) },
      { key: 'saved', name: S.saved, pic: icons.star, items: rows.map((l, i) => ({ key: `${i} ${l.name}`, label: l.name, name: l.name.split(' · ').at(-1), html: faceOf(l.skin), cls: l.cls })), at: known < 0 ? 0 : known + (loose ? 1 : 0), pick: (i) => ({ skin: rows[i].skin }) },
      { key: 'figure', name: S.figure, pic: faceOf(s), items: stage.packs.map((x) => ({ key: x.id, label: nameOf(x.name), html: x.id === 'coo' ? coo(CROP.palette, normalizeSkin(s)) : thumb(x.base + x.thumb) })), at: stage.packs.indexOf(p), pick: (i) => ({ skin: figure(stage.packs[i]) }) },
      ...slotsOf(p, s).filter((a) => a.options.length > 1).map((a) => {
        const picked = a.options.find((o) => o.id === a.picked) ?? a.options[0];
        return { key: a.id, name: p.id === 'coo' && S[a.id] || nameOf(a.name), pic: pictureOf(a, picked), items: a.options.map((o) => ({ key: o.id, label: nameOf(o.name) || o.id, html: pictureOf(a, o), cls: !o.thumb && !o.accent && p.id !== 'coo' ? 'word' : '' })), at: a.options.indexOf(picked), pick: (i) => ({ skin: a.pick(a.options[i].id) }) };
      }),
    ];
  }
  /** Another figure in the look it last had. */
  const figure = (p) => ({ ...skin(), figure: p.id, ...(p.id !== 'coo' && { scheme: store.get().schemes[p.id] ?? firstScheme(p) }) });
  const firstScheme = (p) => p.presets[0]?.id ?? p.axes.map((a) => a.options[0].id).join('-');

  /* ---------- the dials ---------- */
  let part = 'saved', list = [], turn = 0, channel = 'main';
  const here = () => list.find((x) => x.key === part) ?? list[1];
  const click = () => { sfx.play('tick', 'ui'); buzz(4); };
  const pick = (i) => { click(); draft.edit(here().pick(i), `${part} ${turn}`); };
  const rest = () => { turn++; };
  const ways = createDial({ label: S.parts, cls: 'parts', onTurn: (i) => { click(); part = list[i].key; if (part === 'saved' && saved() >= 0) loose = null; channel = 'main'; paint(); }, onRest: rest });
  const tiles = createDial({ label: '', cls: 'picks', onTurn: pick, onRest: rest });
  const scale = createDial({ label: S.size, cls: 'ruler', ruler: true, onTurn: pick, onRest: rest });
  const dots = createDial({ label: S.colour, cls: 'dots', onTurn: (i) => { click(); draft.edit({ skin: dye(colours()[i].id) }, `dye ${turn}`); }, onRest: rest });
  const read = make('output'), sizes = make('div', { className: 'w-scale' }, read, scale.el);
  $('.w-body').append(tiles.el, sizes, ways.el);

  /* the colours of the piece worn on a part of Coo's */
  const piece = () => (pack().id === 'coo' && SLOTS.includes(part) ? normalizeSkin(skin())[part] : null);
  const colours = () => [...LINKED.filter((l) => !(l.id === 'body' && NO_BODY[part])), ...ACC_COLORS];
  const dye = (id) => { const s = normalizeSkin(skin()); return { ...s, colors: { ...s.colors, [part]: { ...s.colors[part], [channel]: id } } }; };
  function paintMore() {
    const id = piece(), p = pack();
    if (id) {
      more.classList.remove('pills');
      const roles = ROLES[id] ?? [];
      if (roles.length && !roles.includes(channel)) channel = roles[0];
      const all = colours(), name = channel === 'main' ? S.mainColour : S.accentColour;
      if (!dots.el.isConnected) more.replaceChildren(button({ className: 'w-chip' }, () => { click(); channel = channel === 'main' ? 'acc' : 'main'; paint(); }), dots.el);
      const chip = more.firstChild;
      chip.textContent = roles.length ? name : S.colour; chip.disabled = roles.length < 2; chip.classList.toggle('two', roles.length > 1);
      if (roles.length > 1) chip.setAttribute('aria-label', S.otherColour(name)); else chip.removeAttribute('aria-label');
      dots.el.inert = !roles.length; more.classList.toggle('idle', !roles.length);
      dots.set(all.map((c) => ({ key: c.id, label: S.colours[c.id], name: '', html: '', cls: c.l ? '' : `linked ${c.id}`, vars: c.l ? { '--dl': c.l, '--dd': c.d } : {} })), Math.max(0, all.findIndex((c) => c.id === normalizeSkin(skin()).colors[part][channel])));
    } else {
      more.classList.remove('idle'); more.classList.add('pills');
      const pill = (textContent, press) => button({ className: 'w-chip', textContent }, press);
      more.replaceChildren(...(part === 'figure' ? [pill(S.importPack, () => file.click()), ...(p?.removable ? [pill(S.removePack(nameOf(p.name)), () => gone(p))] : [])] : []));
    }
    more.hidden = !more.children.length;
    title.classList.toggle('unseen', !more.hidden);
  }

  function paint() {
    if (!stage.packs.length) return;
    list = parts();
    const it = here(), ruler = !!it.ruler, starred = saved() >= 0;
    part = it.key;
    ways.set(list.map((x) => ({ key: x.key, label: x.name, html: x.pic })), list.indexOf(it));
    tiles.el.hidden = ruler; sizes.hidden = !ruler;
    const dial = ruler ? scale : tiles;
    dial.el.setAttribute('aria-label', it.name); dial.set(it.items, it.at);
    if (ruler) read.textContent = it.items[it.at].label;
    paintMore();
    star.setAttribute('aria-pressed', String(starred)); star.setAttribute('aria-label', starred ? S.unsave(looks()[saved()].name) : S.save);
    go.disabled = revert.disabled = !draft.dirty; go.lastChild.textContent = draft.dirty ? S.wear : S.wearingIt; go.setAttribute('aria-label', go.textContent);
    undo.disabled = !draft.canUndo; redo.disabled = !draft.canRedo; random.disabled = !pack()?.axes.some((a) => a.options.length > 1);
  }

  /* ---------- the buttons ---------- */
  const tool = (innerHTML, label, press) => { const b = button({ innerHTML, label }, () => { click(); press(); }); tools.append(b); return b; };
  const undo = tool(icons.undo, S.undo, () => draft.undo()), redo = tool(icons.redo, S.redo, () => draft.redo());
  const random = tool(icons.shuffle, S.random, () => { draft.edit({ skin: randomSkin(pack(), skin()) }); stage.cue('cheer'); });
  revert.addEventListener('click', () => { click(); draft.revert(); });
  go.addEventListener('click', wear);
  function save() {
    const i = saved(), all = looks(), p = pack(), first = slotsOf(p, skin())[0], base = [nameOf(p.name), nameOf(first?.options.find((o) => o.id === first.picked)?.name)].filter(Boolean).join(' · ');
    let name = base;
    for (let n = 2; all.some((l) => l.name === name); n++) name = `${base} ${n}`;
    store.set({ looks: i >= 0 ? all.filter((_, n) => n !== i) : [...all, { name, skin: skin() }] });
    if (i < 0) { loose = null; stage.do('happy'); }
    click(); paint();
  }
  /** An imported figure can go again. */
  function gone(p) {
    sheet({ title: S.removePack(nameOf(p.name)), text: S.removePackText, ok: S.removeGo, async go() {
      store.set({ looks: looks().filter((l) => l.skin.figure !== p.id) });
      const { skin: s, scale } = wearing(), next = s.figure === p.id ? { ...s, figure: 'coo' } : s;
      if (next !== s) wearSkin(next); else tryOn(null);
      loose = null; draft.wore({ skin: next, scale }, true);
      try { await platform.removePack(p.id); await stage.listPacks(); } catch (err) { console.warn(err); sheet({ title: S.removeFailed, text: String(err?.message ?? err) }); }
      paint();
    } });
  }

  file.addEventListener('change', () => {
    const f = file.files[0];
    file.value = '';
    if (f) void importPack(f, { platform, have: (id) => stage.packs.some((p) => p.id === id), async added(id) {
      await stage.listPacks();
      draft.edit({ skin: { ...skin(), figure: id, scheme: firstScheme(stage.packs.find((x) => x.id === id)) } });
      paint();
    } });
  });
  /** What is picked of the axes of the figure Coo wears, as the bot reads it. */
  function picked() {
    const { skin: s } = wearing(), p = stage.packs.find((x) => x.id === s.figure);
    return p ? slotsOf(p, s).flatMap((a) => { const o = a.options.find((x) => x.id === a.picked); return o && o.id !== NOTHING ? [`${nameOf(a.name)}:${nameOf(o.name)}`] : []; }) : [];
  }
  return {
    el, picked, face: () => faceOf(wearing().skin),
    /** How high the page is with everything in it. */
    get height() { return [...el.children, ...$('.w-body').children].reduce((n, x) => n + (x.matches('.w-body') || getComputedStyle(x).position === 'absolute' ? 0 : x.offsetHeight), 0); },
    /** The page is opened, at the favourites unless a look is half done, or drawn anew in another window: Coo shows the draft. */
    enter() { draft.wore(wearing()); if (!on) { turn++; if (!draft.dirty) part = 'saved'; } on = true; paint(); if (draft.dirty) show(); },
    /** Left: Coo is back in what it wears. */
    leave() { if (!on) return; on = false; clearTimeout(tried); if (draft.dirty) tryOn(null); stage.setSize(store.get().scale); },
    /** The figure tried on does not run: what Coo wears is back. */
    refused() { draft.wore(wearing(), true); tryOn(null); paint(); },
  };
}
