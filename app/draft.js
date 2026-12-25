/**
 * The look being put together on the dressing page, apart from the one Coo wears, with its undo steps, and what a look
 * picks of its figure. After Coopanion's dress-draft.js and picks.js (Coopanion#995); once the pet's web files here
 * bring those along, this can go.
 */
import { normalizeSkin, wear } from '/web/coo/coo.js';

const STEPS = 100;
export const NOTHING = 'none';
/** What of a skin is seen: Coo's own fields, or a pack's scheme. */
const seen = (s) => (s.figure === 'coo' ? JSON.stringify({ ...normalizeSkin(s), scheme: '' }) : `${s.figure} ${s.scheme}`);
export const sameLook = (a, b) => seen(a) === seen(b);
const same = (a, b) => a.scale === b.scale && sameLook(a.skin, b.skin);

/** A look is `{ skin, scale }`; `changed()` is called after every change. */
export function createDraft(worn, changed) {
  let now = worn, past = [], future = [], turning = null;
  const to = (look) => { now = look; turning = null; changed(); };
  return {
    get now() { return now; },
    get dirty() { return !same(now, worn); },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    /** Edits with the same `turn`, one after another, are one step to undo. */
    edit(look, turn = null) {
      const next = { ...now, ...look };
      if (same(next, now)) return;
      if (!turn || turn !== turning) past = [...past, now].slice(-STEPS);
      future = []; now = next; turning = turn;
      changed();
    },
    undo() { if (past.length) { future = [now, ...future]; to(past.pop()); } },
    redo() { if (future.length) { past = [...past, now]; to(future.shift()); } },
    revert() { this.edit(worn); },
    /** Coo wears `look` now. A draft without changes follows, one with changes stays unless `whole`. */
    wore(look, whole = false) {
      const keep = !whole && !same(now, worn);
      worn = look;
      if (whole || !keep && !same(now, look)) { now = look; past = []; future = []; turning = null; }
    },
  };
}

/** The option of each of the pack's axes that `scheme` picks, the first of an axis it says nothing valid for. */
export function picksOf(pack, scheme) {
  const preset = pack.presets.find((p) => p.id === scheme), parts = String(scheme ?? '').split('-');
  return Object.fromEntries(pack.axes.map((a, i) => { const want = preset ? preset.pick[a.id] : parts[i]; return [a.id, a.options.some((o) => o.id === want) ? want : a.options[0].id]; }));
}
function schemeOf(pack, picks) {
  const preset = pack.presets.find((p) => pack.axes.every((a) => p.pick[a.id] === picks[a.id]));
  return preset ? preset.id : pack.axes.map((a) => picks[a.id]).join('-');
}
/** Each axis with the option `skin` picks (`picked`) and `pick(id)`, the skin with another one. */
export function slotsOf(pack, skin) {
  if (pack.id === 'coo') { const s = normalizeSkin(skin); return pack.axes.map((a) => ({ ...a, picked: s[a.id], pick: (id) => (a.id === 'palette' ? { ...s, palette: id } : wear(s, a.id, id)) })); }
  const picks = picksOf(pack, skin.scheme);
  return pack.axes.map((a) => ({ ...a, picked: picks[a.id], pick: (id) => ({ ...skin, scheme: schemeOf(pack, { ...picks, [a.id]: id }) }) }));
}
/** `skin` with an option drawn at random on every axis; an axis that can be left empty is, two times in five. */
export function randomSkin(pack, skin) {
  for (const { id } of pack.axes) {
    const { options, pick } = slotsOf(pack, skin).find((a) => a.id === id), some = options.filter((o) => o.id !== NOTHING);
    if (options.length > 1) skin = pick(some.length < options.length && Math.random() < .4 ? NOTHING : some[Math.floor(Math.random() * some.length)].id);
  }
  return skin;
}
