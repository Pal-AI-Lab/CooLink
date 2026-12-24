/**
 * The microphone in the input bar, Coopanion's talk key and voice button in one: held it takes one line, tapped it keeps
 * listening until tapped again, a pause ending each sentence. While Coo works or speaks the phone does not listen. With
 * something written already, what is heard goes after it and waits to be sent with it.
 *
 * `ears` hears one line at a time (shell.js); the preview's come from a list (mock.js).
 */
import { esc } from './dom.js';
import { icons } from './icons.js';
import { T as S } from './text.js';

const TAP_MS = 300, CANCEL_PX = 70, AGAIN_MS = 300;
/** This many lines in a row with nothing in them, and the phone stops listening by itself. */
const SILENT_LINES = 5;
/** How long the last words may take to come once the finger is off. */
const LAST_MS = 5000;

export function createVoice({ button, field, bar, stage, talk, sfx, buzz, typed, write, send, ready, working, ears, trouble, onChange }) {
  /** `held` while the finger is down, `open` while it keeps listening, `ending` from letting go until the last words are in. */
  let mode = null, held = null, before = '', line = null, waits = false, silent = 0, next = 0;
  /** What is heard goes into the bar and not to Coo. */
  let into = false;
  const give = (words) => { if (into) write(words); else { stage.cue('heard'); send(words, { via: 'voice' }); } };
  const showing = () => mode === 'open' || (mode && performance.now() - held.at > TAP_MS);
  const draws = (words) => {
    if (!showing()) return;
    const text = `<span class="said-mark">${icons.mic}</span><span class="b-text">${words ? esc(words) : `<span class="interim">${S.listening}</span>`}</span>`;
    talk.said(mode === 'held' ? `${text}<span class="b-hint">${held.off ? S.cancelTalk : into ? S.releaseInto : S.release}</span>` : text, true);
  };

  /** Hears the next line. */
  function hear() {
    const l = line = { words: '' };
    ears.start({
      words(text) { if (line !== l) return; l.words = text; draws(before + text); },
      end(text, why) { if (line !== l) return; line = null; ended(text, why); },
    }).then((r) => { if (r !== 'ok' && line === l) { line = null; stop(); trouble(r); } });
  }
  function ended(text, why = '') {
    if (why.startsWith('error')) { stop(); trouble(why); return; }
    if (mode === 'held') { before += text; hear(); return; } // a pause, with the finger still down
    if (mode === 'ending') { const all = before + text; stop(); if (all) give(all); return; }
    if (mode !== 'open') return;
    if (!text) { if (++silent >= SILENT_LINES) listen(false); else next = setTimeout(hear, AGAIN_MS); return; }
    silent = 0; talk.hideSaid();
    if (into) { give(text); next = setTimeout(hear, AGAIN_MS); return; }
    wait(true); give(text);
    // once the answer is over
    next = setTimeout(function again() { if (talk.open || working()) { next = setTimeout(again, AGAIN_MS); return; } wait(false); hear(); }, 1200);
  }
  function wait(on) { waits = on; stage.set({ listening: !on }); draw(); onChange(); }
  function stop() {
    if (!mode) return;
    if (line) { line = null; ears.drop(); }
    clearTimeout(next);
    const was = mode;
    mode = null; before = ''; waits = false; silent = 0;
    field.classList.remove('hears', 'off'); stage.set({ listening: false }); talk.hideSaid();
    draw(); if (was === 'open') onChange();
  }

  button.addEventListener('pointerdown', (e) => {
    if (mode === 'held') return; // another finger
    button.setPointerCapture(e.pointerId);
    if (mode === 'open') { held = { id: e.pointerId, stop: true }; return; }
    e.preventDefault();
    if (!ready() && !typed()) { held = null; send(''); return; }
    stop();
    into = typed();
    held = { id: e.pointerId, y: e.clientY, off: false, at: performance.now() };
    mode = 'held';
    field.classList.add('hears'); buzz(12); sfx.play('listenStart', 'ui');
    if (talk.open?.kind === 'say') talk.clear();
    stage.set({ listening: true });
    const h = held;
    setTimeout(() => { if (held === h && mode === 'held') draws(before + (line?.words ?? '')); }, TAP_MS + 20);
    hear();
  });
  button.addEventListener('pointermove', (e) => {
    if (mode !== 'held' || held.id !== e.pointerId) return;
    const off = held.y - e.clientY > CANCEL_PX;
    if (off !== held.off) { held.off = off; field.classList.toggle('off', off); buzz(8); draws(before + (line?.words ?? '')); }
  });
  const lift = (e) => {
    if (held?.id !== e.pointerId) return;
    const up = e.type === 'pointerup';
    if (held.stop) { held = null; listen(false); return; }
    if (mode !== 'held') return;
    if (up && performance.now() - held.at < TAP_MS) { mode = 'open'; field.classList.remove('hears'); draw(); onChange(); return; }
    sfx.play('listenEnd', 'ui');
    if (held.off || !up) { stop(); return; }
    mode = 'ending';
    field.classList.remove('hears'); stage.set({ listening: false });
    draws(before + (line?.words ?? ''));
    const last = line;
    if (!last) { ended(''); return; }
    ears.enough();
    next = setTimeout(() => { if (line === last) { line = null; ears.drop(); ended(last.words); } }, LAST_MS);
  };
  button.addEventListener('pointerup', lift); button.addEventListener('pointercancel', lift);
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  // from a keyboard, or by who has the page read aloud: there is no holding it, so it keeps listening
  button.addEventListener('click', (e) => { if (e.detail) return; if (mode !== 'open' && !ready() && !typed()) send(''); else listen(mode !== 'open'); });

  /** Off is off for a finger on the button too; what was said before it let go is still waited for. */
  function listen(on) {
    if (on ? mode === 'open' : mode !== 'open' && mode !== 'held') return;
    if (!on) { sfx.play('listenEnd', 'ui'); stop(); return; }
    stop(); into = typed(); mode = 'open'; stage.set({ listening: true }); sfx.play('listenStart', 'ui'); draw(); onChange();
    hear();
  }
  function draw() {
    const open = mode === 'open', alone = open && !into;
    bar.hidden = !alone; field.classList.toggle('open', alone);
    if (alone) { bar.classList.toggle('waits', waits); bar.lastChild.textContent = waits ? S.listenAnswer : S.listening; }
    const now = open ? 'stop' : 'talk';
    if (button.dataset.mode === now) return;
    button.dataset.mode = now; button.innerHTML = { stop: icons.stop, talk: icons.mic }[now]; button.setAttribute('aria-label', { stop: S.stop, talk: S.talk }[now]);
  }
  return {
    listen, draw,
    get open() { return mode === 'open'; },
    /** What was written is sent: what is said next is not part of it. */
    done() { if (into) listen(false); },
  };
}
