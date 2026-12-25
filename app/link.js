/**
 * The computer Coo lives in: finding it, pairing with it, the connection, and what the screens read from it and change on
 * it. The conversation itself goes through this app's World (world/, bundled into /gen/link.js), which runs here in the
 * page and reaches Core over Cortico Link; history and shared settings come from Core's public HTTP routes (docs/link.md).
 *
 * `mock.js` answers the same calls from a script, for the preview.
 */
import { LINK_PATH, LINK_PORT, PROMPTS, conversation, coolinkDefinition, runLinkBody, webSocketLink } from '/gen/link.js';
import { T as S } from './text.js';

/** A gap shorter than this is not worth putting Coo to sleep for. */
const GRACE_MS = 8000;
/** While the person is looking at a sleeping Coo, the computer is tried this often; otherwise the library's own growing pauses hold. */
const EAGER_MS = 3000;
const TIMEOUT_MS = 8000;
/** A phone paired just now takes over from the one before it, once Core has noticed that one is gone: 30 s if it was cut off. */
const TAKEOVER_MS = 45_000, TAKEOVER_RETRY_MS = 4000;
const PET = 'world:desktop-pet', CUA = 'world:desktop-pet:cua', K = 'worlds.desktop-pet';
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const withPort = (address) => (/:\d+$/.test(address) ? address : `${address}:${LINK_PORT}`);

/**
 * `phone`: `figure()`, `front()`, `notifies()` as world/world.ts reads them. `keep`: `get()`, `set(v)` for the pairing.
 * `platform`: its name and version, and `scan(found) → Promise` where it can find computers.
 */
