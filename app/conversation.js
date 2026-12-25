/** What goes between Coo and the person once a line is there: Coo's lines, its questions and their answers, on the page, over its head and in the notifications. */
import { T as S } from './text.js';

const LOOK_MS = 4000, KEPT_MS = 10_000;
/** The clocks of phone and computer may differ by this much. */
const CLOCKS_MS = 60_000;

/** What was said here while the conversation so far was on its way: some of it is in there already, the rest comes after it. */
function joined(lines, meanwhile) {
  const words = (m) => m.text ?? m.question ?? m.touch ?? m.steps?.join() ?? m.beats?.map((b) => b.text).join('\n'), last = lines.slice(-2 * meanwhile.length - 20);
  return [...lines, ...meanwhile.filter((m) => {
    const i = last.findIndex((l) => l.kind === m.kind && words(l) === words(m) && Math.abs(l.ts - m.ts) < CLOCKS_MS);
    if (i >= 0) last.splice(i, 1);
    return i < 0;
  })];
}

export function createConversation({ link, stage, talk, chat, panel, composer, platform, store, front, floating, buzz }) {
  const failed = (err) => { console.error(err); link.refresh(); };

  /* ---------- the conversation so far ---------- */
  /** The computer whose conversation is on the page, and the look at it under way. */
  let told = null, looking = null;
  /** The whole conversation once for each computer; after that, and each time the connection is back, only what was said to Coo on the computer meanwhile. */
  function catchUp() {
    const whose = () => link.state.computer?.id ?? 'here';
    return looking ??= (async () => {
      if (told === whose()) { for (const m of await link.news()) chat.add(m); return; }
      while (told !== whose()) { const from = whose(), had = chat.length, lines = await link.history(); if (from === whose()) { chat.fill(joined(lines, chat.since(had))); told = from; } }
    })().finally(() => { looking = null; });
  }
  setInterval(async () => { if (panel.chatting && link.state.phase === 'connected' && front()) try { await catchUp(); } catch { /* the next look gets it */ } }, LOOK_MS);

  /* ---------- what Coo says ---------- */
  let working = false;
  /** With the app away, what Coo says goes to the phone's notifications. */
  const away = (d) => { if (store.get().notify && document.hidden) platform.notify(d); };
  link.on('status', (s) => { working = !!s; talk.status(s); stage.set({ thinking: s?.kind === 'think', status: s && s.kind !== 'think' ? s.kind : null }); chat.doing(s && (s.text || S.thinking)); });
  link.on('say', (beats) => { chat.add({ kind: 'say', beats, ts: Date.now() }); talk.say(beats); away({ text: beats.map((b) => b.text).filter(Boolean).join('\n') }); if (floating()) buzz(20); });
  link.on('doing', ({ steps, now }) => chat.live(steps, now));
  // out of reach or paused, nothing is under way that the page could tell of
  link.on('state', (s) => { if (s.phase !== 'connected') chat.live([]); });
  link.on('paused', (on) => { if (on) chat.live([]); });
  link.on('activity', (a) => chat.add({ kind: 'activity', ts: Date.now(), ...a }));
  link.on('act', (actions) => stage.do(...actions));

  /* ---------- what it asks ---------- */
  /** The question that stands. */
  let asked = null;
  link.on('ask', (a) => {
    const m = asked = { kind: 'ask', ts: Date.now(), ...a };
    chat.add(m); away({ text: a.question, askId: a.askId, options: a.options });
    talk.ask({ question: a.question, options: a.options, own: a.own, actions: a.actions, done: (v) => { if (!m.over) settle(m, v); } });
  });
  function settle(m, a) {
    m.over = true;
    link.answer(m, a);
    if (!a) return;
    composer.said(a.text); chat.add({ kind: 'user', ts: Date.now(), text: a.text });
  }

  /* ---------- answered in the notifications ---------- */
  let keptTimer = 0;
  /** Coo may be out of reach there without the person seeing it: then it is kept until the computer is back. */
  function answered(a) {
    const { unsaid } = store.get();
    if (link.state.phase !== 'connected') {
      store.set({ unsaid: [...unsaid, a] });
      clearTimeout(keptTimer); keptTimer = setTimeout(() => { if (store.get().unsaid.length) away({ text: S.unsaid }); }, KEPT_MS);
      return;
    }
    const { askId, index, text } = a, m = askId && asked?.askId === askId ? asked : null;
    if (!m) { if (text) composer.deliver(text); return; }
    if (!m.over) { settle(m, { index, text }); talk.uncard(); talk.unask(); }
  }
  function sayKept() { const kept = store.get().unsaid; if (!kept.length) return; clearTimeout(keptTimer); store.set({ unsaid: [] }); kept.forEach(answered); }
  platform.on('answered', answered);

  return {
    answered, failed,
    get working() { return working; },
    /** The computer is there: what was missed comes first, then what was kept for it. */
    resume: () => void catchUp().catch(failed).then(sayKept),
    /** The phone was removed from the computer: its conversation goes too. */
    forget() { chat.fill([]); told = null; store.set({ unsaid: [] }); },
  };
}
