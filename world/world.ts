/**
 * CooLink's App World, `coolink-app` (`coolink` is another author's World): Coo's body on the phone. It runs in the app's own page and reaches Core over Cortico
 * Link. The page is lent to it as a `Phone`; what the person does there comes in through the methods of `CoolinkWorld`.
 *
 * Speech scripts, vocabularies and the reading of tool calls into a status are Coopanion's own code (its desktop-pet
 * World), so a script and a figure pack mean the same on both bodies. Events carry the same `meta` as the desktop pet's,
 * so one reader shows both on the conversation page. What Coo said and did is kept as `coolink-app.self` events, stored and
 * never delivered.
 */
import type { BlobInput, OutputTap, RunPhase, ToolDef, ToolOutcome, TriggerMode, World, WorldHost } from 'cortico/core/types.ts';
import { describeTools } from 'cortico/core/describe.ts';
import type { WorldContext, WorldDefinition, WorldDescribe, WorldSection } from 'cortico/world.ts';
import { ActivityGroup } from 'coopanion/chat.ts';
import { estimateSeconds, parseActions, parseScript, vocabChange, vocabTable, type Beat, type VocabWord } from 'coopanion/script.ts';
import { StatusTracker, type PetStatus } from 'coopanion/status.ts';
import { describeTool } from './status.ts';
import { TEXT, type ModelLanguage, type Where } from './text.ts';

export const COOLINK_ID = 'coolink-app';
const OPTIONS_MAX = 3, OPTION_CHARS = 40;
/** Touches of one kind this close together are one event with a count. */
const TOUCH_MERGE_MS = 2500;
/** Core forgets a line it could not fetch while this phone was away; one that has waited longer than this is put in again. */
const NOTICE_KEPT_MS = 10 * 60_000;

export type TouchKind = 'poke' | 'pet' | 'throw' | 'drop' | 'crash';
export type WakeMode = 'none' | 'poke' | 'all';
export interface CoolinkSection extends WorldSection { user: string; wakeOn: WakeMode }

/** The figure on the phone, as its pack's manifest tells it. */
export interface PhoneFigure { name: Record<string, string>; about: Record<string, string>; picks: string[]; vocab: readonly VocabWord[] }

export interface Phone {
  figure(): PhoneFigure | null;
  /** The app is on screen. */
  front(): boolean;
  /** Whether a line said while it is not can reach the person as a notification. */
  notifies(): boolean;
  say(beats: readonly Beat[]): void;
  ask(q: { askId: string; question: string; options: string[]; own: boolean }): void;
  act(actions: string[]): void;
  status(status: PetStatus | null): void;
  /** Tool steps since Coo's last line, as they come, and the one it is at now. */
  doing(steps: string[], now: string | null): void;
  /** Those steps, once they are over. */
  activity(steps: string[], ms: number): void;
  /** The World has been handed its host: the app can ask Core for things. */
  started(host: WorldHost): void;
  /** The World no longer runs: the app is closing, or it was switched off on the computer. */
  stopped(): void;
}

const TOOLS: Array<Omit<ToolDef, 'handler'>> = [
  {
    name: 'phone_say', tags: ['speak'],
    description: "Say something in a speech bubble above your body on the person's phone. Expressions and motions go into the script as markers: 【…】 plays them first and then starts a new bubble; <…> plays them when the typing reaches that point. While the person cannot see you on the phone it becomes a notification. The receipt says which, and roughly how long it stays on screen.",
    parameters: { type: 'object', properties: { script: { type: 'string', description: 'What to say, with optional 【expression, motion】 and <expression> markers. One or two short sentences per bubble. Do not call this when you have nothing to say.' } }, required: ['script'] },
  },
  {
    name: 'phone_ask', tags: ['speak'],
    description: 'Ask the person a question on the phone, with up to 3 options over their input box, plus by default an answer in their own words. Returns at once; the answer arrives later as an event, and so does closing the question unanswered. A new phone_say or phone_ask replaces a question not yet answered.',
    parameters: { type: 'object', properties: {
      question: { type: 'string', description: 'The question, one sentence.' },
      options: { type: 'array', items: { type: 'string' }, maxItems: OPTIONS_MAX, description: `1–${OPTIONS_MAX} short options, at most ${OPTION_CHARS} characters each; longer ones are cut.` },
      allowOwnAnswer: { type: 'boolean', description: 'Let the person write an answer of their own; default true.' },
    }, required: ['question', 'options'] },
  },
  {
    name: 'phone_act', tags: ['act'],
    description: "Play a sequence of expressions or motions on the phone without speaking (the vocabulary of the figure on the phone is in the environment section). Returns at once; words marked as held until the next action stay on.",
    parameters: { type: 'object', properties: { actions: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 6, description: 'Expression or motion words, played in order.' } }, required: ['actions'] },
  },
];