export function createLink({ phone, keep, platform }) {
  const APP = { id: 'coolink', name: 'CooLink', version: platform.version || '0.0.0' };
  const heard = new Map();
  const emit = (type, d) => { for (const fn of heard.get(type) ?? []) fn(d); };
  let paired = keep.get();
  /** What the computers announce themselves as, by id. */
  const names = new Map();
  let state = { phase: 'offline', computer: paired?.computer ?? null };
  /** What the last look for computers says may be in the way (`S.inTheWay`), or ''. */
  let inTheWay = '';
  let body = null, world = null, host = null, online = false, pairedAt = 0, graceTimer = 0, cursor = 0, paused = null, watch = 0;
  const setState = (s) => { state = { ...state, ...s }; emit('state', state); };

  /* ---------- this app's World ---------- */
  const lent = {
    ...phone,
    say: (beats) => emit('say', beats.map((b) => ({ text: b.text, actions: b.actions, anchors: b.anchors }))),
    ask: (q) => emit('ask', q),
    act: (actions) => emit('act', actions),
    status: (s) => emit('status', s && { kind: s.kind, text: s.kind === 'think' ? '' : [s.text, s.detail, s.count > 1 ? `×${s.count}` : ''].filter(Boolean).join(' ') }),
    doing: (steps, now) => emit('doing', { steps: told(steps), now: told([now])[0] ?? null }),
    activity: (steps, ms) => { const mine = told(steps); if (mine.length) emit('activity', { steps: mine, ms }); emit('doing', { steps: [], now: null }); },
    started: (h) => { host = h; up(); void shared(); },
    stopped() { host = null; if (online && body) { setState({ phase: 'connecting' }); clearTimeout(graceTimer); graceTimer = setTimeout(lost, GRACE_MS); } },
  };
  const definition = coolinkDefinition(lent, (w) => { world = w; });
  /** Steps the conversation has a name for; the rest are not told. */
  const told = (steps) => steps.filter((s) => S.step[s]);

  function start() {
    if (!paired || body) return;
    const at = () => paired.computer.address;
    setState({ phase: 'connecting', computer: paired.computer });
    clearTimeout(graceTimer); graceTimer = setTimeout(lost, GRACE_MS);
    body = runLinkBody({
      definition, package: { name: 'cortico-world-coolink-app', version: APP.version }, appWorld: true, token: paired.token,
      coreUrl: () => `http://${at()}`, connect: webSocketLink({ url: () => `ws://${at()}${LINK_PATH}` }), readFile: (path) => PROMPTS[path] ?? '',
      onState: (s, detail) => {
        online = s === 'online';
        if (online) up(); else if (s === 'offline' || s === 'connecting') {
          if (state.phase === 'connected') setState({ phase: 'connecting' });
          if (!graceTimer && state.phase !== 'offline') graceTimer = setTimeout(lost, GRACE_MS);
        } else if (s === 'rejected') void refused(detail);
      },
    });
    clearInterval(watch);
    let tried = Date.now();
    watch = setInterval(() => {
      if (state.phase === 'offline' && phone.front() && Date.now() - tried > EAGER_MS) { tried = Date.now(); body?.retry(); }
      const now = host?.paused?.() ?? false; if (host && now !== paused) { paused = now; emit('paused', paused); }
    }, 700);
  }
  /** Reached, and this app's World is running there: only now can it be talked to. */
  function up() { if (!online || !host) return; clearTimeout(graceTimer); graceTimer = 0; if (state.phase !== 'connected') setState({ phase: 'connected' }); }
  /** Still trying in the background; the address may have changed with the network. */
  function lost() { graceTimer = 0; setState({ phase: 'offline' }); if (online) emit('problem', S.switchedOff); else void relocate(); }
  async function stop() { clearTimeout(graceTimer); graceTimer = 0; clearInterval(watch); const b = body; body = null; host = null; await b?.stop(); }
  async function refused(detail) {
    await stop();
    // the phone was removed on the computer: there is nothing left to keep of the pairing
    if (detail?.code === 'token') { paired = null; keep.set(null); setState({ phase: 'offline', computer: null }); emit('unpaired'); return; }
    const taken = detail?.code === 'world-taken', fresh = Date.now() - pairedAt < TAKEOVER_MS;
    if (taken && fresh) { setTimeout(start, TAKEOVER_RETRY_MS); return; }
    setState({ phase: 'offline' });
    emit('problem', detail?.code === 'version' ? S.versions : taken ? (pairedAt ? S.stillTaken : S.otherPhone) : detail?.message ?? '');
  }

  /* ---------- finding and pairing ---------- */
  const ask = (address, path, body) => fetch(`http://${address}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS), ...(body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  /** A broadcast can be copied by anyone, so a computer at a new address proves it is the paired one before the token goes there. */
  async function proves(address) {
    const enc = new TextEncoder(), nonce = hex(crypto.getRandomValues(new Uint8Array(24)));
    const key = await crypto.subtle.importKey('raw', enc.encode(hex(await crypto.subtle.digest('SHA-256', enc.encode(paired.token)))), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const want = hex(await crypto.subtle.sign('HMAC', key, enc.encode(nonce)));
    const res = await ask(address, '/api/link/prove', { hub: paired.hub, nonce });
    return res.ok && (await res.json()).proof === want;
  }
  async function relocate() {
    if (!platform.can.discover || !paired) return;
    inTheWay = await platform.scan(async (c) => {
      if (!paired || c.id !== paired.computer.id || c.address === paired.computer.address || state.phase === 'connected') return;
      try { if (!await proves(c.address)) return; } catch { return; }
      paired = { ...paired, computer: { ...paired.computer, address: c.address } };
      keep.set(paired);
      setState({ computer: paired.computer });
      body?.retry();
    });
  }

  /* ---------- Core's own routes ---------- */
  async function api(path, payload) {
    const at = host?.coreApi?.();
    if (!at) throw new Error('not connected');
    const res = await fetch(`${at.url}${path}`, { headers: { ...at.headers, ...(payload === undefined ? {} : { 'content-type': 'application/json' }) }, ...(payload === undefined ? {} : { method: 'POST', body: JSON.stringify(payload) }) });
    if (!res.ok) throw new Error(`${path} ${res.status}`);
    return res.headers.get('content-type')?.includes('json') ? res.json() : res;
  }
  let deskShown = false;
  /** What this phone shares with the desktop pet, when Core has one: how the person is called, what wakes Coo, computer use. */
  async function shared() {
    try {
      const groups = await api('/api/config'), of = (id) => (Array.isArray(groups) ? groups : groups.groups ?? []).find((g) => (g.group?.id ?? g.id) === id)?.values;
      const pet = of(PET), cua = of(CUA);
      deskShown = !!pet;
      if (pet) world?.configure({ user: pet[`${K}.user`] ?? '', wakeOn: ['none', 'poke', 'all'].includes(pet[`${K}.touch.wakeOn`]) ? pet[`${K}.touch.wakeOn`] : 'poke' });
      const own = world?.settings ?? {};
      emit('settings', { user: own.user ?? '', wake: own.wakeOn ?? 'poke', cua: cua?.[`${K}.cua.enabled`] === true, cuaConfirmed: cua?.[`${K}.cua.risksConfirmed`] === true, hasCua: !!cua });
    } catch (err) { console.warn(err); }
  }
  async function picturesOf(images = []) {
    return Promise.all(images.map(async (im) => { try { return URL.createObjectURL(await (await api(`/api/blob?handle=${encodeURIComponent(im.ref)}`)).blob()); } catch { return null; } })).then((l) => l.filter(Boolean));
  }
  /** The conversation's lines as the page draws them. */
  async function drawn(lines) {
    const asked = new Map(), out = [];
    for (const { ts, from, item } of lines) {
      const at = { ts, from };
      if (item.kind === 'user') out.push({ ...at, kind: 'user', text: item.text, via: item.via === 'voice' ? 'voice' : from === 'desk' ? 'desk' : 'chat', images: await picturesOf(item.images) });
      else if (item.kind === 'say') out.push({ ...at, kind: 'say', beats: item.beats.map((b) => ({ text: b.text })), images: await picturesOf(item.images) });
      else if (item.kind === 'ask') { asked.set(item.askId, item.options); out.push({ ...at, kind: 'ask', question: item.question }); } else if (item.kind === 'answer') {
        const text = item.index === undefined ? item.text : asked.get(item.askId)?.[item.index];
        if (text) out.push({ ...at, kind: 'user', text, via: from === 'desk' ? 'desk' : 'chat', images: [] });
      } else if (item.kind === 'touch' && item.touch) out.push({ ...at, kind: 'touch', touch: item.touch.kind });
      else if (item.kind === 'figure' && item.figure.kind !== 'failed') out.push({ ...at, kind: 'touch', text: item.figure.kind === 'dress' ? S.dressed : S.worn(S.of(item.figure.name) ?? '') });
      else if (item.kind === 'activity') { const steps = told(item.steps); if (steps.length) out.push({ ...at, kind: 'activity', steps, ms: item.ms }); }
    }
    return out;
  }

  return {
    on(type, fn) { heard.set(type, [...(heard.get(type) ?? []), fn]); return this; },
    lives: 'computer',
    get state() { return state; },
    get paired() { return !!paired; },
    start,
    connect(computer) {
      if (paired && (computer.id === paired.computer.id || !computer.id)) { if (body) { setState({ phase: 'connecting' }); clearTimeout(graceTimer); graceTimer = setTimeout(lost, GRACE_MS); body.retry(); } else start(); return; }
      emit('pair', computer);
    },
    async disconnect() { await stop(); setState({ phase: 'offline' }); },
    /** Finds computers on the network one by one; resolves when it has listened long enough, to `inTheWay`. */
    scan: async (found) => { inTheWay = await platform.scan((c) => { names.set(c.id, c.name); found(c); }); return inTheWay; },
    get inTheWay() { return inTheWay; },
    canScan: platform.can.discover,
    /** What answers at `address`, or null. */
    async look(address) { try { const i = await (await ask(withPort(address), '/api/link/info')).json(); return { id: i.id, name: names.get(i.id) ?? address.replace(/:\d+$/, ''), address: withPort(address) }; } catch { return null; } },
    /** By the code on the computer's screen (scan.js). It lists every address that computer has, and any one may be a dead end from here. */
    async pairBy({ addresses, core, code }) {
      const looks = addresses.map(async (a) => { const c = await this.look(a); if (c?.id !== core) throw new Error(a); return c; });
      const computer = await Promise.any(looks).catch(() => null);
      return computer ? { ...await this.pair(computer, code), computer } : { ok: false, why: 'unreachable' };
    },
    async pair(computer, code) {
      let res;
      try { res = await ask(withPort(computer.address), '/api/link/pair', { code, app: APP, device: platform.device }); } catch { return { ok: false, why: 'unreachable' }; }
      if (!res.ok) return { ok: false, why: res.status === 429 ? 'wait' : 'code' };
      const { token, hub, core } = await res.json();
      await stop();
      pairedAt = Date.now();
      paired = { token, hub, computer: { id: core.id, name: computer.name, address: withPort(computer.address) } };
      keep.set(paired);
      return { ok: true };
    },

    send(text, { images = [], via = 'chat' } = {}) { if (via === 'voice' && !images.length) world?.speech(text); else world?.message(text, images); },
    answer: (q, a) => world?.answer(q.askId, a),
    touch: (d) => world?.touch(d.kind),
    figure: (another) => { if (state.phase === 'connected') world?.figureChanged(another); },
    presence(front) { world?.presence(); if (front) body?.retry(); },
    pause: async (on) => { await api(`/api/run/${on ? 'pause' : 'resume'}`, {}); },
    /** `user`, `wake`, `cua`: on the desktop pet's settings when Core has it, else this World's own. */
    async change(p) {
      if ('user' in p || 'wake' in p) world?.configure({ ...('user' in p ? { user: p.user } : {}), ...('wake' in p ? { wakeOn: p.wake } : {}) });
      if (deskShown && ('user' in p || 'wake' in p)) await api('/api/config', { group: PET, values: { ...('user' in p ? { [`${K}.user`]: p.user } : {}), ...('wake' in p ? { [`${K}.touch.wakeOn`]: p.wake } : {}) } });
      if ('cua' in p) await api('/api/config', { group: CUA, values: { [`${K}.cua.enabled`]: p.cua } });
    },
    refresh: shared,
    async history() { const { events, latest } = await api('/api/events?archive=1&limit=400'); cursor = latest ?? 0; return drawn(conversation(events)); },
    /** Lines since the last look that were not said on this phone; its own are drawn as they happen. */
    async news() {
      const lines = [];
      for (let more = true; more;) {
        const { events, latest, hasMore } = await api(`/api/events?archive=1&from=${cursor + 1}&limit=200`);
        more = !!hasMore && events.length > 0;
        cursor = Math.max(cursor, more ? events.at(-1).cursor : latest ?? cursor);
        lines.push(...conversation(events).filter((l) => l.from === 'desk'));
      }
      return drawn(lines);
    },
  };
}
