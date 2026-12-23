/**
 * The round button at the end of the input bar. With something written it sends; with nothing it is the microphone, as
 * Coopanion's talk key and voice button in one: held it takes one line, tapped it keeps listening until tapped again, a
 * pause ending each sentence. While Coo works or speaks the phone does not listen.
 *
 * `ears` hears one line at a time (shell.js); the preview's come from a list (mock.js).
 */
import { esc } from './talk.js';
import { T as S } from './text.js';

const TAP_MS = 300, CANCEL_PX = 70, AGAIN_MS = 300;
/** This many lines in a row with nothing in them, and the phone stops listening by itself. */
const SILENT_LINES = 5;

export function createVoice({ button, bar, stage, talk, sfx, icons, buzz, typed, submit, send, ready, working, ears, trouble, onChange }) {
  /** `held` while the finger is down, `open` while it keeps listening, `ending` from letting go until the last words are in. */
  let mode = null, held = null, before = '', line = null, waits = false, silent = 0, next = 0;
  const showing = () => mode === 'open' || (mode && performance.now() - held.at > TAP_MS);
  const draws = (words) => {
    if (!showing()) return;
    const text = `<span class="said-mark">${icons.mic}</span><span class="b-text">${words ? esc(words) : `<span class="interim">${S.listening}</span>`}</span>`;
    talk.said(mode === 'held' ? `${text}<span class="b-hint">${held.off ? S.cancelTalk : S.release}</span>` : text, true);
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
    if (mode === 'ending') { const all = before + text; stop(); if (all) { stage.cue('heard'); send(all, { via: 'voice' }); } return; }
    if (mode !== 'open') return;
    if (!text) { if (++silent >= SILENT_LINES) listen(false); else next = setTimeout(hear, AGAIN_MS); return; }
    silent = 0; talk.hideSaid(); stage.cue('heard'); wait(true);
    send(text, { via: 'voice' });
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
    button.classList.remove('live', 'held', 'off'); stage.set({ listening: false }); talk.hideSaid();
    draw(); if (was === 'open') onChange();
  }

  button.addEventListener('pointerdown', (e) => {
    if (typed() && mode !== 'open') { held = null; return; }
    button.setPointerCapture(e.pointerId);
    if (mode === 'open') { held = { stop: true }; return; }
    e.preventDefault();
    if (!ready()) { held = null; send(''); return; }
    stop();
    held = { y: e.clientY, off: false, at: performance.now() };
    mode = 'held';
    button.classList.add('live', 'held'); buzz(12); sfx.play('listenStart', 'ui');
    if (talk.open?.kind === 'say') talk.clear();
    stage.set({ listening: true });
    const h = held;
    setTimeout(() => { if (held === h && mode === 'held') draws(before + (line?.words ?? '')); }, TAP_MS + 20);
    hear();
  });
  button.addEventListener('pointermove', (e) => {
    if (mode !== 'held') return;
    const off = held.y - e.clientY > CANCEL_PX;
    if (off !== held.off) { held.off = off; button.classList.toggle('off', off); buzz(8); draws(before + (line?.words ?? '')); }
  });
  const lift = (e) => {
    const up = e.type === 'pointerup';
    if (held?.stop) { held = null; listen(false); return; }
    if (mode !== 'held') { if (up && typed()) submit(); return; }
    if (up && performance.now() - held.at < TAP_MS) { mode = 'open'; button.classList.remove('held'); draw(); onChange(); return; }
    sfx.play('listenEnd', 'ui');
    if (held.off || !up) { stop(); return; }
    mode = 'ending';
    button.classList.remove('live', 'held'); stage.set({ listening: false });
    draws(before + (line?.words ?? ''));
    if (line) ears.enough(); else ended('');
  };
  button.addEventListener('pointerup', lift); button.addEventListener('pointercancel', lift);
  button.addEventListener('contextmenu', (e) => e.preventDefault());

  function listen(on) {
    if (on === (mode === 'open')) return;
    if (!on) { sfx.play('listenEnd', 'ui'); stop(); return; }
    mode = 'open'; button.classList.add('live'); stage.set({ listening: true }); sfx.play('listenStart', 'ui'); draw(); onChange();
    hear();
  }
  function draw() {
    const open = mode === 'open';
    bar.hidden = !open;
    if (open) { bar.classList.toggle('waits', waits); bar.lastChild.textContent = waits ? S.listenAnswer : S.listenOpen; }
    const now = open ? 'stop' : typed() ? 'send' : 'talk';
    if (button.dataset.mode === now) return;
    button.dataset.mode = now; button.innerHTML = { stop: icons.stop, send: icons.send, talk: icons.mic }[now]; button.setAttribute('aria-label', { stop: S.stop, send: S.send, talk: S.talk }[now]);
  }
  return { listen, draw, get open() { return mode === 'open'; } };
}
