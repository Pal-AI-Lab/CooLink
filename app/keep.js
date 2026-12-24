/** What this phone remembers: the settings, and the pairing, which opens the computer and so goes where the system keeps secrets when the shell can (`can.secret`). */
const SETTINGS = 'coolink.v2', PAIRING = 'coolink.pair';
/**
 * Each takes the settings from one form to the next, the first from what 0.1.0-beta.1 kept, which had no `form`. Where a
 * name or the meaning of a value changes, add one at the end; a new setting needs none, it starts at its default.
 */
const STEPS = [];

/** `get()` is the one object all along, so what holds it sees every change. */
export function createStore(defaults, steps = STEPS) {
  const saved = { ...defaults }, { form = 0, ...kept } = read();
  Object.assign(saved, steps.slice(form).reduce((s, step) => step(s), kept));
  // an older app over a newer one's settings leaves the newer number, or the newer app would change them twice
  const now = Math.max(form, steps.length), write = () => { try { localStorage.setItem(SETTINGS, JSON.stringify({ ...saved, form: now })); } catch { /* kept for this run */ } };
  if (now > form && Object.keys(kept).length) write();
  return { get: () => saved, set(p) { Object.assign(saved, p); write(); } };
}
/** Settings that cannot be read are put aside, not written over. */
function read() {
  let text = null;
  try { text = localStorage.getItem(SETTINGS); const s = JSON.parse(text ?? '{}'); if (s && typeof s === 'object') return s; } catch (err) { console.warn(err); }
  if (text) try { localStorage.setItem(`${SETTINGS}.broken`, text); } catch { /* storage refused */ }
  return {};
}

/** `get()` answers at once, so what the system keeps is read before anything starts. */
export async function openPairing(platform) {
  const plain = localStorage.getItem(PAIRING);
  if (!platform.can.secret) return { get: () => JSON.parse(localStorage.getItem(PAIRING) ?? 'null'), set: (v) => localStorage.setItem(PAIRING, JSON.stringify(v)) };
  let now = await platform.secret.get(PAIRING);
  // 0.1.0-beta.1 kept it in the page's own storage; gone from there only once the system has it
  if (plain !== null) try {
    if (!now && plain !== 'null') await platform.secret.set(PAIRING, now = plain);
    localStorage.removeItem(PAIRING);
  } catch (err) { console.error(err); }
  return { get: () => JSON.parse(now ?? 'null'), set(v) { now = v && JSON.stringify(v); void platform.secret.set(PAIRING, now).catch(console.error); } };
}
