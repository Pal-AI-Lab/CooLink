/** What this phone remembers: the settings, and the pairing, which opens the computer and so goes where the system keeps secrets when the shell can (`can.secret`). */
const SETTINGS = 'coolink.settings', PAIRING = 'coolink.pair';

const parse = (text) => { try { return JSON.parse(text); } catch (err) { console.warn(err); return null; } };
// storage may be full or refused: then it holds for this run
const read = (key) => { try { return parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (err) { console.warn(err); } };

/** `get()` is the one object all along, so what holds it sees every change. */
export function createStore(defaults) {
  const saved = { ...defaults, ...read(SETTINGS) };
  return { get: () => saved, set(p) { Object.assign(saved, p); write(SETTINGS, saved); } };
}

/** `get()` answers at once, so what the system keeps is read before anything starts. What it cannot open again is as if there were none: the phone is paired anew. */
export async function openPairing({ can, secret }) {
  let now = can.secret ? parse(await secret.get(PAIRING).catch((err) => { console.warn(err); return null; })) : read(PAIRING);
  return { get: () => now, set(v) { now = v; if (can.secret) void secret.set(PAIRING, v && JSON.stringify(v)).catch(console.error); else write(PAIRING, v); } };
}
