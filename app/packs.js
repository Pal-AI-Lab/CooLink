/** A figure pack brought in as a zip: read with Coopanion's own reader (/pet/packs.js), shown to the person, and kept where the platform keeps it. */
import { sheet } from './sheet.js';
import { T as S } from './text.js';

/** What of a manifest is kept with the pack. */
const KEPT = ['id', 'name', 'about', 'thumb', 'entry', 'export', 'model', 'axes', 'presets', 'vocab', 'sounds', 'can', 'needs', 'voice', 'effects', 'intrinsicScale', 'bubble'];
const failed = (err) => sheet({ title: S.importFailed, text: String(err?.message ?? err) });
const base64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };

/** `have(id)`: a pack of that id is here already. `added(id)`: it is kept, and can be worn. */
export async function importPack(file, { platform, have, added }) {
  if (!platform.can.packs) { sheet({ title: S.importTitle, text: S.importPreview }); return; }
  const busy = sheet({ title: S.importReading, plain: true });
  try {
    const { filesFromZip, readManifest, files, PACK_DEPTH, MANIFEST_FILE } = await import('/pet/packs.js');
    const all = filesFromZip(new Uint8Array(await file.arrayBuffer()));
    if (typeof all === 'string') throw new Error(all);
    const roots = [...new Set(all.filter((x) => x.path.split('/').pop() === MANIFEST_FILE && x.path.split('/').length <= PACK_DEPTH + 1).map((x) => x.path.slice(0, -MANIFEST_FILE.length)))].filter((r, _, a) => !a.some((o) => o !== r && r.startsWith(o)));
    busy();
    if (!roots.length) { sheet({ title: S.importNone, text: S.importNoneText(PACK_DEPTH) }); return; }
    for (const root of roots) {
      const own = all.filter((x) => x.path.startsWith(root)).map((x) => [x.path.slice(root.length), x.bytes]);
      for (const [p, b] of own) files.set(`/in/${p}`, b);
      const skipped = [], m = readManifest('/in', false, skipped);
      for (const [p] of own) files.delete(`/in/${p}`);
      if (typeof m === 'string') failed(m); else offer(m, own, skipped.length);
    }
  } catch (err) { busy(); failed(err); }

  function offer(m, own, skipped) {
    const had = have(m.id), picture = m.thumb && URL.createObjectURL(new Blob([own.find(([p]) => p === m.thumb)?.[1] ?? new Uint8Array()])), over = () => { if (picture) URL.revokeObjectURL(picture); };
    sheet({
      title: S.of(m.name) ?? m.id, picture, ok: had ? S.importReplace : S.importGo, closed: over,
      text: [`${S.version} ${m.version}${m.author ? ` · ${m.author}` : ''}`, S.importWhat(m.axes.length, m.vocab.length, Object.keys(m.sounds).length), skipped && S.importSkipped(skipped), had && S.importExists(m.version)].filter(Boolean).join('\n'),
      async go() {
        over();
        const saving = sheet({ title: S.importSaving, plain: true });
        try {
          await platform.savePack({ thumb: null, model: null, bubble: null, ...Object.fromEntries(KEPT.filter((k) => m[k] !== undefined).map((k) => [k, m[k]])), base: `/packs/${m.id}/`, removable: true }, own.map(([p, b]) => [p, base64(b)]));
          await added(m.id);
          saving();
        } catch (err) { console.warn(err); saving(); failed(err); }
      },
    });
  }
}
