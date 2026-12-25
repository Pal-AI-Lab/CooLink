/**
 * The phone around the page (android/, Host.java): finding computers, hearing, notifications, staying connected, keeping
 * imported figures and the pairing. Null in a browser. The screens reach it through platform.js. The shell hands the page a
 * message port, which the figures' sandboxes never see.
 */
const HOME = 'coolink.localhost';

export async function connectShell() {
  if (location.hostname !== HOME) return null;
  const port = await new Promise((resolve) => {
    const word = crypto.randomUUID();
    // the shell's own message has no window behind it; one from a frame does
    const take = (e) => { if (e.source || e.data !== word || !e.ports[0]) return; removeEventListener('message', take); resolve(e.ports[0]); };
    addEventListener('message', take);
    void fetch(`/host/hello?n=${word}`);
  });
  let last = 0, looking = null;
  const open = new Map(), heard = new Map();
  port.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.on) { heard.get(m.on)?.(m.d); return; }
    const p = open.get(m.id); open.delete(m.id);
    if ('e' in m) p?.reject(new Error(m.e)); else p?.resolve(m.v);
  };
  const ask = (m, p = {}) => new Promise((resolve, reject) => { open.set(++last, { resolve, reject }); port.postMessage(JSON.stringify({ id: last, m, p })); });
  const about = await ask('about');
  const pack = async (m, p) => { const wrong = await ask(m, p); if (wrong) throw new Error(wrong); };
  return {
    ...about,
    secret: { get: (name) => ask('secretGet', { name }), async set(name, value) { const wrong = await ask('secretSet', { name, value }); if (wrong) throw new Error(wrong); } },
    on: (type, fn) => heard.set(type, fn),
    /** One look at a time: whoever asks during it joins in, and is told at once what it has found. Resolves to what may be in the way of finding any (`S.inTheWay`), or ''. */
    scan(found) {
      if (!looking) {
        const l = looking = { seen: [], tell: new Set() };
        heard.set('found', (c) => { l.seen.push(c); for (const f of l.tell) f(c); });
        l.over = ask('scan').finally(() => { heard.delete('found'); looking = null; });
      }
      for (const c of looking.seen) found(c);
      looking.tell.add(found);
      return looking.over;
    },
    answers: () => ask('answers'),
    /** One line at a time: `words(text)` as they come, then `end(text, why)`, with no text when nothing was made out. */
    ears: {
      start(on) { heard.set('heard', (d) => (d.final ? on.end(d.text) : on.words(d.text))); heard.set('deaf', (d) => on.end('', d.why)); return ask('listen'); },
      enough: () => void ask('heardEnough'), drop: () => void ask('stopListening'),
    },
    bars: (dark) => void ask('bars', { dark }),
    allowNotify: () => ask('allowNotify'),
    notify: (d) => void ask('notify', d),
    allowFloat: () => ask('allowFloat'),
    /** Whether Coo stands over other apps once the person leaves this one; `floating` says when it does. */
    float: (on) => void ask('float', { on }),
    frame: (r) => void ask('frame', r),
    settings: () => void ask('settings'),
    openApp: () => void ask('openApp'),
    putAway: () => void ask('putAway'),
    stay: (on, name = '') => void ask('stay', { on, name }).catch(console.error),
    async savePack(entry, files) {
      const { id } = entry;
      await pack('packBegin', { id });
      for (const [path, data] of files) await pack('packFile', { id, path, data });
      await pack('packDone', { entry });
    },
    removePack: (id) => pack('packRemove', { id }),
  };
}
