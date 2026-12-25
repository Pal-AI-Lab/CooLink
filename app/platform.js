/**
 * What the device around the page can do. The screens ask `can`, never which system it is: a shell says for itself what
 * it can do (`about.can`, docs/architecture.md), and what is missing leaves no switch behind and may be called all the same.
 *
 * `can`: `notify`, `float` over other apps, `stay` connected once left, `discover` computers on the network, `secret`
 * keeping of the pairing, `packs` imported and kept (`savePack`, `removePack`, which throw when it cannot be done). `over`: the page starts while
 * Coo stands over another app. `allowed`: whether the system lets it notify and float, which the person may change in the phone's
 * settings behind the app's back; an event of the same name when they come back. `settings()` goes there. `textScale`: how large the person has their phone write, 1 as it comes; an event of the same
 * name when it changes. `answers()`: what was answered in the notifications before the page was there; from then on it comes
 * as `answered`. `mock.js` has the preview's own.
 */
import { connectShell } from './shell.js';

const nothing = () => {};
/** A device that can do none of it. */
export const bare = {
  can: { notify: false, float: false, stay: false, discover: false, secret: false, packs: false },
  device: 'phone', version: '', textScale: 1, allowed: { notify: false, float: false }, over: false,
  on: nothing, bars: nothing, notify: nothing, float: nothing, frame: nothing, openApp: nothing, putAway: nothing, stay: nothing, settings: nothing,
  allowNotify: async () => false, allowFloat: async () => false, scan: async () => '', answers: async () => [],
  ears: { start: async () => 'none', enough: nothing, drop: nothing },
};

/** The dev server keeps imported packs in its memory. */
const toServer = async (id, how) => { const r = await fetch(`/packs/${id}`, how); if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); };
export const devPacks = {
  savePack: (entry, files) => toServer(entry.id, { method: 'POST', body: JSON.stringify({ entry, files: Object.fromEntries(files) }) }),
  removePack: (id) => toServer(id, { method: 'DELETE' }),
};
/** The dev server's page in a browser. */
const browser = { ...bare, can: { ...bare.can, packs: true }, ...devPacks };

export async function openPlatform() {
  const shell = await connectShell();
  return shell ? { ...bare, ...shell, can: { ...bare.can, ...shell.can } } : browser;
}
