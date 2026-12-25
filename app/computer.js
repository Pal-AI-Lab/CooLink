/** The computer, named only when something is up with it: in the line over the input bar, and by what Coo does as the connection comes and goes. */
import { sheet } from './sheet.js';
import { T as S } from './text.js';

export function createComputer({ latest, link, store, stage, talk, home, conversation, change, stay, open, redraw, floating, deafen }) {
  function draw() {
    const { phase, computer } = link.state, more = () => open('connect');
    if (phase === 'connected') latest.trouble(store.get().paused ? { text: S.paused, label: S.resume, go: () => change({ paused: false }) } : null);
    else if (link.lives === 'phone') latest.trouble(null);
    else if (phase === 'connecting') latest.trouble({ text: S.connecting, busy: true, more });
    else latest.trouble(computer ? { text: S.gone(computer.name), label: S.connect, go: () => link.connect(computer), more } : { text: S.noComputer, label: S.connect, go: more, more });
  }
  link.on('state', ({ phase }) => {
    draw(); redraw();
    // away from the computer Coo sleeps where it stands
    if (phase === 'offline') { deafen(); talk.clear(); stage.hush(); stage.do('sleep'); stage.set({ thinking: false }); }
    if (phase === 'connected') { stay(); stage.do('stand', 'happy'); home.connected(); conversation.resume(); }
  });
  link.on('pair', (computer) => home.pairWith(computer));
  link.on('unpaired', () => { stay(); conversation.forget(); open('talk'); home.find(S.removed); });
  link.on('problem', (words) => { if (words && !floating()) sheet({ title: S.offline, text: words }); });
  return { draw };
}
