/**
 * The dressing page: what Coopanion's has, with the live body as its preview, since Coo stands on the page's edge and
 * puts each pick on at once. A figure pack comes in as a zip, checked by Coopanion's own reader (/pet/packs.js).
 */
import { HEADS, GLASSES, NECKS, PALETTES, SIDES, mini, normalizeSkin, wear } from '/web/coo/coo.js';
import { redraw } from './focus.js';
import { createSections } from './sections.js';
import { head } from './settings.js';
import { esc } from './talk.js';
import { T as S } from './text.js';

const CROP = { palette: '18 18 220 220', head: '18 -72 220 220', side: '-52 -4 220 220', glasses: '28 7 220 220', neck: '32 84 220 220' };
const LISTS = { head: HEADS, side: SIDES, glasses: GLASSES, neck: NECKS };
const nameOf = (n) => S.of(n) ?? '';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function createDress({ stage, icons, store, close, wearSkin, sheet, savePack, removePack }) {
  const el = document.createElement('div');
  el.className = 'page dress-sheet'; el.dataset.page = 'dress';
  el.innerHTML = `<div class="p-bar"><div class="tabs" role="tablist"></div></div><div class="p-body scroll"></div>
    <input type="file" accept=".zip,application/zip" hidden>`;
  el.prepend(head(S.nav.dress, icons, close, `<button class="p-act" type="button" data-save aria-label="${S.save}">${icons.star}</button>`));
  const sections = createSections(el.querySelector('.tabs'), el.querySelector('.p-body')), file = el.querySelector('input');
  const skin = () => store.get().skin;

  const card = ({ html, label, on, cls = '', pick }) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = `opt ${cls}`; b.setAttribute('aria-pressed', String(!!on));
    b.innerHTML = `${html}<span></span>`; b.lastChild.textContent = label;
    b.addEventListener('click', () => { pick(); if (!cls.includes('import')) draw(); });
    return b;
  };
  const grid = (cards, wide) => { const n = document.createElement('div'); n.className = `grid ${wide ? 'wide' : ''}`; n.append(...cards); return n; };
  const thumb = (src) => `<img src="${esc(src)}" alt="" loading="lazy" draggable="false">`;
  const cooSvg = (crop, s) => { const p = PALETTES.find((x) => x.id === s.palette) ?? PALETTES[0]; return `<svg viewBox="${crop}" aria-hidden="true" style="--sl-ink:${p.l[0]};--sl-eye:${p.l[1]};--sd-ink:${p.d[0]};--sd-eye:${p.d[1]}">${mini('neutral', s)}</svg>`; };
  const faceOf = (s) => (s.figure === 'coo' ? cooSvg(CROP.palette, normalizeSkin(s)) : thumb(lookThumb(s)));

  const draw = () => redraw(el, paint);
  function paint() {
    const s = skin(), pack = stage.packs.find((p) => p.id === s.figure), looks = store.get().looks;
    el.querySelector('[data-save]').setAttribute('aria-pressed', String(looks.some((l) => same(l.skin, s))));
    const figures = [
      ...stage.packs.map((p) => card({ html: p.id === 'coo' ? cooSvg(CROP.palette, normalizeSkin(s)) : thumb(p.base + p.thumb), cls: 'swatch', label: nameOf(p.name), on: p.id === s.figure, pick: () => wearSkin({ ...s, figure: p.id, scheme: store.get().schemes[p.id] ?? firstScheme(p) }) })),
      card({ html: '<svg viewBox="0 0 52 52" aria-hidden="true"><path d="M26 15v22M15 26h22"/></svg>', cls: 'import', label: S.import, pick: () => file.click() }),
    ];
    const size = document.createElement('label');
    size.className = 'slide';
    size.innerHTML = `<input type="range" aria-label="${S.size}" min="60" max="160" step="5" value="${Math.round(store.get().scale * 100)}"><output></output>`;
    const range = size.firstChild, fill = () => { size.lastChild.textContent = `${range.value}%`; range.style.setProperty('--at', `${range.value - 60}%`); };
    range.addEventListener('input', () => { fill(); store.set({ scale: range.value / 100 }); stage.setSize(range.value / 100); });
    fill();
    sections.draw([
      ...(looks.length ? [{ name: S.saved, nodes: [grid(looks.map((l) => card({ html: faceOf(l.skin), cls: 'swatch', label: l.name, on: same(l.skin, s), pick: () => wearSkin(l.skin) })))] }] : []),
      { name: S.figure, nodes: [grid(figures), ...(pack?.removable ? [gone(pack)] : [])] },
      { name: S.size, nodes: [size] },
      ...(!pack || pack.id === 'coo' ? cooAxes(normalizeSkin(s)) : packAxes(pack, s)),
    ]);
  }
  /** An imported figure can go again. */
  function gone(pack) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'd-pill gone', textContent: S.removePack(nameOf(pack.name)) });
    b.addEventListener('click', () => sheet({ title: S.removePack(nameOf(pack.name)), text: S.removePackText, ok: S.removeGo, async go() {
      store.set({ looks: store.get().looks.filter((l) => l.skin.figure !== pack.id) });
      wearSkin({ ...skin(), figure: 'coo' }); await removePack(pack.id); await stage.listPacks(); draw();
    } }));
    return b;
  }
  const firstScheme = (p) => p.presets[0]?.id ?? p.axes.map((a) => a.options[0].id).join('-');
  function cooAxes(c) {
    const axes = stage.packs.find((p) => p.id === 'coo').axes, bare = { ...c, head: 'none', side: 'none', glasses: 'none', neck: 'none' };
    const label = (axis, id) => nameOf(axes.find((a) => a.id === axis)?.options.find((o) => o.id === id)?.name) || id;
    return [
      { name: S.palette, nodes: [grid(PALETTES.map((p) => card({ html: cooSvg(CROP.palette, { ...bare, palette: p.id }), cls: 'swatch', label: label('palette', p.id), on: p.id === c.palette, pick: () => wearSkin({ ...c, palette: p.id }) })))] },
      ...['head', 'side', 'glasses', 'neck'].map((slot) => ({ name: S[slot], nodes: [grid(LISTS[slot].map((id) => card({ html: cooSvg(CROP[slot], wear(bare, slot, id)), cls: 'swatch', label: label(slot, id), on: id === c[slot], pick: () => wearSkin(wear(c, slot, id)) })))] })),
    ];
  }
  function packAxes(pack, s) {
    const picks = picksOf(pack, s.scheme);
    return pack.axes.flatMap((a, i) => (a.options.length < 2 ? [] : [{
      name: nameOf(a.name),
      nodes: [grid(a.options.map((o) => card({ html: o.thumb ? thumb(pack.base + o.thumb) : o.accent ? `<i class="dot-pick" style="background:${esc(o.accent)}"></i>` : '', label: nameOf(o.name), on: picks[i] === o.id, pick: () => wearSkin({ ...s, scheme: picks.map((p, j) => (j === i ? o.id : p)).join('-') }) })), !a.options.some((o) => o.thumb))],
    }]));
  }
  const picksOf = (pack, scheme) => { const preset = pack.presets.find((p) => p.id === scheme), parts = String(scheme ?? '').split('-'); return pack.axes.map((a, i) => (preset ? preset.pick[a.id] : a.options.some((o) => o.id === parts[i]) ? parts[i] : a.options[0].id)); };
  function lookThumb(s) { const p = stage.packs.find((x) => x.id === s.figure); if (!p) return ''; const picks = picksOf(p, s.scheme); return p.base + (p.axes[0]?.options.find((o) => o.id === picks[0])?.thumb ?? p.thumb); }

  el.querySelector('[data-save]').addEventListener('click', () => {
    const s = skin(), looks = store.get().looks;
    if (looks.some((l) => same(l.skin, s))) return;
    store.set({ looks: [...looks, { name: `${nameOf(stage.packs.find((p) => p.id === s.figure)?.name)} ${looks.length + 1}`, skin: s }] });
    stage.do('happy'); draw();
  });

  /* ---------- importing a pack ---------- */
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    if (!savePack) { sheet({ title: S.importTitle, text: S.importPreview }); return; }
    const busy = sheet({ title: S.importReading, plain: true });
    try {
      const { filesFromZip, readManifest, files, PACK_DEPTH, MANIFEST_FILE } = await import('/pet/packs.js');
      const all = filesFromZip(new Uint8Array(await f.arrayBuffer()));
      if (typeof all === 'string') throw new Error(all);
      const roots = [...new Set(all.filter((x) => x.path.split('/').pop() === MANIFEST_FILE && x.path.split('/').length <= PACK_DEPTH + 1).map((x) => x.path.slice(0, -MANIFEST_FILE.length)))].filter((r, _, a) => !a.some((o) => o !== r && r.startsWith(o)));
      busy();
      if (!roots.length) { sheet({ title: S.importNone, text: S.importNoneText(PACK_DEPTH) }); return; }
      for (const root of roots) {
        const own = all.filter((x) => x.path.startsWith(root)).map((x) => [x.path.slice(root.length), x.bytes]);
        for (const [p, b] of own) files.set(`/in/${p}`, b);
        const skipped = [], m = readManifest('/in', false, skipped);
        for (const [p] of own) files.delete(`/in/${p}`);
        if (typeof m === 'string') { sheet({ title: S.importFailed, text: m }); continue; }
        const had = stage.packs.find((p) => p.id === m.id);
        const url = m.thumb ? URL.createObjectURL(new Blob([own.find(([p]) => p === m.thumb)?.[1] ?? new Uint8Array()])) : null;
        sheet({
          title: nameOf(m.name), picture: url, text: [`${S.version} ${m.version}${m.author ? ` · ${m.author}` : ''}`, S.importWhat(m.axes.length, m.vocab.length, Object.keys(m.sounds).length), skipped.length && S.importSkipped(skipped.length), had && S.importExists(m.version)].filter(Boolean).join('\n'),
          ok: had ? S.importReplace : S.importGo,
          go: async () => {
            await savePack(m, own);
            await stage.listPacks();
            wearSkin({ ...skin(), figure: m.id, scheme: firstScheme(stage.packs.find((x) => x.id === m.id)) });
            draw();
          },
        });
      }
    } catch (err) { busy(); sheet({ title: S.importFailed, text: String(err?.message ?? err) }); }
  });
  /** What is picked of the figure's axes, as the bot reads it. */
  function picked() {
    const s = skin(), pack = stage.packs.find((p) => p.id === s.figure);
    if (!pack) return [];
    const c = normalizeSkin(s), picks = pack.id === 'coo' ? pack.axes.map((a) => c[a.id]) : picksOf(pack, s.scheme);
    return pack.axes.flatMap((a, i) => { const o = a.options.find((x) => x.id === picks[i]); return o && o.id !== 'none' ? [`${nameOf(a.name)}:${nameOf(o.name)}`] : []; });
  }
  return { el, draw, picked, face: () => faceOf(skin()) };
}