const SUMMARIES: Record<string, { zh: string; en: string }> = {
  phone_say: { zh: '在手机上 Coo 头顶的气泡里说话,可在话里穿插表情与动作;对方看不到手机上的 Coo 时变成通知。', en: 'Speaks in a bubble above Coo on the phone, with expressions and motions in between; a notification while the person cannot see Coo on the phone.' },
  phone_ask: { zh: '在手机上提问,带至多 3 个选项,回答之后作为事件送回。', en: 'Asks a question on the phone with up to 3 options; the answer comes back later as an event.' },
  phone_act: { zh: '不说话,在手机上播放一串表情或动作。', en: 'Plays a sequence of expressions or motions on the phone without speaking.' },
};
const DESCRIBE: WorldDescribe = {
  tools: describeTools(TOOLS, SUMMARIES),
  events: [
    { type: 'coolink-app.message', description: { zh: '使用者在手机上打了字,可带图片。', en: 'The person typed a message on the phone; it may carry images.' }, trigger: 'preempt' },
    { type: 'coolink-app.speech', description: { zh: '使用者对手机说的话,由手机识别成文字。', en: 'What the person said to the phone, recognized there.' }, trigger: 'interrupt' },
    { type: 'coolink-app.answer', description: { zh: 'phone_ask 问题的回答,或问题没有回答就被关掉。', en: 'The answer to a phone_ask question, or the question closed unanswered.' } },
    { type: 'coolink-app.touch', description: { zh: '使用者在手机上戳、摸、扔出或拎起放下了 Coo。', en: 'The person poked, patted, threw or dropped Coo on the phone.' } },
    { type: 'coolink-app.figure', description: { zh: '使用者在手机上换了形象或装扮。', en: 'The person switched the figure or its dress on the phone.' } },
    { type: 'coolink-app.presence', description: { zh: '使用者看不看得到手机上的 Coo,变了才报,跟着下一批事件到。', en: 'Whether the person can see Coo on the phone, told when it changed, along with the next events.' }, trigger: 'piggyback' },
    { type: 'coolink-app.self', description: { zh: 'Coo 在手机上说的话与做的事,只给对话页显示,不送给 bot。', en: 'What Coo said and did on the phone, kept for the conversation page and never delivered to the bot.' } },
  ],
};

