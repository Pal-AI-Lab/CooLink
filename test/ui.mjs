/**
 * 界面检查:用装在本机的 Chrome 或 Edge 打开预览(写好的回答,不连电脑),在几种窗口大小、日夜两套颜色下走一遍各页。
 *
 *   npm run check:ui                       全部
 *   node test/ui.mjs phone sides           只跑名字里有这些字的几项
 *
 * 查的是哪一版布局都该成立的事:没有报错;内容不横向撑破;能按的东西在窗口里、不小于 44 像素;改窗口大小时页面和写了一半的话还在。
 * 另查三样东西对得上:模拟的连接和真的连接有同样的接口,没有电脑时界面也走得通,浏览器里不出现手机才有的设置。
 * 画面存到 dist/ui/,改样式前后各跑一遍,自己对着看。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOOKS, RESET, SCENES } from './looks.mjs';
import { cases } from './devices.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), out = join(root, 'dist/ui');
const BROWSERS = [process.env.BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
const browser = BROWSERS.find((p) => p && existsSync(p));
if (!browser) throw new Error('没找到 Chrome 或 Edge,用 BROWSER_PATH 指给它');
/** 宽和高的分档见 docs/architecture.md。 */
const SIZES = { small: [320, 640], phone: [360, 800], tall: [412, 915], unfolded: [673, 841], wide: [841, 673], tablet: [1280, 800], short: [360, 400] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const until = async (what, get) => { for (let i = 0; i < 150; i++) { const v = await get().catch(() => null); if (v) return v; await wait(100); } throw new Error(`等不到${what}`); };

const only = process.argv.slice(2);
if (!only.length) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const [port, debug] = [await freePort(), await freePort()], profile = mkdtempSync(join(tmpdir(), 'coolink-ui-'));
const server = spawn(process.execPath, [join(root, 'scripts/serve.mjs'), String(port)], { stdio: 'ignore' });
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const wrong = [], json = async (path, method = 'GET') => (await fetch(`http://127.0.0.1:${debug}${path}`, { method })).json();

/** 一个页面:各自的浏览器环境,记住的东西互不相干。 */
async function openPage(ws, name, query, [width, height], { before = '', change = null, host = '127.0.0.1', ready = '!!window.coolink?.stage?.layout' } = {}) {
  const { browserContextId } = await ws.ask('Target.createBrowserContext');
  const { targetId } = await ws.ask('Target.createTarget', { url: 'about:blank', browserContextId });
  const p = await connect(`ws://127.0.0.1:${debug}/devtools/page/${targetId}`);
  const bad = (what) => wrong.push(`${name}:${what}`);
  p.on('Runtime.exceptionThrown', (e) => bad(`报错 ${e.exceptionDetails.exception?.description ?? e.exceptionDetails.text}`));
  p.on('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') bad(`console.error ${e.args.map((a) => a.description ?? a.value).join(' ')}`); });
  await p.ask('Runtime.enable'); await p.ask('Page.enable');
  const size = (w, h) => p.ask('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const run = async (expression) => { const r = await p.ask('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  await size(width, height);
  if (before) await p.ask('Page.addScriptToEvaluateOnNewDocument', { source: before });
  if (change) {
    p.on('Fetch.requestPaused', async ({ requestId, request }) => { const body = change[1](await (await fetch(request.url)).text()); await p.ask('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/javascript' }], body: Buffer.from(body).toString('base64') }); });
    await p.ask('Fetch.enable', { patterns: [{ urlPattern: `*${change[0]}` }] });
  }
  await p.ask('Page.navigate', { url: `http://${host}:${port}/${query}` });
  await until(`${name} 装好`, () => run(ready));
  await wait(1200);
  return { bad, run, size, ask: p.ask, shot: async (file) => writeFileSync(join(out, `${file}.png`), Buffer.from((await p.ask('Page.captureScreenshot', { format: 'png' })).data, 'base64')) };
}
function connect(url) {
  return new Promise((ok, no) => {
    const s = new WebSocket(url), open = new Map(), heard = new Map(); let last = 0;
    s.onerror = () => no(new Error(url));
    s.onmessage = ({ data }) => { const m = JSON.parse(data); if (!m.id) { heard.get(m.method)?.(m.params); return; } const q = open.get(m.id); open.delete(m.id); if (m.error) q.no(new Error(m.error.message)); else q.ok(m.result); };
    s.onopen = () => ok({ on: (k, fn) => heard.set(k, fn), ask: (method, params = {}) => new Promise((yes, bad) => { open.set(++last, { ok: yes, no: bad }); s.send(JSON.stringify({ id: last, method, params })); }) });
  });
}
/** 在页面里跑:撑破窗口的、够不着的、太小的。开关一类由整行来按,滑杆的轨道本来就细,都不单独算。 */
const MEASURE = `(() => {
  const said = [], W = innerWidth, H = innerHeight, tag = (e) => (e.getAttribute('aria-label') || e.textContent.trim() || e.id || e.className).slice(0, 20);
  if (document.documentElement.scrollWidth > W + 1) said.push('整页横向撑破');
  for (const e of document.querySelectorAll('.page .scroll')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) said.push('页面内容横向撑破 ' + e.className);
  for (const e of document.querySelectorAll('#places button, #last button, #composer button, .answer, .a-head button, .p-head button')) {
    const r = e.getBoundingClientRect(); if (!r.width) continue;
    if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) said.push('在窗口外 ' + tag(e));
    if (r.width < 43.5 || r.height < 43.5) said.push('太小 ' + tag(e) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
  }
  return said;
})()`;

