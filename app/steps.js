/**
 * What was done between two lines of the conversation, folded as Coopanion's conversation page folds it (its
 * `console/features/chat`): the steps between two of Coo's lines are one row that opens; more than three such rows in a
 * row, or more than three things the person did to Coo, are one row again; and while Coo is at it, its row grows.
 *
 * The names of the steps differ from the computer's on purpose, and so does which are told: here `pet_act` is something
 * done elsewhere, and an alarm set or a note kept is worth seeing (text.js `step`).
 */
import { button, make } from './dom.js';
import { icons } from './icons.js';
import { T as S } from './text.js';

/** Rows in a row past this many are one. */
const RUN = 3;
const still = matchMedia('(prefers-reduced-motion:reduce)');
const words = (textContent) => make('span', { textContent });
const icon = (innerHTML) => make('template', { innerHTML }).content.firstElementChild;

const nameOf = (step) => S.step[step] ?? step;
const onDesk = (step) => step.startsWith('pet_cua_');
const ICON = { pet_move_to: icons.walk, pet_act: icons.sparkles, pet_set: icons.sliders, pet_quiet: icons.moon, pet_see_self: icons.eye };
const iconOf = (step) => (onDesk(step) ? icons.desk : /_files?$|save_blob/.test(step) ? icons.file : step.startsWith('alarm_') ? icons.clock : ICON[step] ?? icons.activity);
const iconFor = (steps) => (steps.every((s) => iconOf(s) === iconOf(steps[0])) ? iconOf(steps[0]) : icons.activity);
const titleOf = (steps) => (steps.every(onDesk) ? `${S.computerUse} · ${S.stepCount(steps.length)}` : steps.length === 1 ? nameOf(steps[0]) : S.steps(steps.length));

/** Opens or closes by its height, so what is below moves with it. */
function fold(el, open) {
  for (const a of el.getAnimations()) a.cancel();
  el.hidden = false;
  if (still.matches) { el.hidden = !open; return; }
  const { height, paddingTop, paddingBottom } = getComputedStyle(el), full = { height, paddingTop, paddingBottom, overflow: 'clip' }, none = { height: '0px', paddingTop: '0px', paddingBottom: '0px', overflow: 'clip' };
  el.animate(open ? [none, full] : [full, none], { duration: 200, easing: 'ease' }).finished.then(() => { el.hidden = !open; }, () => {});
}
/** A row whose head opens `body` under it. */
function row(cls, head, body, open = false) {
  const b = button({}, () => { const on = !isOpen(n); b.setAttribute('aria-expanded', String(on)); fold(body, on); }), n = make('div', { className: cls }, b, body);
  b.append(...head); b.setAttribute('aria-expanded', String(open)); body.hidden = !open;
  return n;
}
export const isOpen = (n) => n.firstElementChild.getAttribute('aria-expanded') === 'true';
const items = (steps) => steps.map((s) => make('li', {}, icon(iconOf(s)), words(nameOf(s))));
/** The words of a head: one run of text, so that written large they wrap as a sentence. */
const label = (title, note = '') => words(note ? `${title} · ${note}` : title);
const headOf = (steps, note) => [icon(iconFor(steps)), label(titleOf(steps), note)];

/** The steps between two lines, now over. `ms`: how long they took. */
export const stepsRow = ({ steps, ms }, open) => row('steps', [make('i', { className: 'chev' }), ...headOf(steps, S.seconds(Math.max(1, Math.round(ms / 1000))))], make('ol', {}, ...items(steps)), open);
/** The steps so far; `set` as they come. One names itself; of more, the row counts them and says which it is at. */
export function liveRow() {
  const n = row('steps live', [make('i', { className: 'spin' })], make('ol'));
  return { el: n, set(steps, now) { const [head, ol] = n.children; head.replaceChildren(head.firstChild, ...headOf(steps, steps.length > 1 && now ? nameOf(now) : '')); ol.replaceChildren(...items(steps)); } };
}

/** Whose doing a line is: Coo's steps and the person's touches run together, each with their own; words end a run. */
const whose = (m) => (m.kind === 'activity' ? 'coo' : m.kind === 'touch' ? 'me' : null);
/** Folds the runs among the lines drawn, and unfolds what is one no longer. `lines`: [line, its nodes], the row last; a time over the row starts a new run. */
export function foldRuns(list, lines) {
  const kept = new Set();
  let run = [];
  const flush = () => {
    if (run.length > RUN) {
      const rows = run.map(([, nodes]) => nodes.at(-1)), coo = whose(run[0][0]) === 'coo';
      let box = rows.map((r) => r.closest('.run')).find((b) => b && !kept.has(b));
      if (!box) box = row(`steps run${coo ? '' : ' mine'}`, [make('i', { className: 'chev' }), words('')], make('div', { className: 'rows' }), coo && rows.some(isOpen));
      kept.add(box);
      const [head, body] = box.children;
      if (rows[0].parentNode !== body) rows[0].before(box);
      rows.forEach((r, i) => { if (body.children[i] !== r) body.insertBefore(r, body.children[i] ?? null); });
      head.lastChild.textContent = (coo ? label(S.runs(run.length), S.stepCount(run.reduce((n, [m]) => n + m.steps.length, 0))) : label(S.runsMine(run.length))).textContent;
    }
    run = [];
  };
  for (const line of lines) {
    const who = whose(line[0]);
    if (!who || line[1].length > 1 || (run.length && whose(run[0][0]) !== who)) flush();
    if (who) run.push(line);
  }
  flush();
  for (const box of list.querySelectorAll('.run')) if (!kept.has(box)) box.replaceWith(...box.lastElementChild.children);
}