const LANGUAGE_NAMES: Record<string, string> = { zh: '简体中文', 'zh-Hant': '繁體中文', en: 'English', ja: '日本語', ko: '한국어', fr: 'français', de: 'Deutsch', 'es-419': 'español', 'pt-BR': 'português', it: 'italiano', ru: 'русский' };
const DEFAULT_USER: Record<ModelLanguage, string> = { zh: '伙伴', en: 'your partner' };
const two = (n: number): string => String(n).padStart(2, '0');
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export class CoolinkWorld implements World {
  readonly id = COOLINK_ID;
  private host: WorldHost | null = null;
  private open: { askId: string; question: string; options: string[] } | null = null;
  private asked = 0;
  /** When the lines already on their way have all been shown. */
  private busyUntil = 0;
  private touching: { kind: TouchKind; count: number; crashed: boolean; timer: ReturnType<typeof setTimeout> } | null = null;
  private readonly steps = new ActivityGroup();
  private readonly tracker: StatusTracker;
  private dated = '';
  /** Whether the person is looking at this app, as the bot knows it; when that last changed; and since when a line about it waits. */
  private known = true;
  private changedAt = 0;
  private noticeAt = 0;
  private told: readonly VocabWord[] = [];

  constructor(private readonly ctx: WorldContext<CoolinkSection>, private readonly phone: Phone) {
    this.tracker = new StatusTracker((s) => phone.status(s), describeTool(() => this.lang), () => (this.lang === 'zh' ? '在忙' : 'Busy'));
  }

  private get lang(): ModelLanguage { return (this.host?.language?.() ?? 'zh').startsWith('zh') ? 'zh' : 'en'; }
  private get text() { return TEXT[this.lang]; }
  private get user(): string { return this.ctx.cfg.user || DEFAULT_USER[this.lang]; }

  async start(host: WorldHost): Promise<void> {
    this.host = host;
    this.changedAt = Date.now();
    this.noticeAt = 0;
    this.phone.started(host);
    this.notice();
  }
  async stop(): Promise<void> {
    if (this.touching) { clearTimeout(this.touching.timer); this.touching = null; }
    this.tracker.clear();
    this.host = null;
    this.phone.stopped();
  }

  webUi(language = 'en') {
    return {
      label: 'CooLink',
      lamps: [{ label: 'app', state: this.phone.front() ? 'online' as const : 'offline' as const, hint: this.phone.front() ? '看得到手机上的 Coo' : '看不到手机上的 Coo' }],
      promptDocs: [{ key: 'worlds.coolink-app.envPrompt', title: 'CooLink', description: '', role: 'envPrompt' as const, path: language.startsWith('zh') ? 'ENV_PROMPT.md' : 'ENV_PROMPT.en.md' }],
    };
  }

  envPromptVars(): Record<string, string> {
    const f = this.phone.figure(), t = this.text, language = this.host?.language?.() ?? 'zh';
    this.told = f?.vocab ?? [];
    return {
      'phone.user': this.user, 'phone.body': this.body(f), 'phone.vocab': f ? vocabTable(f.vocab, this.lang) : '',
      'phone.reply': t.reply(this.user, LANGUAGE_NAMES[language] ?? language),
    };
  }
  private body(f: PhoneFigure | null): string {
    const pick = (by: Record<string, string>) => by[this.lang] ?? by.zh ?? Object.values(by)[0] ?? '';
    return f ? this.text.body(pick(f.name), pick(f.about), f.picks) : 'Coo';
  }

  tools(): ToolDef[] {
    const run: Record<string, ToolDef['handler']> = {
      phone_say: async (args) => this.say(str(args.script)),
      phone_ask: async (args) => this.ask(str(args.question), Array.isArray(args.options) ? args.options.map(str).filter(Boolean) : [], args.allowOwnAnswer !== false),
      phone_act: async (args) => this.act(Array.isArray(args.actions) ? args.actions : []),
    };
    return TOOLS.map((tool) => ({ ...tool, handler: run[tool.name]! }));
  }

  private say(script: string): string | ToolOutcome {
    const f = this.phone.figure(), { beats, dropped } = parseScript(script, f?.vocab ?? []);
    if (!beats.some((b) => b.text || b.actions.length)) return { text: this.text.sayEmpty, failed: true };
    const now = Date.now(), selfSec = estimateSeconds(beats, 1), waitSec = Math.max(0, (this.busyUntil - now) / 1000);
    const front = this.phone.front(), replaced = this.replace();
    if (front) this.busyUntil = Math.max(now, this.busyUntil) + selfSec * 1000;
    this.endSteps();
    this.phone.say(beats);
    this.record({ kind: 'say', beats: beats.filter((b) => b.text).map((b) => { const mood = this.mood(b, f); return { text: b.text, ...(mood ? { mood } : {}) }; }) });
    return this.text.sayReceipt({ waitSec, selfSec, dropped, replaced, where: this.where() });
  }
  private where(): Where { return this.phone.front() ? 'screen' : this.phone.notifies() ? 'notification' : 'nowhere'; }
  /** The first expression of a beat, named in each language the pack has. */
  private mood(b: Beat, f: PhoneFigure | null): Record<string, string> | null {
    const word = [...b.actions, ...b.anchors.flatMap((a) => a.actions)].map((id) => f?.vocab.find((v) => v.id === id)).find((v) => v?.kind === 'expression');
    return word ? { id: word.id, ...Object.fromEntries(Object.entries(word.names).map(([l, names]) => [l, names[0] ?? word.id])) } : null;
  }
  private ask(question: string, options: string[], own: boolean): string | ToolOutcome {
    if (!question) return { text: this.text.askEmpty, failed: true };
    if (!options.length && !own) return { text: this.text.askNoWay, failed: true };
    const replaced = this.replace(), q = { askId: `${Date.now().toString(36)}-${++this.asked}`, question, options: options.slice(0, OPTIONS_MAX).map((o) => o.slice(0, OPTION_CHARS)), own };
    this.open = q;
    this.endSteps();
    this.phone.ask(q);
    this.record({ kind: 'ask', ...q });
    return this.text.askReceipt(replaced, options.length > OPTIONS_MAX, this.where());
  }
  private act(list: readonly unknown[]): string | ToolOutcome {
    const { actions, dropped } = parseActions(list, this.phone.figure()?.vocab ?? []);
    if (!actions.length) return { text: this.text.actNone(dropped), failed: true };
    this.phone.act(actions);
    return this.text.actReceipt(actions, dropped, this.phone.front());
  }
  private replace(): string | null { const was = this.open?.question ?? null; this.open = null; return was; }

  /* ---------- what Coo is doing ---------- */
  outputTap(): OutputTap { return { silent: true, onEvent: (event) => this.tracker.onEvent(event) }; }
  onRunPhase(phase: RunPhase): void {
    this.tracker.onPhase(phase);
    const running = phase.running.filter((n) => !n.startsWith('phone_') && !n.startsWith('pet_say') && !n.startsWith('pet_ask'));
    this.steps.observe({ ...phase, running }, Date.now());
    if (this.steps.steps.length) this.phone.doing([...this.steps.steps], running.at(-1) ?? null);
    if (phase.state === 'idle') this.endSteps();
  }
  private endSteps(): void {
    const done = this.steps.take(Date.now());
    if (!done) return;
    this.phone.activity(done.steps, done.ms);
    this.record({ kind: 'activity', ...done });
  }

  /* ---------- settings the app keeps here ---------- */
  get settings(): Pick<CoolinkSection, 'user' | 'wakeOn'> { return { user: this.ctx.cfg.user, wakeOn: this.ctx.cfg.wakeOn }; }
  configure(patch: Partial<Pick<CoolinkSection, 'user' | 'wakeOn'>>): void {
    if (!Object.entries(patch).some(([k, v]) => this.ctx.cfg[k as 'user'] !== v)) return;
    const renamed = patch.user !== undefined && patch.user !== this.ctx.cfg.user;
    this.ctx.persist(patch);
    // the prompt calls the person by name
    if (renamed) void this.host?.refreshPrefix?.();
  }

  /* ---------- what the person does ---------- */
  message(text: string, images: Array<{ bytes: Uint8Array; mime: string; name?: string }> = []): void {
    this.push('coolink-app.message', this.text.typed(this.user, text), { text, via: 'chat' }, 'preempt', images.map((im, i) => ({ ...im, fallbackText: this.text.image(this.user, i + 1, images.length) })));
  }
  speech(text: string): void { this.push('coolink-app.speech', this.text.heard(this.user, text), { text }, 'interrupt'); }
  /** The answer to the question that stands: an option by its place, own words, or null for closed. */
  answer(askId: string, a: { index?: number; text?: string } | null): void {
    const q = this.open;
    if (q?.askId !== askId) return;
    this.open = null;
    const t = this.text, option = a?.index === undefined ? undefined : q.options[a.index];
    if (!a) this.push('coolink-app.answer', t.answerClosed(this.user, q.question), { askId, dismissed: true }, 'debounce');
    else if (option !== undefined) this.push('coolink-app.answer', t.answerPicked(this.user, q.question, a.index! + 1, option), { askId, index: a.index }, 'flush');
    else this.push('coolink-app.answer', t.answerWrote(this.user, q.question, a.text ?? ''), { askId, text: a.text ?? '' }, 'flush');
  }
  touch(kind: TouchKind, crashed = false): void {
    const last = this.touching;
    if (last?.kind === kind && !crashed) { clearTimeout(last.timer); last.count++; last.timer = setTimeout(() => this.flushTouch(), TOUCH_MERGE_MS); return; }
    // a crash ends the throw or the drop it came from
    if (last && kind === 'crash' && (last.kind === 'throw' || last.kind === 'drop')) { last.crashed = true; this.flushTouch(); return; }
    this.flushTouch();
    this.touching = { kind, count: 1, crashed, timer: setTimeout(() => this.flushTouch(), TOUCH_MERGE_MS) };
  }
  private flushTouch(): void {
    const t = this.touching;
    if (!t) return;
    this.touching = null;
    clearTimeout(t.timer);
    const say = this.text, line = { poke: say.poked(this.user, t.count), pet: say.petted(this.user, t.count), throw: say.thrown(this.user, t.crashed), drop: say.dropped(this.user, t.crashed), crash: say.crashed }[t.kind];
    const wakes = this.ctx.cfg.wakeOn === 'all' || (this.ctx.cfg.wakeOn === 'poke' && t.kind === 'poke');
    this.push('coolink-app.touch', say.touch(line), { touch: { kind: t.kind, count: t.count, crashed: t.crashed } }, wakes ? 'debounce' : 'piggyback');
  }
  /** The person changed the figure or its dress; `figure` when it is another figure. */
  figureChanged(another: boolean): void {
    const f = this.phone.figure();
    if (!f) return;
    this.push('coolink-app.figure', this.text.figure(this.body(f), vocabChange(this.told, f.vocab, this.lang)), { figure: { kind: another ? 'figure' : 'dress', name: f.name } }, 'debounce');
    this.told = f.vocab;
  }
  /** Coo came into view on the phone or went out of it. */
  presence(): void { this.changedAt = Date.now(); this.notice(); }
  /** What the bot was told went with the old context. */
  onHandoffEnded(): void { this.known = true; this.notice(); }
  /** Written only as a batch goes out, so that it wakes nobody and any coming and going in between is one line or none. */
  private notice(): void {
    if (this.phone.front() === this.known || Date.now() - this.noticeAt < NOTICE_KEPT_MS) return;
    this.noticeAt = Date.now();
    this.host?.pushDeferred({ type: 'coolink-app.presence', render: () => {
      this.noticeAt = 0;
      const front = this.phone.front(), t = this.text;
      if (front === this.known) return null;
      this.known = front;
      const d = new Date(this.changedAt), now = new Date(), since = `${d.toDateString() === now.toDateString() ? '' : `${two(d.getMonth() + 1)}-${two(d.getDate())} `}${two(d.getHours())}:${two(d.getMinutes())}`;
      return `${this.stamp(now.getTime())} ${front ? t.looking(this.user, since) : t.notLooking(this.user, since, this.phone.notifies())}`;
    } }, { trigger: 'piggyback' });
  }

  /* ---------- events ---------- */
  private push(type: string, text: string, meta: Record<string, unknown>, trigger: TriggerMode, blobs: BlobInput[] = []): void {
    const at = Date.now();
    void this.host?.pushEvent({ type, ts: new Date(at).toISOString(), source: COOLINK_ID, text: `${this.stamp(at)} ${text}`, meta, ...(blobs.length ? { blobs } : {}) }, { trigger });
  }
  private record(meta: Record<string, unknown>): void {
    void this.host?.pushEvent({ type: 'coolink-app.self', ts: new Date().toISOString(), source: COOLINK_ID, text: '', meta }, { deliver: false });
  }
  /** The phone's local time, with the date the first time and after it changes. */
  private stamp(ms: number): string {
    const d = new Date(ms), day = `${two(d.getMonth() + 1)}-${two(d.getDate())}`, time = `${two(d.getHours())}:${two(d.getMinutes())}`;
    if (day === this.dated) return `[${time}]`;
    this.dated = day;
    return `[${day} ${d.toLocaleDateString(this.lang === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'short' })} ${time}]`;
  }
}

/** The definition; `onCreate` gets the instance, for the page to call. */
export function coolinkDefinition(phone: Phone, onCreate: (world: CoolinkWorld) => void): WorldDefinition<CoolinkSection> {
  return {
    id: COOLINK_ID, label: 'CooLink', describe: DESCRIBE,
    defaults: () => ({ enabled: false, user: '', wakeOn: 'poke' }),
    create: (ctx) => { const world = new CoolinkWorld(ctx, phone); onCreate(world); return world; },
  };
}