/** 面板靠弹簧升降,选项弹出来时先小后大:一直量到都对为止,四秒还不对才算。 */
async function check(p, where) {
  let said = [];
  for (let i = 0; i < 20; i++) { said = await p.run(MEASURE); if (!said.length) return; await wait(200); }
  for (const w of said) p.bad(`${where} ${w}`);
}
/** 每一种样子都走到,量一遍,拼成几张大图(dist/ui/looks-*.png)。每四个状态藏着的时候换一次窗口大小再换回来。 */
async function looks(ws, name, { dim, theme = 'light', scale = 1, edge = {}, corner = 48, palette = null }, part, parts) {
  const id = `${name}-${part + 1}`, p = await openPage(ws, `样子 ${name}`, '?mock', dim), shots = [];
  await p.run(`(() => { document.documentElement.style.setProperty('--corner', '${corner}px'); for (const [k, v] of Object.entries(${JSON.stringify(edge)})) document.documentElement.style.setProperty('--safe-' + k, v + 'px'); dispatchEvent(new Event('resize')); coolink.apply({ theme: '${theme}' }); if (${JSON.stringify(palette)}) coolink.wearSkin({ ...coolink.store.get().skin, palette: '${palette}' }); coolink.sizeText(${scale}); })()`);
  const mine = SCENES.filter((_, i) => Math.floor(i / (SCENES.length / parts)) === part);
  for (const [i, [scene, go, ms = 900]] of mine.entries()) {
    await p.run(RESET);
    if (i % 4 === 0) { await p.run("coolink.open('settings')"); await p.size(dim[0] + 40, dim[1]); await wait(150); await p.size(...dim); await wait(150); await p.run("coolink.open('talk')"); }
    await wait(350);
    await p.run(`void (async () => { ${go} })()`); await wait(ms);
    let said = [];
    for (let n = 0; n < 5; n++) { said = await p.run(LOOKS); if (!said.length) break; await wait(150); }
    for (const w of said) p.bad(`${scene} ${w}`);
    shots.push([scene, Buffer.from((await p.ask('Page.captureScreenshot', { format: 'png' })).data, 'base64')]);
  }
  await album(`looks-${id}`, shots, dim);
}
async function album(file, shots, [w, h]) {
  const { default: sharp } = await import('sharp'), per = Math.max(2, Math.min(8, Math.floor(2000 / Math.min(w, 380)))), tw = Math.min(w, Math.floor(2000 / per) - 8), th = Math.round(h * tw / w), CAP = 20;
  const parts = await Promise.all(shots.flatMap(([n, b], i) => { const left = (i % per) * (tw + 8), top = Math.floor(i / per) * (th + CAP + 8); return [sharp(b).resize(tw, th).toBuffer().then((input) => ({ input, left, top: top + CAP })), { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${CAP}"><text x="2" y="15" font-family="Consolas" font-size="14" fill="#fff">${n}</text></svg>`), left, top }]; }));
  await sharp({ create: { width: per * (tw + 8), height: Math.ceil(shots.length / per) * (th + CAP + 8), channels: 3, background: '#844' } }).composite(parts).png().toFile(join(out, `${file}.png`));
}
const LOOKED = {
  手机: { dim: [390, 844] }, 浅配色: { dim: [390, 844], palette: 'lemon' }, 夜间: { dim: [390, 844], theme: 'dark' }, 大字: { dim: [390, 844], scale: 1.3 }, 最大字: { dim: [412, 915], scale: 2 }, 窄: { dim: [320, 640], edge: { top: 24, bottom: 24 } },
  超大圆角: { dim: [412, 915], edge: { top: 36 }, corner: 64 }, 直角: { dim: [360, 640], edge: { top: 24 }, corner: 0 },
  分屏: { dim: [360, 400] }, 外屏: { dim: [352, 339], edge: { top: 24, bottom: 24 } }, 展开: { dim: [673, 841] }, 横屏: { dim: [844, 390], edge: { top: 24, left: 44, bottom: 16 } }, 平板: { dim: [1280, 800], theme: 'dark' },
};
async function walk(ws, name, dim, theme) {
  const id = `${name}-${theme}`, p = await openPage(ws, id, '?mock', dim);
  await p.run(`coolink.apply({ theme: '${theme}' })`);
  for (const page of ['talk', 'chat', 'dress', 'settings', 'connect']) {
    await p.run(`coolink.open('${page}')`); await wait(700);
    await check(p, page);
    await p.shot(`${id}-${page}`);
  }
  await p.run("coolink.open('talk'); coolink.send('晚上七点要出门')"); 
  await until(`${id} 的选项`, () => p.run("document.querySelectorAll('.answer').length"));
  await check(p, '提问');
  await p.shot(`${id}-ask`);
}
/** 折叠、展开、转屏:同一个页面,只是窗口变了。 */
async function fold(ws) {
  const p = await openPage(ws, '折叠', '?mock', SIZES.phone);
  await p.run("coolink.open('chat'); document.getElementById('text').value = '写了一半'");
  for (const dim of [SIZES.unfolded, SIZES.wide, SIZES.phone]) {
    await p.size(...dim); await wait(500);
    const [page, words] = await p.run("[coolink.panel.page, document.getElementById('text').value]");
    if (page !== 'chat' || words !== '写了一半') p.bad(`变成 ${dim.join('×')} 后停在 ${page},输入条里是「${words}」`);
    await check(p, dim.join('×'));
  }
}
/** 真的连接答得了的,预览的都要有;不靠电脑时界面上没有电脑,也说得上话。 */
async function sources(ws) {
  const p = await openPage(ws, '不靠电脑', '?mock=alone', SIZES.phone);
  const lacks = await p.run(`(async () => {
    const [{ createLink }, { bare }] = await Promise.all([import('/app/link.js'), import('/app/platform.js')]);
    const real = createLink({ phone: {}, platform: bare, keep: { get: () => null, set() {} } });
    return Object.keys(real).filter((k) => !(k in coolink.link));
  })()`);
  if (lacks.length) p.bad(`mock.js 比 link.js 少 ${lacks.join('、')}`);
  await p.run("coolink.open('settings')"); await wait(700);
  if (/电脑/.test(await p.run("document.querySelector('.page.settings').innerText"))) p.bad('设置里提到了电脑');
  if (!await p.run("document.querySelector('.page.settings').innerText.includes('暂停 Coo')")) p.bad('设置里没有暂停');
  await p.run("coolink.open('talk'); coolink.send('你好')");
  await until('不靠电脑时的回答', () => p.run("coolink.talk.open?.kind === 'say'"));
  await p.run("coolink.link.setState({ phase: 'offline' }); coolink.send('在吗')"); await wait(500);
  if (await p.run("document.getElementById('last').classList.contains('up') || !!document.querySelector('.finds')")) p.bad('没连上时叫人去找电脑');
  if (await p.run("document.getElementById('text').value") !== '在吗') p.bad('没连上时说的话没留在输入条里');
  await p.shot('alone-offline');
}
/** 没有外壳:第一次见面走得到填地址,做不到的事不留开关;配对和设置重开后还在。 */
async function plain(ws) {
  const p = await openPage(ws, '浏览器', '', SIZES.phone);
  await until('第一次见面的招呼', () => p.run("document.body.innerText.includes('你好，Coo！')"));
  await p.shot('browser-first');
  await p.run("coolink.open('settings')"); await wait(700);
  if (/通知|悬浮/.test(await p.run("document.querySelector('.page.settings').innerText"))) p.bad('设置里有浏览器做不到的开关');
  const kept = await p.run(`(async () => {
    const { openPairing, createStore } = await import('/app/keep.js'), { bare } = await import('/app/platform.js'), said = [];
    const eq = (what, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) said.push(what + ' ' + JSON.stringify(a)); };
    const box = new Map(), safe = { ...bare, can: { ...bare.can, secret: true }, secret: { get: async (n) => box.get(n) ?? null, set: async (n, v) => { if (v === null) box.delete(n); else box.set(n, v); } } }, pair = { token: 't', hub: 'h', computer: { id: 'c' } };
    localStorage.setItem('coolink.pair', JSON.stringify(pair));
    eq('网页里的配对', (await openPairing(bare)).get(), pair);
    const k = await openPairing(safe);
    eq('搬过去的配对', k.get(), pair); eq('网页里还留着', localStorage.getItem('coolink.pair'), null);
    eq('重开后的配对', (await openPairing(safe)).get(), pair);
    k.set(null); eq('移除后', (await openPairing(safe)).get(), null);
    localStorage.setItem('coolink.pair', JSON.stringify(pair));
    const refuses = { ...safe, secret: { get: async () => null, set: async () => { throw new Error('no'); } } };
    const loud = console.error; console.error = () => {}; eq('没存成也照样用', (await openPairing(refuses)).get(), pair); console.error = loud; eq('没存成就不该删', JSON.parse(localStorage.getItem('coolink.pair')), pair);
    localStorage.removeItem('coolink.pair');
    createStore({ a: 1 }).set({ b: 2 }); const s = createStore({ a: 1, c: 3 }).get(); eq('设置', [s.a, s.b, s.c], [1, 2, 3]);
    const put = (s) => localStorage.setItem('coolink.v2', s), steps = [({ old, ...s }) => ({ ...s, fresh: old }), (s) => ({ ...s, fresh: s.fresh * 2 })];
    put('{"old":3,"keep":1}'); createStore({ fresh: 0 }, steps); const up = createStore({ fresh: 0 }, steps).get(); eq('旧设置升级', [up.fresh, up.keep, up.old ?? null], [6, 1, null]);
    put('{"fresh":5,"form":9}'); createStore({}, steps).set({ b: 1 }); eq('更新的版本存的设置', JSON.parse(localStorage.getItem('coolink.v2')), { fresh: 5, b: 1, form: 9 });
    put('{坏了'); const quiet = console.warn; console.warn = () => {}; eq('读不出的设置', createStore({ a: 1 }).get(), { a: 1 }); console.warn = quiet; eq('读不出的留一份', localStorage.getItem('coolink.v2.broken'), '{坏了');
    return said;
  })()`);
  for (const w of kept) p.bad(`存储:${w}`);
}
/** 左右两边归系统时(横着的摄像头缺口、三个按键的导航条),能按的都让开。 */
async function sides(ws) {
  const p = await openPage(ws, '左右边缘', '?mock', SIZES.wide);
  await p.run("for (const [k, v] of [['left', 48], ['right', 40]]) document.documentElement.style.setProperty('--safe-' + k, v + 'px'); dispatchEvent(new Event('resize'))");
  for (const page of ['talk', 'chat', 'settings']) {
    await p.run(`coolink.open('${page}')`); await wait(700);
    const under = await p.run("[...document.querySelectorAll('#panel button, #panel textarea')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.matches('.grab') && (r.left < 48 || r.right > innerWidth - 40); }).map((e) => e.textContent.trim() || e.id)");
    if (under.length) p.bad(`${page} 压在系统的边上:${under.join('、')}`);
    await p.shot(`sides-${page}`);
  }
}
/** 摄像头挖孔有高有矮,展开和转屏时还会变:页面开着时换高度,Coo 说的话和角上的按钮都要在它下面。 */
async function holes(ws) {
  const p = await openPage(ws, '挖孔', '?mock', SIZES.short);
  for (const top of [24, 36, 59]) {
    await p.run(`document.documentElement.style.setProperty('--safe-top', '${top}px'); dispatchEvent(new Event('resize')); coolink.open('talk'); coolink.talk.clear(); coolink.talk.say([{ text: '${'这句话很长，会把气泡一直顶到最上面。'.repeat(8)}' }])`);
    await until('这句话', () => p.run("coolink.talk.open?.shown > 40 && !document.getElementById('bubble').hidden")); await wait(300);
    const under = await p.run(`['#places', '#bubble'].filter((s) => { const r = document.querySelector(s).getBoundingClientRect(); return !r.height || r.top < ${top}; })`);
    if (under.length) p.bad(`顶上 ${top} 像素归系统时,被挡住或没出现:${under.join('、')}`);
    await p.shot(`holes-${top}`);
  }
}
/** 屏幕缺一块或有一块归系统的各种样子:窗口、四边、圆角半径。 */
const BROKEN = {
  三键导航: { dim: [360, 800], top: 24, bottom: 48, corner: 20 },
  直角屏实体键: { dim: [360, 640], top: 24, corner: 0 },
  超大圆角: { dim: [412, 915], top: 36, corner: 64 },
  超大圆角什么都不报: { dim: [390, 844], corner: 64 },
  横屏超大圆角: { dim: [844, 390], corner: 64 },
  大圆角无手势条: { dim: [412, 915], top: 36, corner: 48 },
  曲面屏: { dim: [412, 915], top: 36, bottom: 24, left: 14, right: 14, corner: 40 },
  横屏孔在左: { dim: [844, 390], bottom: 16, left: 48, corner: 44 },
  横屏孔在右: { dim: [844, 390], bottom: 16, right: 48, corner: 44 },
  横屏三键: { dim: [800, 360], left: 36, right: 48 },
  折叠内屏: { dim: [673, 841], top: 40, bottom: 24, corner: 24 },
  小外屏: { dim: [361, 399], bottom: 84, corner: 41 },
  平板任务栏: { dim: [1280, 800], top: 24, bottom: 60, corner: 16 },
};
/** 在页面里跑:看得见又能按、能写的,有没有伸进系统的边,离屏幕的圆角够不够 12。量的是看得见的样子:没有底也没有框的按钮量里面的图标和字。 */
const HIDDEN = (b) => `(() => {
  const E = ${JSON.stringify({ top: 0, right: 0, bottom: 0, left: 0, corner: 0, ...b })}, R = E.corners ?? Array(4).fill(E.corner), W = innerWidth, H = innerHeight, said = [], tag = (e) => (e.getAttribute('aria-label') || e.textContent.trim() || e.id || e.className).slice(0, 14);
  for (const e of document.querySelectorAll('button:not(.grab), textarea, input:not([type=file]), .ask-sheet > div, .bubble, .banner, .camera p')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
    // 滚动区里露不全的、底下正淡出去的不算,滚一下就出来了
    const s = e.closest('.scroll, .tabs')?.getBoundingClientRect(); if (s && (r.top < s.top || r.bottom > s.bottom - 24 || r.left < s.left || r.right > s.right)) continue;
    const see = (x) => { const s = getComputedStyle(x); return x.tagName !== 'BUTTON' && x.tagName !== 'TEXTAREA' && !x.matches('p') || parseFloat(s.borderTopWidth) > 0 && !/, 0[)]$|transparent/.test(s.borderTopColor) || !/, 0[)]$|transparent/.test(s.backgroundColor); };
    if (e.closest('#panel') && r.top >= document.getElementById('panel').getBoundingClientRect().bottom) continue;
    const out = [r.left < E.left - 1 && '左', r.right > W - E.right + 1 && '右', r.top < E.top - 1 && '上', r.bottom > H - E.bottom + 1 && '下'].filter(Boolean);
    const field = e.closest('.c-field'), box = field ?? e, inner = !field && !see(e) && (() => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); })(), v = inner && inner.width ? inner : box.getBoundingClientRect(), round = inner ? 0 : Math.min(parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0, v.width / 2, v.height / 2) * (getComputedStyle(box).borderTopLeftRadius.endsWith('%') ? 0 : 1) || (getComputedStyle(box).borderTopLeftRadius === '50%' ? v.width / 2 : 0);
    // 滚动区里的滚一下就离开角落了,只要不被切到
    const near = Math.min(...[[v.left, v.top], [W - v.right, v.top], [v.left, H - v.bottom], [W - v.right, H - v.bottom]].map(([x, y], i) => { const c = R[[0, 1, 3, 2][i]], dx = c - x - round, dy = c - y - round; return dx > 0 && dy > 0 ? c - Math.hypot(dx, dy) - round : 99; })), cut = near < (s ? 0 : 11.5);
    if (out.length) said.push(tag(e) + ' 伸进' + out.join('') + '边'); if (cut) said.push(tag(e) + ' 离圆角只有 ' + near.toFixed(1));
  }
  return said;
})()`;
async function broken(ws, name, b) {
  const p = await openPage(ws, name, '?mock', b.dim), set = (o) => p.run(`for (const [k, v] of Object.entries(${JSON.stringify(o)})) document.documentElement.style.setProperty('--safe-' + k, v + 'px'); dispatchEvent(new Event('resize'))`);
  const { top = 0, right = 0, bottom = 0, left = 0 } = b;
  await p.run(`document.documentElement.style.setProperty('--corner', '${b.corner ?? 0}px')`);
  await set({ top, right, bottom, left });
  const look = async (where) => { let said = []; for (let i = 0; i < 12; i++) { said = await p.run(HIDDEN(b)); if (!said.length) break; await wait(200); } for (const w of said) p.bad(`${where} ${w}`); await p.shot(`broken-${name}-${where}`); };
  for (const page of ['chat', 'dress', 'settings', 'connect']) { await p.run(`coolink.open('${page}')`); await wait(500); await look(page); }
  await p.run("coolink.open('talk')");
  // Coo 走到两头,话和旁边的按钮跟着它
  for (const [side, share] of [['左头', 0], ['右头', 1]]) {
    await p.run(`coolink.stage.hush(); coolink.stage.walk(${share}, true); coolink.talk.say([{ text: '${'走到头了。'.repeat(6)}' }]); coolink.buttons.open()`);
    await wait(2600);
    const box = await p.run('(({ x, w, y }) => [x, x + w, y])(coolink.stage.layout.box)');
    if (box[0] < left - 1 || box[1] > b.dim[0] - right + 1 || box[2] < top - 1) p.bad(`Coo 在${side}时被挡住 ${box.map(Math.round)}`);
    await look(side);
    // 手指按在看见它的地方要按得着
    const hit = await p.run(`(async () => { const l = coolink.stage.layout, c = l.hit[0]; const w = document.getElementById('wall'), ev = (t) => w.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: c.x, clientY: c.y, bubbles: true })); w.setPointerCapture = () => {}; ev('pointerdown'); const held = coolink.stage.held; ev('pointercancel'); return held; })()`);
    if (!hit) p.bad(`Coo 在${side}时按不着`);
  }
  await p.run("coolink.buttons.close(); coolink.talk.clear(); coolink.sheet({ title: '标题', text: '一句话', go() {} })"); await wait(500); await look('弹窗');
  await p.run("coolink.back(); coolink.notify('一条通知')"); await wait(500); await look('横幅');
  // 外接键盘和悬浮键盘不占窗口,手势条还在
  await p.run("coolink.open('chat'); document.getElementById('text').focus()"); await wait(500); await look('打字');
}
/** 网页组件太旧:说清楚要更新什么,应用本身不启动。 */
async function old(ws) {
  const p = await openPage(ws, '旧网页组件', '', SIZES.small, { before: 'CSS.supports = () => false;', ready: "!!document.getElementById('tooOld')" });
  if (await p.run('!!window.coolink')) p.bad('还是启动了');
  if (!await p.run("/现在是 \\d+/.test(document.getElementById('tooOld').innerText)")) p.bad('没说现在的版本');
  await p.shot('too-old');
}
/** 断了又连上:对话只整个取一次,正翻着的地方不动,断着时电脑上说的补在后面。 */
async function reconnect(ws) {
  const p = await openPage(ws, '重连', '?mock', SIZES.phone);
  const [asked, was, now, last] = await p.run(`(async () => {
    const { link, chat, open } = coolink, wait = (ms) => new Promise((r) => setTimeout(r, ms)), list = chat.el.querySelector('.chat-list'); let n = 0;
    open('chat'); await wait(700);
    const all = link.history, more = { kind: 'user', ts: Date.now(), via: 'desk', text: '断着时在电脑上说的' }; let left = [more];
    link.history = () => { n++; return all(); }; link.news = async () => left.splice(0);
    for (let i = 0; i < 30; i++) chat.add({ kind: 'user', ts: Date.now(), text: '第 ' + i + ' 句' });
    list.scrollTop = 100; await wait(100); const was = list.scrollTop;
    for (let i = 0; i < 3; i++) { link.setState({ phase: 'offline' }); await wait(80); link.setState({ phase: 'connected' }); await wait(200); }
    return [n, was, list.scrollTop, list.lastChild.innerText];
  })()`);
  if (asked) p.bad(`又整个取了 ${asked} 次`);
  if (was !== now) p.bad(`翻到 ${was},重连后跳到 ${now}`);
  if (!last.includes('断着时在电脑上说的')) p.bad(`电脑上说的没补上,最后一句是「${last}」`);
}
/** 从通知里回答时没连着:先留着,重开也在,连上了只送一次。 */
async function kept(ws) {
  const p = await openPage(ws, '通知里的回答', '?mock', SIZES.phone);
  const said = await p.run(`(async () => {
    const { link, chat, platform } = coolink, wait = (ms) => new Promise((r) => setTimeout(r, ms)), sent = [], tell = platform.heard.get('answered'), shown = () => chat.el.innerText.split('通知里说的').length - 1, wrong = [];
    link.send = (t) => sent.push(t); coolink.open('chat');
    link.setState({ phase: 'offline' }); tell({ askId: '', text: '通知里说的' }); await wait(200);
    if (sent.length || shown()) wrong.push('没连着就算说了');
    if (JSON.parse(localStorage.getItem('coolink.v2')).unsaid.length !== 1) wrong.push('没存下来');
    link.setState({ phase: 'connected' }); await wait(300); link.setState({ phase: 'offline' }); link.setState({ phase: 'connected' }); await wait(300);
    if (sent.length !== 1 || shown() !== 1) wrong.push('连上后送了 ' + sent.length + ' 次,对话里有 ' + shown() + ' 句');
    return wrong;
  })()`);
  for (const w of said) p.bad(w);
}
/** 替安卓外壳应答的一段脚本:只会报自己是谁、找电脑,和交出一句通知里的回答。 */
const SHELL = `window.asked = []; const real = window.fetch; window.fetch = (u, ...a) => {
  const n = /^\\/host\\/hello\\?n=(.+)/.exec(u)?.[1]; if (!n) return real(u, ...a);
  const { port1: here, port2 } = new MessageChannel();
  here.onmessage = ({ data }) => { const { id, m } = JSON.parse(data), v = (x) => here.postMessage(JSON.stringify({ id, v: x ?? null })); asked.push(m);
    if (m === 'about') v({ device: 'x', version: '1', floats: true, over: false, can: { discover: true, secret: true, notify: true } });
    else if (m === 'scan') { setTimeout(() => here.postMessage(JSON.stringify({ on: 'found', d: { id: 'a', name: '甲', address: '1.1.1.1:1' } })), 200); setTimeout(() => here.postMessage(JSON.stringify({ on: 'found', d: { id: 'b', name: '乙', address: '1.1.1.2:1' } })), 700); setTimeout(v, 1000); }
    else if (m === 'answers') v([{ askId: '', text: '进程没了时的回答' }]); else v(); };
  dispatchEvent(new MessageEvent('message', { data: n, ports: [port2] })); return Promise.resolve(new Response('')); };`;
/** 隔着外壳:两处同时找电脑都找得全,外壳只找一次;应用被关掉时从通知里回的话,页面起来后要得到。 */
async function shell(ws) {
  const p = await openPage(ws, '外壳', '', SIZES.phone, { before: SHELL, host: 'coolink.localhost' });
  if (await p.run("coolink.store.get().unsaid[0]?.text") !== '进程没了时的回答') p.bad('没拿到外壳留着的回答');
  const [one, two, times] = await p.run(`(async () => {
    const one = [], two = [], { platform } = coolink; asked.length = 0;
    const a = platform.scan((c) => one.push(c.name)); await new Promise((r) => setTimeout(r, 400)); const b = platform.scan((c) => two.push(c.name)); await Promise.all([a, b]);
    return [one.join(), two.join(), asked.filter((m) => m === 'scan').length];
  })()`);
  if (one !== '甲,乙' || two !== '甲,乙') p.bad(`两处同时找电脑,一处找到「${one}」,另一处「${two}」`);
  if (times !== 1) p.bad(`外壳找了 ${times} 次`);
}
/** 在页面里跑:写着字的地方,字出了窗口或露不全的。 */
const CUT = `(() => {
  const said = [], name = (e) => e.textContent.trim().slice(0, 12);
  for (const e of document.querySelectorAll('#panel *, .ask-sheet *, #bubble *')) {
    const r = e.getBoundingClientRect(), own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || !r.width || !r.height || r.top > innerHeight || e.closest('.unseen, textarea, .l-text, .long .b-text') || getComputedStyle(e).display === 'inline') continue;
    const tabs = e.closest('.tabs');
    if (!tabs && (r.right > innerWidth + 1 || r.left < -1)) said.push('出了窗口 ' + name(e));
    else if (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 4) said.push('露不全 ' + name(e));
  }
  const t = document.getElementById('text'); if (t.offsetParent && !t.value && t.scrollHeight > t.clientHeight + 4) said.push('露不全 输入条的提示');
  return [...new Set(said)];
})()`;
/** 系统字号调大、文字换成长一半的语言:字都露得全,能按的还在窗口里。 */
async function words(ws, name, scale, longer) {
  // 每句后面接上自己的前一半;单独的数字和函数照旧
  const stretch = (s) => `${s}\nconst more = (o) => { for (const k in o) if (typeof o[k] === 'string') o[k] += o[k].slice(0, Math.ceil(o[k].length / 2)); else if (typeof o[k] === 'object') more(o[k]); }; more(T);`;
  const p = await openPage(ws, name, '?mock', SIZES.phone, longer ? { change: ['/app/text.js', stretch] } : {});
  await p.run(`coolink.sizeText(${scale})`);
  const look = async (where) => { await wait(700); await check(p, where); for (const w of await p.run(CUT)) p.bad(`${where} ${w}`); await p.shot(`words-${name}-${where}`); };
  for (const page of ['talk', 'chat', 'dress', 'settings', 'connect']) { await p.run(`coolink.open('${page}')`); await look(page); }
  await p.run("coolink.open('settings'); document.querySelector('.page.settings .scroll').scrollTop = 9999"); await look('settings-end');
  await p.run("coolink.open('talk'); coolink.link.setState({ phase: 'connecting' })"); await look('connecting');
  await p.run("coolink.sheet({ title: '标题', text: '一句话', go() {} })"); await look('sheet');
}
/** 读屏和键盘:弹窗开着时出不去,关了回到原处;重画不丢位置和写了一半的字;每页有标题;Coo 说的整句念一遍;戳和摸有按钮。 */
async function aloud(ws) {
  const p = await openPage(ws, '读屏', '?mock', SIZES.phone);
  const wrong = await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), on = () => document.activeElement, { open, sheet, link, back, chat, stage, talk } = coolink;
    await wait(2500);
    for (const page of ['chat', 'dress', 'settings', 'connect']) { open(page); await wait(100); if (!$('.page.' + page + ' h2, .page[data-page="' + page + '"] h2')?.textContent) wrong.push(page + ' 没有标题'); }
    open('settings'); await wait(500);
    const sound = () => [...document.querySelectorAll('.page.settings [role=switch]')].find((b) => b.textContent.includes('播放音效'));
    const first = sound(); first.focus(); first.click();
    if (on() !== sound() || on() === first) wrong.push('按了开关,重画后位置丢了');
    sheet({ title: '标题', text: '话', go() {} });
    if (!on().closest('.ask-sheet')) wrong.push('弹窗打开后不在里面');
    if (!$('#panel').inert || $('.ask-sheet').inert) wrong.push('弹窗后面的还按得到');
    let no = 0; sheet({ title: '第二个', closed: () => no++, go() {} }); back();
    if (no !== 1 || document.querySelectorAll('.ask-sheet').length !== 1 || !$('#panel').inert) wrong.push('关掉上面的弹窗,下面的也变了');
    back();
    if ($('#panel').inert || on() !== sound()) wrong.push('弹窗关了没回到原处');
    open('connect'); await wait(200);
    const address = () => $('.page.connect input'); address().focus(); address().value = '192.168.1'; await wait(1300);
    if (on() !== address() || address().value !== '192.168.1') wrong.push('找到电脑时,正在填的地址没了');
    open('talk'); talk.clear(); await wait(400); link.emit('say', [{ text: '整句念一遍。' }]); await wait(400);
    if ($('#aloud').textContent !== '整句念一遍。' || $('#bubble [aria-live]')) wrong.push('念的是「' + $('#aloud').textContent + '」');
    await wait(2500); stage.hush();
    const heard = [], was = link.touch; link.touch = (d) => heard.push(d.kind);
    const [poke, pet] = document.querySelectorAll('#forCoo button');
    for (const [b, kind] of [[pet, 'pet'], [poke, 'poke']]) { for (let i = 0; i < 6 && !heard.includes(kind); i++) { b.click(); await wait(1500); } if (!heard.includes(kind)) wrong.push('按钮没有' + kind + '到 Coo'); }
    return wrong;
  })()`);
  for (const w of wrong) p.bad(w);
  const { nodes } = (await p.ask('Accessibility.enable'), await p.ask('Accessibility.getFullAXTree'));
  for (const n of nodes) if (!n.ignored && ['button', 'switch', 'textbox', 'slider', 'radio', 'tab', 'image'].includes(n.role?.value) && !n.name?.value) p.bad(`没有名字的${n.role.value}`);
}
/** 很长的对话:打开得快,往上翻接得上;一直聊下去也不越积越多。 */
async function long(ws) {
  const p = await openPage(ws, '长对话', '?mock', SIZES.phone);
  await p.ask('Emulation.setCPUThrottlingRate', { rate: 6 });
  const { ms, wrong } = await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), { chat, open } = coolink, list = chat.el.querySelector('.chat-list'), n = 4000;
    open('chat'); await wait(700);
    const lines = Array.from({ length: n }, (_, i) => (i === n - 100 ? { kind: 'ask', ts: i * 1000, question: '问', options: ['甲', '乙'] } : { kind: 'user', ts: i * 1000, text: '第' + i + '句' }));
    const t = performance.now(); chat.fill(lines); list.offsetHeight; const ms = Math.round(performance.now() - t);
    if (!list.lastChild.innerText.includes('第' + (n - 1) + '句') || list.scrollHeight - list.scrollTop - list.clientHeight > 2) wrong.push('没停在最后');
    for (let i = 0; i < 4; i++) {
      list.scrollTop = 300; const at = list.getBoundingClientRect().top, seen = [...list.children].find((e) => e.getBoundingClientRect().top >= at), y = seen.getBoundingClientRect().top - at, count = list.children.length; await wait(250);
      if (list.children.length <= count) wrong.push('往上翻没有更早的'); if (Math.abs(seen.getBoundingClientRect().top - list.getBoundingClientRect().top - y) > 1) wrong.push('接上更早的时,正看着的跳了');
    }
    const nums = [...list.querySelectorAll('.me .line')].map((e) => Number(e.textContent.match(/\\d+/)[0])); if (nums.some((x, i) => i && x <= nums[i - 1])) wrong.push('顺序乱了');
    chat.end(); await wait(1500); list.scrollTop = list.scrollHeight;
    for (let i = 0; i < 400; i++) chat.add({ kind: 'user', ts: n * 1000 + i, text: '新' + i });
    if (list.children.length > 260) wrong.push('越积越多 ' + list.children.length); if (!list.lastChild.innerText.includes('新399')) wrong.push('最后一句不对');
    return { ms, wrong };
  })()`);
  for (const w of wrong) p.bad(w);
  if (ms > 500) p.bad(`4000 条打开要 ${ms} 毫秒`);
}
/** 要发的照片:缩小、转成 JPEG、一次最多四张;没弄好就按发送也送得出去,读不出的要说。 */
async function photos(ws) {
  const p = await openPage(ws, '照片', '?mock', SIZES.phone);
  const wrong = await p.run(`(async () => {
    const wrong = [], { pick, link } = coolink, c = document.createElement('canvas'), sent = []; c.width = 4000; c.height = 1000; c.getContext('2d').fillRect(0, 0, 9, 9);
    const file = new File([await new Promise((ok) => c.toBlob(ok))], 'a.b.png', { type: 'image/png' }), thumbs = () => document.querySelectorAll('#thumbs img').length;
    link.send = (t, o) => sent.push([t, o.images]);
    await pick([file, file, file, file, file]); if (thumbs() !== 4) wrong.push('选了五张,留下 ' + thumbs());
    for (let i = 0; i < 3; i++) document.querySelector('#thumbs button').click(); if (thumbs() !== 1) wrong.push('移除不了');
    document.getElementById('text').value = '看'; const busy = pick([file]); document.getElementById('composer').requestSubmit(); if (sent.length) wrong.push('没等照片弄好'); await busy; await new Promise((r) => setTimeout(r, 300));
    if (sent.length !== 1 || sent[0][0] !== '看' || sent[0][1].length !== 2) wrong.push('送出去 ' + JSON.stringify(sent.map((s) => [s[0], s[1].length])));
    const im = sent[0]?.[1][0], b = im && await createImageBitmap(new Blob([im.bytes])); if (im?.mime !== 'image/jpeg' || im.name !== 'a.b.jpg' || b.width !== 2048 || b.height !== 512) wrong.push('照片是 ' + [im?.mime, im?.name, b?.width, b?.height]);
    await pick([new File(['x'], 'a.heic', { type: 'image/heic' })]); if (!document.querySelector('.ask-sheet') || thumbs()) wrong.push('读不出的没说');
    return wrong;
  })()`);
  for (const w of wrong) p.bad(w);
}
/** 新布局自己的规矩:话不盖住 Coo 也不出窗口;选项在输入框上面,点了、关了各算什么;最近一句和电脑的状态写在同一行;宽窗口里对话一直开着。 */
const TALK = `(async () => {
  const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), { link, talk, stage, panel, open } = coolink, wide = innerWidth >= 600, low = innerHeight < 480;
  const box = (s) => $(s).getBoundingClientRect(), seen = (s) => { const n = $(s); return !!n && !!n.offsetParent && n.getBoundingClientRect().height > 0; }, settle = async (ok) => { for (let i = 0; i < 60 && !ok(); i++) await wait(100); return ok(); };
  const last = () => $('#pages .chat-list').lastChild.innerText.trim();
  await settle(() => !talk.open); await wait(600);
  // 很长的一句:写的时候和写完都在 Coo 和面板以外
  link.emit('say', [{ text: '${'这句话很长，要好几行才写得下。'.repeat(7)}' }]);
  await settle(() => talk.open?.shown > 60); await wait(low ? 1500 : 300);
  const b = box('#bubble'), c = stage.layout.box, floor = wide ? innerHeight : panel.y, right = wide ? box('#panel').left : innerWidth;
  if (b.top < 0 || b.left < 0 || b.right > right + 1 || b.bottom > floor + 1) wrong.push('气泡出了 Coo 的地方 ' + [b.left, b.top, b.right, b.bottom].map(Math.round));
  if (Math.min(b.right, c.x + c.w) - Math.max(b.left, c.x) > 12 && Math.min(b.bottom, c.y + c.h) - Math.max(b.top, c.y) > 12) wrong.push('气泡盖住了 Coo');
  if (seen('.b-all') === wide) wrong.push('「看全部」该出现时没有,或不该出现时有');
  if (!wide) { if (!$('.l-text').textContent.startsWith('这句话很长')) wrong.push('最近一句是「' + $('.l-text').textContent + '」'); $('.b-all').click(); if (panel.page !== 'chat') wrong.push('「看全部」没打开对话'); open('talk'); }
  talk.clear(); await wait(500);
  // 提问:点一个
  const told = [], was = link.answer; link.answer = (m, a) => told.push(a?.text ?? null);
  const ask = async () => { link.emit('ask', { askId: 'q' + told.length, question: '哪个好？', options: ['第一个', '${'第二个写得长一些，'.repeat(4)}', '<b>第三个</b>'] }); return settle(() => document.querySelectorAll('.answer').length === 3); };
  if (!await ask()) wrong.push('没有选项'); await wait(400);
  if ($('.answer b') || !document.querySelectorAll('.answer')[2].textContent.includes('<b>')) wrong.push('选项里的字当成了标签');
  if (box('.a-list').bottom > box('#composer').top + 1) wrong.push('选项压住了输入框');
  if (seen('#last')) wrong.push('提问时最近一句没让开');
  document.querySelector('.answer').click(); if (!document.querySelector('.answer.chosen svg')?.getBoundingClientRect().height) wrong.push('点中的没有勾'); await wait(900);
  if (seen('#answers') || told[0] !== '第一个' || last() !== '第一个') wrong.push('点了以后 ' + JSON.stringify([seen('#answers'), told, last()]));
  // 先不答
  await ask(); $('.a-head button').click(); await wait(300); if (seen('#answers') || told[1] !== null || last() !== '哪个好？') wrong.push('关掉以后 ' + JSON.stringify([told, last()]));
  // 在对话页里也在同一个地方,自己写也算回答;最后一句不被挡住
  open('chat'); await wait(700); await ask(); await wait(500);
  const q = $('#pages .chat-list').lastChild.getBoundingClientRect(); if (q.bottom > box('#answers').top + 1) wrong.push('问题被选项挡住了');
  $('#text').value = '都不要'; $('#composer').requestSubmit(); await wait(900); if (told[2] !== '都不要' || last() !== '都不要' || seen('#answers')) wrong.push('自己写的回答 ' + JSON.stringify([told, last()]));
  link.answer = was; open('talk'); await wait(500);
  // Coo 发来的图片
  coolink.chat.add({ kind: 'say', beats: [{ text: '看这张' }], images: ['data:image/gif;base64,R0lGODlhAQABAAAAACw='] }); if (!$('.msg.coo img')) wrong.push('Coo 发的图片没画出来');
  // 有事时那一行说有什么事,按钮管用;没事时不提
  link.disconnect(); await wait(400); if (!$('.l-text').textContent.includes('书房电脑') || !seen('#btnLink')) wrong.push('断开时没说');
  $('#btnLink').click(); await wait(200); if (!$('#last .spin')) wrong.push('点了连接没反应'); await settle(() => link.state.phase === 'connected'); await wait(200);
  coolink.apply({ paused: true }); if (!seen('#btnLink')) wrong.push('暂停时没说'); $('#btnLink').click(); await wait(200); if (coolink.store.get().paused || seen('#btnLink')) wrong.push('继续不管用');
  if (seen('#last') === wide) wrong.push('没事时那一行该在手机上有、宽屏里没有');
  // 两个入口:点开,再点收起;叉和 Esc 也收起
  const [shirt] = document.querySelectorAll('#places button');
  shirt.click(); if (panel.page !== 'dress') wrong.push('装扮打不开'); shirt.click(); if (panel.page !== 'talk') wrong.push('再点一次没收起');
  open('settings'); await wait(100); $('.page.settings .p-close').click(); if (panel.page !== 'talk' || document.activeElement.dataset.page !== 'settings') wrong.push('叉没收起设置,或焦点没回到入口');
  open('dress'); dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); if (panel.page !== 'talk') wrong.push('Esc 没收起');
  if (wide !== seen('.chat-list')) wrong.push(wide ? '宽屏里对话没开着' : '手机上对话没收起');
  return wrong;
})()`;
async function talks(ws, name, dim) { const p = await openPage(ws, `说话-${name}`, '?mock', dim); for (const w of await p.run(TALK)) p.bad(w); }
/** 在对话页里刚开口就展开成宽屏:话接着说,画面不停。 */
async function unfold(ws) {
  const p = await openPage(ws, '说着时展开', '?mock', SIZES.phone);
  await p.run("coolink.open('chat'); coolink.talk.clear(); coolink.link.emit('say', [{ text: '说到一半就展开了，这句要接着写。', actions: ['wave'] }])");
  await until('开口', () => p.run("coolink.talk.open?.kind === 'say' && coolink.talk.open.i === 0")); await p.size(841, 673); await wait(2500);
  if (await p.run("coolink.talk.open && coolink.talk.open.shown < 5")) p.bad('展开以后话没接着说');
}
/** 输入框藏着的时候(别的页、正在倾听)窗口或字号变了,回来以后字还在框的正中。 */
async function field(ws) {
  const p = await openPage(ws, '输入框', '?mock', SIZES.phone);
  for (const [hide, back] of [["coolink.open('settings')", "coolink.open('talk')"], ["coolink.open('dress')", "coolink.open('chat')"], ['coolink.voice.listen(true)', 'coolink.voice.listen(false)']]) for (const change of ['窗口', '字号']) {
    await p.run(hide); await wait(200);
    if (change === '窗口') { await p.size(640, 360); await wait(200); await p.size(...SIZES.phone); } else await p.run('coolink.sizeText(1.5)');
    await wait(200); await p.run(back); await wait(600);
    const off = await p.run("(() => { const t = document.getElementById('text').getBoundingClientRect(), f = document.querySelector('.c-field').getBoundingClientRect(), line = parseFloat(getComputedStyle(document.getElementById('text')).lineHeight); return [t.height - line, (t.top + t.bottom - f.top - f.bottom) / 2].map(Math.abs); })()");
    if (Math.max(...off) > 1) p.bad(`${hide} 时${change}变了,回来差 ${off.map((x) => x.toFixed(1))}`);
    await p.run('coolink.sizeText(1)');
  }
}
/** 屏幕圆角从 0 到 72、上下有没有系统的条:按钮和输入条离圆角至少 12,也不比该有的更靠里;键盘出来时底下的角不算。 */
async function corners(ws) {
  const p = await openPage(ws, '圆角', '?mock', SIZES.phone);
  const said = await p.run(`(async () => {
    const { edges, clearance, measure } = await import('/app/edges.js'), set = (k, v) => document.documentElement.style.setProperty(k, v + 'px'), said = [], $ = (s) => document.querySelector(s).getBoundingClientRect();
    for (let R = 0; R <= 72; R += 4) for (const top of [0, 24, 36]) for (const bottom of [0, 16, 24, 48]) {
      set('--corner', R); set('--safe-top', top); set('--safe-bottom', bottom); measure();
      const gear = [...document.querySelectorAll('#places button')].at(-1).getBoundingClientRect(), field = $('.c-field'), mic = $('#btnMain'), pad = parseFloat(getComputedStyle(document.getElementById('composer')).paddingBottom), at = R + '/' + top + '/' + bottom + ' ';
      for (const [n, x, y, r] of [['右上按钮', innerWidth - gear.right, gear.top, gear.height / 2], ['输入框', field.left, pad, 22], ['话筒', innerWidth - mic.right, pad, mic.height / 2]]) { const c = clearance(R, x, y, r); if (c < 11.5) said.push(at + n + ' ' + c.toFixed(1)); }
      if (!R && (edges.in.left !== 14 || edges.in.bottom !== Math.max(14, bottom + 10))) said.push(at + '直角屏也多让了');
      if (Math.max(edges.in.left, edges.in.right) > 24 || edges.in.top > Math.max(24, top + 8) || edges.in.bottom > Math.max(24, bottom + 10)) said.push(at + '让得太多 ' + JSON.stringify(edges.in));
    }
    set('--corner', 0); set('--corner-bottom-left', 64); set('--safe-top', 0); set('--safe-bottom', 0); measure();
    if (edges.in.right !== 14 || edges.in.top !== 14 || edges.in.left < 20) said.push('四个角没有分开算 ' + JSON.stringify(edges.in));
    // 外壳一个角也读不到时把数值拿掉,页面按 48 算
    document.documentElement.style.removeProperty('--corner'); document.documentElement.style.removeProperty('--corner-bottom-left'); measure();
    if (edges.in.left < 16 || edges.in.left > 17) said.push('没有数值时没按 48 算 ' + JSON.stringify(edges.in));
    set('--corner-bottom-left', 64); document.getElementById('text').focus();
    return said;
  })()`);
  for (const w of said) p.bad(w);
  await p.size(SIZES.phone[0], SIZES.phone[1] - 300); await wait(300);
  const low = await p.run("parseFloat(document.documentElement.style.getPropertyValue('--edge-bottom'))");
  if (low !== 14) p.bad(`键盘出来时底下还让着圆角 ${low}`);
}
/** 每一种真实的屏幕,走这几个最容易放不下的样子。样子不动,换屏幕,换过来还得对。 */
const ON_DEVICES = ['talk-long', 'ask-long', 'pair-wrong', 'chat-offline', 'dress', 'settings', 'connect-wrong', 'sheet-picture'], PARTS = 24, found = new Map();
async function devices(ws, part) {
  const mine = cases().filter((_, i) => i % PARTS === part); if (!mine.length) return;
  const p = await openPage(ws, `机型 ${part + 1}`, '?mock', mine[0].dim);
  const put = async ({ dim, safe, corner }) => {
    await p.size(...dim);
    await p.run(`(() => { const s = document.documentElement.style, c = ${JSON.stringify(corner)}; ['top', 'right', 'bottom', 'left'].forEach((k, i) => s.setProperty('--safe-' + k, ${JSON.stringify(safe)}[i] + 'px')); ['top-left', 'top-right', 'bottom-right', 'bottom-left'].forEach((k, i) => (c ? s.setProperty('--corner-' + k, c[i] + 'px') : s.removeProperty('--corner-' + k))); dispatchEvent(new Event('resize')); })()`);
  };
  for (const scene of ON_DEVICES) {
    const [, go, ms = 900] = SCENES.find(([n]) => n === scene);
    for (const [i, c] of mine.entries()) {
      await put(c);
      // 话说完会收起来,隔一会儿重来;别的摆一次就够
      if (i === 0 || (scene === 'talk-long' && i % 14 === 0)) { await p.run(RESET); await wait(300); await p.run(`void (async () => { ${go} })()`); await wait(ms); }
      await wait(60);
      const [top, right, bottom, left] = c.safe, measure = async () => [...await p.run(HIDDEN({ top, right, bottom, left, corners: c.corner ?? [48, 48, 48, 48] })), ...await p.run(LOOKS)];
      let said = await measure();
      for (let n = 0; n < 14 && said.length; n++) { await wait(120); said = await measure(); }
      for (const w of said) { const key = `${scene} ${w.replace(/-?\d+(\.\d+)?/g, '#')}`, was = found.get(key) ?? found.set(key, { w, on: [] }).get(key); was.on.push(`${c.name} ${c.dim.join('×')}`); }
      if (said.length && found.size < 40) await p.shot(`devices-${scene}-${c.name.replace(/[^\w\u4e00-\u9fff]+/g, '_')}`);
    }
  }
}
/** 弹窗的字再长,按钮也在窗口里。 */
async function dialog(ws) {
  const p = await openPage(ws, '长弹窗', '?mock', SIZES.short);
  await p.run(`coolink.sheet({ title: '标题', text: '${'很长的一段说明。'.repeat(80)}', go() {} })`); await wait(500);
  if (await p.run("[...document.querySelectorAll('.ask-sheet button')].some((b) => { const r = b.getBoundingClientRect(); return r.top < 0 || r.bottom > innerHeight; })")) p.bad('按钮在窗口外');
  await p.shot('long-dialog');
}
const TALKS = { 手机: SIZES.phone, 矮窗口: SIZES.short, 展开: SIZES.unfolded, 横屏: [844, 390], 平板: SIZES.tablet };
const WORDS = { 字号一点三: [1.3, false], 字号二: [2, false], 长文字: [1, true], 长文字大字号: [1.3, true] };
/** 调试台:换机型、转屏、合上展开时控件都在原处,手机不出舞台;键盘、返回、主屏幕是通的。 */
async function bench(ws) {
  const p = await openPage(ws, '调试台', 'preview', [1280, 900], { ready: "!!document.querySelector('#app')?.contentWindow?.coolink?.stage?.layout" });
  const wrong = await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), app = $('#app');
    const press = async (name) => { [...document.querySelectorAll('#tools button, .pick button')].find((b) => b.textContent === name).click(); await wait(500); };
    const places = () => [...document.querySelectorAll('#tools button, .pick button, .scenes button, #list')].map((b) => { const r = b.getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round); }).join(' '), was = places();
    const look = (what) => {
      if (places() !== was) wrong.push(what + ':控件挪了位置');
      const a = $('#area').getBoundingClientRect(), s = $('#slot').getBoundingClientRect();
      if (s.left < a.left || s.right > a.right || s.top < a.top || s.bottom > a.bottom) wrong.push(what + ':手机出了舞台');
      if (Math.abs(s.left + s.width / 2 - a.left - a.width / 2) > 1) wrong.push(what + ':手机不在中间');
    };
    for (const name of ['标准', '平板', 'Galaxy Z Flip7', 'Open', 'Mi 11 Pro']) {
      const row = [...document.querySelectorAll('#list [role=option]')].find((o) => o.firstChild.textContent === name);
      if (!row) { if (!name.startsWith('Galaxy')) wrong.push('没有 ' + name); continue; }
      row.click(); await wait(100); look(name);
      for (const how of ['左横', '右横', '倒', '竖']) { await press(how); look(name + how); }
      if (!$('#tools button:nth-child(2)').disabled) { await press('展开'); look(name + '展开'); await press('合上'); }
    }
    const full = app.contentWindow.innerHeight;
    await press('键盘'); if (app.contentWindow.innerHeight > full - 150) wrong.push('键盘出来页面没有变矮');
    $('[data-say]').click(); if (!app.contentDocument.getElementById('text').value) wrong.push('键盘写不进字');
    await press('返回'); if (!$('#keys').hidden || app.contentWindow.innerHeight !== full) wrong.push('返回收不起键盘');
    app.contentWindow.coolink.open('settings'); await press('返回'); if (app.contentWindow.coolink.panel.page !== 'talk') wrong.push('返回没有收起设置');
    await press('返回'); if (!$('#screen').classList.contains('gone')) wrong.push('没有可收的,返回没有回主屏幕');
    await press('回应用'); if ($('#screen').classList.contains('gone')) wrong.push('回不到应用');
    return wrong;
  })()`);
  wrong.forEach(p.bad);
  await p.shot('bench');
}
const extra = [bench, fold, sources, plain, sides, holes, old, reconnect, kept, shell, aloud, long, photos, dialog, unfold, field, corners];

try {
  const { webSocketDebuggerUrl } = await until('浏览器', () => json('/json/version'));
  await until('开发服务', async () => (await fetch(`http://127.0.0.1:${port}/`)).ok);
  const ws = await connect(webSocketDebuggerUrl);
  const jobs = [...Object.entries(SIZES).flatMap(([n, d]) => ['light', 'dark'].map((t) => [`${n}-${t}`, () => walk(ws, n, d, t)])), ...extra.map((f) => [f.name, () => f(ws)]), ...Object.entries(LOOKED).flatMap(([n, d]) => [0, 1, 2, 3, 4].map((k) => [`looks-${n}-${k + 1}`, () => looks(ws, n, d, k, 5)])), ...Array.from({ length: PARTS }, (_, k) => [`devices-${'abc'[Math.floor(k / 8)]}${k % 8 + 1}`, () => devices(ws, k)]), ...Object.entries(TALKS).map(([n, d]) => [`talks-${n}`, () => talks(ws, n, d)]), ...Object.entries(WORDS).map(([n, w]) => [`words-${n}`, () => words(ws, n, ...w)]), ...Object.entries(BROKEN).map(([n, b]) => [`broken-${n}`, () => broken(ws, n, b)])].filter(([n]) => !only.length || only.some((o) => n.includes(o)));
  if (!jobs.length) throw new Error(`没有叫 ${only.join('、')} 的检查`);
  // 大半时间在等动画,一次八个也不挤
  await Promise.all(Array.from({ length: 8 }, async () => { while (jobs.length) { const [n, go] = jobs.shift(); await go().catch((e) => wrong.push(`${n}:${e.message}`)); } }));
  for (const [key, { w, on }] of found) wrong.push(`机型 ${key.split(' ')[0]} ${w}:${on.length} 种屏幕,如 ${on.slice(0, 3).join('、')}`);
  await ws.ask('Browser.close').catch(() => {});
} finally { server.kill(); chrome.kill(); }
await wait(500);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* 浏览器还没放手,留给系统清 */ }
console.log(wrong.length ? `${wrong.length} 处不对:\n${[...new Set(wrong)].map((w) => `  ${w}`).join('\n')}` : `都对。画面在 dist/ui/`);
process.exit(wrong.length ? 1 : 0);
