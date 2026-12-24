/**
 * Stands in for the computer until Cortico Link is wired up: the same calls and events the real link gives (link.js),
 * answered by a short script. Nothing here goes into the released app.
 */
import { bare } from './platform.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (text, actions = [], mood) => ({ text, actions, ...(mood ? { mood } : {}) });

export const COMPUTERS = [
  { id: 'study', name: '书房电脑', address: '192.168.1.20', version: '0.3.0' },
  { id: 'laptop', name: '笔记本', address: '192.168.1.37', version: '0.3.0' },
];

const at = (d, h, m) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, m, 0, 0); return t.getTime(); };
/** What Coo says as the preview opens. */
export const HELLO = [say('你来啦！', ['wave'], '开心')];
export const HISTORY = [
  { kind: 'user', ts: at(1, 21, 40), via: 'desk', text: '明天上午十点有个会，提醒我提前准备' },
  { kind: 'activity', ts: at(1, 21, 40), steps: ['设定闹钟'], ms: 900 },
  { kind: 'say', ts: at(1, 21, 41), beats: [say('记下啦，九点四十叫你。', [], '开心')] },
  { kind: 'say', ts: at(0, 9, 40), beats: [say('还有二十分钟开会，资料在桌面的「周会」文件夹里。', [], '认真')] },
  { kind: 'user', ts: at(0, 9, 41), via: 'desk', text: '收到，谢谢' },
  { kind: 'touch', ts: at(0, 9, 41), touch: 'pet' },
  { kind: 'say', ts: at(0, 9, 42), beats: [say('嘿嘿，加油！', [], '害羞')] },
];

const REPLIES = [
  [/累|困|忙|烦/, [say('辛苦啦！歇五分钟吧，我帮你看着时间。', ['happy'], '开心')]],
  [/你好|在吗|哈喽|嗨|hi|hello/i, [say('在呢！', ['wave'], '开心'), say('你出门啦？路上小心。', ['look'])]],
  [/跳|舞/, [say('看好了！', ['dance'], '开心')]],
  [/记一下|记住|帮我记/, [say('记下啦。', ['nod'], '认真')]],
  [/睡|晚安/, [say('晚安，明天见。', ['sleepy'], '犯困')]],
  [/喜欢|爱|可爱/, [say('……突然说这个干嘛。', ['shy'], '害羞')]],
];
const OTHERS = [
  [say('嗯嗯，我听着呢。', ['nod'])],
  [say('让我想想……', ['thinking'], '思考'), say('可以先从最小的那件开始。', ['happy'], '开心')],
  [say('好呀，等你回来我们一起弄。', ['excited'], '期待')],
];

/** Hears lines from a list, a character at a time. */
const SPOKEN = ['电脑上的导出跑完了吗？', '今天有点累', '你好呀，在干嘛呢'];
function createMockEars() {
  let n = 0, timer = 0, now = null;
  const end = () => { clearInterval(timer); const l = now; now = null; l?.on.end(l.text); };
  return {
    async start(on) { let i = -4; now = { on, text: SPOKEN[n++ % SPOKEN.length] }; timer = setInterval(() => { if (++i < 1) return; on.words(now.text.slice(0, i)); if (i > now.text.length + 4) end(); }, 170); return 'ok'; },
    enough: end, drop() { clearInterval(timer); now = null; },
  };
}
/** A phone that can do everything and asks for nothing. Coo over another app is drawn by the page itself. */
export function createMockPlatform({ packs }) {
  const heard = new Map(), home = () => heard.get('floating')?.(false);
  return {
    ...bare, can: { ...bare.can, notify: true, float: true, packs }, floats: true, ears: createMockEars(),
    heard, on: (type, fn) => heard.set(type, fn), allowNotify: async () => true, openApp: home, putAway: home,
    savePack: (entry, files) => fetch(`/packs/${entry.id}`, { method: 'POST', body: JSON.stringify({ entry, files: Object.fromEntries(files) }) }),
    removePack: (id) => fetch(`/packs/${id}`, { method: 'DELETE' }),
  };
}
export function createMockLink({ lives = 'computer' } = {}) {
  const heard = new Map();
  const emit = (type, d) => { for (const fn of heard.get(type) ?? []) fn(d); };
  let state = { phase: 'connected', computer: lives === 'computer' ? COMPUTERS[0] : null }, turn = 0, busy = false, paused = false;
  const setState = (s) => { state = { ...state, ...s }; emit('state', state); };

  async function answerTo(text) {
    busy = true;
    await wait(420);
    emit('status', { kind: 'think', text: '正在思考…' });
    await wait(1100);
    if (/闹钟|提醒|七点|出门/.test(text)) {
      emit('status', null);
      emit('ask', { id: `a${++turn}`, question: '晚上七点要出门，我现在帮你设个闹钟？', options: ['好，设上', '改成六点半', '不用了'], actions: ['look'] });
    } else if (/电脑|下载|文件|导出|屏幕/.test(text)) {
      emit('status', { kind: 'look', text: '正在查看电脑屏幕' });
      await wait(1700);
      emit('status', { kind: 'browse', text: '正在打开「导出」文件夹' });
      await wait(1500);
      emit('status', null);
      emit('activity', { steps: ['查看电脑屏幕', '打开「导出」文件夹'], ms: 3200 });
      emit('say', [say('导出跑完了，一共 12 个文件，都在「导出」文件夹里。', ['happy'], '开心'), say('要我打包发给你吗？', ['look'])]);
    } else {
      emit('status', null);
      emit('say', (REPLIES.find(([re]) => re.test(text))?.[1]) ?? OTHERS[turn++ % OTHERS.length]);
    }
    busy = false;
  }

  return {
    on(type, fn) { heard.set(type, [...(heard.get(type) ?? []), fn]); return this; },
    lives,
    get state() { return state; },
    get paused() { return paused; },
    history: async () => HISTORY, news: async () => [], refresh() {}, paired: true, canScan: true,
    start() { setTimeout(() => setState({}), 0); }, figure() {}, presence() {}, pause: async (on) => { paused = on; emit('paused', on); }, change: async () => {},
    look: async (address) => ({ id: address, name: address, address }),
    send(text, { images = [] } = {}) {
      if (state.phase !== 'connected') return false;
      if (images.length && !text) { emit('status', { kind: 'look', text: '正在查看图片' }); setTimeout(() => { emit('status', null); emit('say', [say('拍得真好看，这是哪儿呀？', ['excited'], '期待')]); }, 1800); return { queued: false }; }
      setTimeout(() => void answerTo(text), busy ? 2600 : 0);
    },
    answer(ask, a) {
      if (!a) return;
      setTimeout(() => emit('say', [say(a.index === 2 ? '好，那就不设。' : a.index === 1 ? '六点半，设好了。' : a.index === 0 ? '七点，设好了，到时候叫你。' : '明白了。', [a.index === 2 ? 'nod' : 'happy'], a.index === 2 ? undefined : '开心')]), 700);
    },
    touch() { /* the World would hear it */ },
    async scan(found) { for (const c of COMPUTERS) { await wait(900); found(c); } },
    async pair(computer, code) { await wait(700); return /^\d{6}$/.test(code) ? { ok: true } : { ok: false }; },
    async pairBy({ code }) { return { ...await this.pair(COMPUTERS[0], code), computer: COMPUTERS[0] }; },
    connect(computer) { setState({ phase: 'connecting', computer }); setTimeout(() => setState({ phase: 'connected' }), 900); },
    disconnect() { setState({ phase: 'offline' }); },
    emit, setState, computers: COMPUTERS,
  };
}
