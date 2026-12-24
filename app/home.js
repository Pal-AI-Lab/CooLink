/**
 * What Coo says while no computer is there to speak for it: the first meeting, finding the computer it lives in, the
 * pairing code, and a connection that is gone. As in Coopanion's introduction, one step at a time in Coo's own bubble,
 * and each button is what the person says back.
 */
import { esc } from './talk.js';
import { T as S } from './text.js';

const make = (tag, props) => Object.assign(document.createElement(tag), props);
const pill = (label, cls, go) => { const n = make('button', { type: 'button', className: `d-pill ${cls}`, textContent: label }); n.addEventListener('click', go); return n; };
const rowOf = (...nodes) => { const r = make('div', { className: 'd-row' }); r.append(...nodes); return r; };

export function createHome({ link, stage, talk, sfx, chat, open, mayAskNotify, wantNotify, scan }) {
  function firstRun() {
    stage.hush(); talk.clear(); chat.fill([]);
    talk.card({ text: S.hello, actions: ['stand', 'wave'], closable: false, build(box, done) { box.append(rowOf(pill(S.helloBack, 'primary', () => { done(null); find(); }))); } });
  }
  /** `why`: said before the question, when the pairing is gone. */
  function find(why = '') {
    talk.card({
      text: why || S.findMe, actions: ['look'], closable: false,
      build(box, done) {
        const cards = make('div', { className: 'finds' }), wait = make('p', { className: 'b-hint', innerHTML: `<span class="spin"></span>${S.scanning}` });
        const row = rowOf(pill(S.typeAddress, '', () => { done(null); open('connect'); }), ...(scan ? [pill(S.scan, '', () => { done(null); void scanned(); })] : []));
        box.append(cards, wait, row);
        if (!link.canScan) { wait.remove(); cards.append(make('p', { className: 'b-hint', textContent: S.noScan })); return; }
        void link.scan((c) => {
          const b = make('button', { type: 'button', className: 'b-opt', innerHTML: `<span>${esc(c.name)}<small>${esc(c.address)}</small></span>` });
          b.addEventListener('click', () => { done(c); pairWith(c); });
          cards.append(b); sfx.play('pop', 'ui');
        }).then(() => {
          wait.remove();
          if (cards.firstChild) return;
          cards.append(make('p', { className: 'b-hint', textContent: S.foundNone }));
          row.append(pill(S.lookAgain, 'primary', () => { done(null); find(); }));
        });
      },
    });
  }
  function pairWith(computer) {
    open('talk');
    talk.clear();
    talk.card({
      text: S.askCode(computer.name), actions: ['look'],
      build(box, done) {
        const form = make('form', { className: 'code', innerHTML: `<input inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" aria-label="${S.codeTitle}">${'<i></i>'.repeat(6)}<small>${S.codeWhere}</small>` });
        const input = form.firstChild, cells = [...form.querySelectorAll('i')];
        const paint = () => cells.forEach((c, i) => { c.textContent = input.value[i] ?? ''; c.classList.toggle('at', i === input.value.length); });
        input.addEventListener('input', async () => {
          input.value = input.value.replace(/\D/g, ''); paint();
          if (input.value.length < 6) return;
          input.blur();
          const { ok, why } = await link.pair(computer, input.value);
          if (ok) { done(true); fresh = true; link.connect(computer); return; }
          form.classList.add('shake'); setTimeout(() => form.classList.remove('shake'), 340);
          input.value = ''; paint();
          form.querySelector('small').textContent = why === 'unreachable' ? S.unreachable(computer.name) : why === 'wait' ? S.waitCode : S.wrongCode;
        });
        form.addEventListener('submit', (e) => e.preventDefault());
        paint(); box.append(form);
      },
    });
  }
  /** The code on the computer's screen has it all: which computer, where, and the pairing code. */
  async function scanned() {
    const got = await scan();
    if (!got) { if (!link.paired) find(); return; }
    if (got.denied) { again(S.scanDenied); return; }
    open('talk');
    const { ok, why, computer } = await link.pairBy(got);
    if (ok) { talk.uncard(); fresh = true; link.connect(computer); } else again(why === 'unreachable' ? S.scanFar : why === 'wait' ? S.waitCode : S.scanOld);
  }
  function again(text) {
    talk.card({ text, actions: ['stand'], build(box, done) { box.append(rowOf(pill(S.typeAddress, '', () => { done(null); open('connect'); }), pill(S.scanAgain, 'primary', () => { done(null); void scanned(); }))); } });
  }
  let fresh = false;
  /** The computer is there: what was said about its absence goes, and the first time Coo says so. */
  function connected() {
    talk.uncard();
    if (!fresh) return;
    fresh = false;
    talk.say([{ text: S.paired, actions: ['jump'] }]);
    if (mayAskNotify()) askNotify();
  }
  /** Asked by Coo before the system's own question comes up, once there is something to be told about. */
  function askNotify() {
    talk.card({ text: S.mayNotify, actions: ['look'], closable: false, build(box, done) {
      box.append(rowOf(pill(S.notifyNo, '', () => { done(null); }), pill(S.notifyYes, 'primary', () => { done(null); wantNotify(true); })));
    } });
  }
  /** Something was said and there is no computer to hear it. */
  function lost() {
    if (link.lives === 'phone') { talk.say([{ text: S.lostAlone, actions: ['stand', 'sad'] }]); return; }
    const { computer } = link.state;
    if (!computer) { find(); return; }
    talk.card({ text: S.lost(computer.name), actions: ['stand', 'sad'], build(box, done) {
      box.append(rowOf(pill(S.another, '', () => { done(null); open('connect'); }), pill(S.retry, 'primary', () => { done(null); link.connect(computer); })));
    } });
  }
  return { firstRun, find, pairWith, lost, connected, scanned };
}
