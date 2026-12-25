/**
 * 界面检查:用装在本机的 Chrome 或 Edge 打开预览(写好的回答,不连电脑),在几种窗口大小、日夜两套颜色下走一遍每种样子(looks.mjs)。
 *
 *   npm run check:ui                       全部
 *   node test/ui.mjs looks-手机 bar         只跑名字里有这些字的几项
 *
 * 查的是哪一版布局都该成立的事:没有报错;内容不横向撑破;能按的东西在窗口里、不小于 44 像素;改窗口大小时页面和写了一半的话还在。
 * 另查三样东西对得上:模拟的连接和真的连接有同样的接口,没有电脑时界面也走得通,浏览器里不出现手机才有的设置。
 * 画面存到 dist/ui/,改样式前后各跑一遍,自己对着看。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOOKS, RESET, SCENES } from './looks.mjs';
import { cases } from './devices.mjs';
import { samplePack } from './pack.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), out = join(root, 'dist/ui');
const BROWSERS = [process.env.BROWSER_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
const browser = BROWSERS.find((p) => p && existsSync(p));
if (!browser) throw new Error('没找到 Chrome 或 Edge,用 BROWSER_PATH 指给它');
/** 宽和高的分档见 docs/architecture.md。 */
const SIZES = { small: [320, 640], phone: [360, 800], unfolded: [673, 841], wide: [841, 673], tablet: [1280, 800], short: [360, 400] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const until = async (what, get) => { for (let i = 0; i < 150; i++) { const v = await get().catch(() => null); if (v) return v; await wait(100); } throw new Error(`等不到${what}`); };

const only = process.argv.slice(2);
// 被打断的那几次留下的浏览器资料,一份近百兆。几组同时开跑时会抢着删,谁删掉都行
for (const d of readdirSync(tmpdir())) if (d.startsWith('coolink-ui-')) try { if (Date.now() - statSync(join(tmpdir(), d)).mtimeMs > 36e5) rmSync(join(tmpdir(), d), { recursive: true, force: true }); } catch { /* 别的一组正在删 */ }
if (!only.length) rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const [port, debug] = [await freePort(), await freePort()], profile = mkdtempSync(join(tmpdir(), 'coolink-ui-'));
const server = spawn(process.execPath, [join(root, 'scripts/serve.mjs'), String(port)], { stdio: 'ignore' });
const chrome = spawn(browser, ['--headless=new', `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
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
  for (const e of document.querySelectorAll('#places button, #last button, #composer button, .answer, .a-head button, .p-head button:not(.dial *)')) {
    const r = e.getBoundingClientRect(); if (!r.width) continue;
    if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) said.push('在窗口外 ' + tag(e));
    // 画得小的,用看不见的一圈补到够大
    const ring = getComputedStyle(e, '::after'), more = ring.position === 'absolute' ? Math.max(0, -parseFloat(ring.top)) * 2 : 0;
    if (r.width + more < 43.5 || r.height + more < 43.5) said.push('太小 ' + tag(e) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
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
    for (let n = 0; n < 5; n++) { said = [...await p.run(LOOKS), ...await p.run(MEASURE)]; if (!said.length) break; await wait(150); }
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
    for (const [where, p] of [['网页里', bare], ['系统里', safe]]) { (await openPairing(p)).set(pair); eq(where + '的配对', (await openPairing(p)).get(), pair); eq('网页里留着配对', !!JSON.parse(localStorage.getItem('coolink.pair')), p === bare); (await openPairing(p)).set(null); eq(where + '移除后', (await openPairing(p)).get(), null); localStorage.removeItem('coolink.pair'); }
    const quiet = console.warn; console.warn = () => {}; eq('系统打不开存的配对', (await openPairing({ ...safe, secret: { get: async () => { throw new Error('no'); } } })).get(), null); console.warn = quiet;
    createStore({ a: 1 }).set({ b: 2 }); const s = createStore({ a: 1, c: 3 }).get(); eq('设置', [s.a, s.b, s.c], [1, 2, 3]);
    localStorage.setItem('coolink.settings', '{坏了'); console.warn = () => {}; eq('读不出的设置', createStore({ a: 1 }).get(), { a: 1 }); console.warn = quiet;
    return said;
  })()`);
  for (const w of kept) p.bad(`存储:${w}`);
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
    const s = e.closest('.dial, .scroll')?.getBoundingClientRect(); if (s && (r.top < s.top || r.bottom > s.bottom - 24 || r.left < s.left || r.right > s.right)) continue;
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
/** 第一次取对话的时候又说了话:取回来的里面有的不重复,没有的接在后面。 */
async function meanwhile(ws) {
  const p = await openPage(ws, '取对话时说话', '?mock', SIZES.phone);
  const got = await p.run(`(async () => {
    const { link, chat } = coolink, wait = (ms) => new Promise((r) => setTimeout(r, ms)), at = Date.now(), old = { kind: 'user', ts: at - 3600000, text: '好', images: [] };
    let give; link.history = () => new Promise((r) => { give = r; }); chat.fill([]);
    link.setState({ phase: 'offline', computer: { id: '另一台', name: '另一台', address: '1.1.1.1:1' } }); link.setState({ phase: 'connected' }); await wait(200);
    chat.add({ kind: 'user', ts: Date.now(), text: '取回来的里面有' }); chat.add({ kind: 'user', ts: Date.now(), text: '好' }); link.emit('say', [{ text: '刚说的' }]);
    give([old, { kind: 'user', ts: at + 5000, text: '取回来的里面有', images: [] }]); await wait(300);
    return [...chat.el.querySelectorAll('.msg .line')].map((n) => n.textContent).join();
  })()`);
  if (got !== '好,取回来的里面有,好,刚说的') p.bad(`对话成了「${got}」`);
}
/** 从通知里回答时没连着:先留着,重开也在,连上了只送一次。 */
async function kept(ws) {
  const p = await openPage(ws, '通知里的回答', '?mock', SIZES.phone);
  const said = await p.run(`(async () => {
    const { link, chat, platform } = coolink, wait = (ms) => new Promise((r) => setTimeout(r, ms)), sent = [], tell = platform.heard.get('answered'), shown = () => chat.el.innerText.split('通知里说的').length - 1, wrong = [];
    link.send = (t) => sent.push(t); coolink.open('chat');
    link.setState({ phase: 'offline' }); tell({ askId: '', text: '通知里说的' }); await wait(200);
    if (sent.length || shown()) wrong.push('没连着就算说了');
    if (JSON.parse(localStorage.getItem('coolink.settings')).unsaid.length !== 1) wrong.push('没存下来');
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
    if (m === 'about') v({ device: 'x', version: '1', textScale: 1.3, allowed: { notify: false, float: true }, over: false, can: { discover: true, secret: true, notify: true } });
    else if (m === 'scan') { setTimeout(() => here.postMessage(JSON.stringify({ on: 'found', d: { id: 'a', name: '甲', address: '1.1.1.1:1' } })), 200); setTimeout(() => here.postMessage(JSON.stringify({ on: 'found', d: { id: 'b', name: '乙', address: '1.1.1.2:1' } })), 700); setTimeout(() => v('vpn'), 1000); }
    else if (m === 'allowNotify') v(false);
    else if (m === 'answers') v([{ askId: '', text: '进程没了时的回答' }]); else v(); };
  window.tell = (on, d) => port2.onmessage({ data: JSON.stringify({ on, d }) });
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
  for (const w of await p.run(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), { store, platform, change, open } = coolink, bad = [], size = () => getComputedStyle(document.documentElement).getPropertyValue('--text-scale').trim(), sheet = () => document.querySelector('.ask-sheet');
    if (size() !== '1.3') bad.push('一开始没跟手机的字号,是 ' + size());
    tell('textScale', 1.7); if (size() !== '1.7') bad.push('手机的字号变了没跟,是 ' + size()); tell('textScale', 1);
    change({ notify: true }); await wait(300); if (store.get().notify || !sheet()) bad.push('系统不让发通知,没说');
    asked.length = 0; sheet()?.querySelector('.primary').click(); await wait(300); if (!asked.includes('settings')) bad.push('没去系统设置');
    tell('allowed', { notify: true, float: true }); if (!store.get().notify) bad.push('在系统设置里允许了,回来通知还关着');
    store.set({ floating: true }); tell('allowed', { notify: false, float: false }); if (store.get().notify || store.get().floating) bad.push('系统收回了允许,开关还开着');
    tell('allowed', { notify: true, float: true }); if (store.get().notify) bad.push('没要通知,自己打开了');
    open('connect'); platform.scan = async () => 'wifi'; open('talk'); open('connect'); await wait(300); if (!document.querySelector('.page.connect').textContent.includes('没有连 Wi-Fi')) bad.push('没找到电脑,没说手机没连 Wi-Fi');
    return bad;
  })()`)) p.bad(w);
}
/** 在页面里跑:写着字的地方,字出了窗口或露不全的。 */
const CUT = `(() => {
  const said = [], name = (e) => e.textContent.trim().slice(0, 12);
  for (const e of document.querySelectorAll('#panel *, .ask-sheet *, #bubble *')) {
    const r = e.getBoundingClientRect(), own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || !r.width || !r.height || r.top > innerHeight || e.closest('.unseen, textarea, .l-text, .long .b-text') || getComputedStyle(e).display === 'inline') continue;
    const tabs = e.closest('.dial');
    if (!tabs && (r.right > innerWidth + 1 || r.left < -1)) said.push('出了窗口 ' + name(e));
    else if (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 4) said.push('露不全 ' + name(e));
  }
  const t = document.getElementById('text'); if (t.offsetParent && !t.value && t.scrollHeight > t.clientHeight + 4) said.push('露不全 输入条的提示');
  return [...new Set(said)];
})()`;
/** 文字换成长一半的语言:字都露得全,能按的还在窗口里。只调大字号的见 looks。 */
async function words(ws, name, scale) {
  // 每句后面接上自己的前一半;单独的数字和函数照旧
  const stretch = (s) => `${s}\nconst more = (o) => { for (const k in o) if (typeof o[k] === 'string') o[k] += o[k].slice(0, Math.ceil(o[k].length / 2)); else if (typeof o[k] === 'object') more(o[k]); }; more(T);`;
  const p = await openPage(ws, name, '?mock', SIZES.phone, { change: ['/app/text.js', stretch] });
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
    list.scrollTop = list.scrollHeight;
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
/** 展开、合上、转屏以后,写到一半的话和光标、所在的页、翻到的位置都还在;展开后面板的边正在中间的折痕上,没有按钮压着它。 */
async function turned(ws) {
  const p = await openPage(ws, '开合之间', '?mock', SIZES.phone), at = "(() => { const l = document.querySelector('.chat-list'), top = l.getBoundingClientRect().top; return [...l.querySelectorAll('.line')].find((n) => n.getBoundingClientRect().bottom > top + 4)?.textContent; })()";
  await p.run("(async () => { const { chat, open } = coolink, t = document.getElementById('text'); chat.fill(Array.from({ length: 50 }, (_, i) => ({ kind: i % 2 ? 'say' : 'user', ts: Date.now(), text: '第 ' + i + ' 句', beats: [{ text: '第 ' + i + ' 句' }] }))); open('chat'); await new Promise((r) => setTimeout(r, 700)); t.focus(); document.execCommand('insertText', false, '写到一半'); t.setSelectionRange(2, 2); document.querySelector('.chat-list').scrollTop = 600; await new Promise((r) => setTimeout(r, 300)); })()");
  const was = await p.run(at);
  for (const [w, h] of [[841, 673], [673, 841], [800, 360], SIZES.phone]) {
    await p.size(w, h); await wait(900);
    const [text, caret, page, focus, side] = await p.run("(() => { const t = document.getElementById('text'); return [t.value, t.selectionStart, coolink.panel.page, document.activeElement === t, document.getElementById('panel').getBoundingClientRect().left]; })()");
    if (text !== '写到一半' || caret !== 2 || page !== 'chat' || !focus) p.bad(`${w}×${h}:写着「${text}」,光标在 ${caret},页是 ${page},${focus ? '' : '没'}焦点`);
    if (await p.run(at) !== was) p.bad(`${w}×${h}:原来看着「${was}」,现在是「${await p.run(at)}」`);
    if (h > 400 && w > 600) {
      if (Math.abs(side - w / 2) > 1) p.bad(`${w}×${h}:面板从 ${side} 开始,折痕在 ${w / 2}`);
      const on = await p.run(`(() => { coolink.buttons.open(); const m = innerWidth / 2, l = [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 2 && r.left < m - 1 && r.right > m + 1 && !b.closest('.unseen, [hidden]'); }).map((b) => b.getAttribute('aria-label') || b.textContent || b.className); coolink.buttons.close(); return l.join(); })()`);
      if (on) p.bad(`${w}×${h}:折痕上压着「${on}」`);
    }
  }
}
/** 只用外接键盘和鼠标:Tab 走得到每样东西,看得见焦点在哪;回车发出去,Esc 逐层收;滚轮翻对话,鼠标拖面板。 */
async function hands(ws) {
  const p = await openPage(ws, '键盘和鼠标', '?mock', SIZES.phone), CODES = { Tab: 9, Enter: 13, Escape: 27, ArrowRight: 39 };
  const key = async (k) => { for (const type of ['keyDown', 'keyUp']) await p.ask('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: CODES[k], ...(k === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); await wait(60); };
  const mouse = (type, x, y, more = {}) => p.ask('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more });
  const on = "(() => { const e = document.activeElement; return e === document.body ? '' : (e.getAttribute('aria-label') || e.textContent.trim() || e.id); })()";
  await p.run('coolink.talk.clear()');
  const seen = new Set();
  for (let i = 0; i < 24; i++) { await key('Tab'); const n = await p.run(on); if (n) seen.add(n); if (n && !await p.run("(() => { const e = document.activeElement; return e.matches('textarea, .unseen') || [e, e.querySelector('svg')].some((n) => n && getComputedStyle(n).outlineStyle !== 'none'); })()")) p.bad(`焦点在「${n}」上看不出来`); }
  for (const want of ['戳', '装扮', '设置', '说']) if (![...seen].some((n) => n.includes(want))) p.bad(`Tab 走不到「${want}」,走到的有 ${[...seen].join('、')}`);
  await p.run("document.querySelector('#places [data-page=\"settings\"]').focus()"); await key('Enter'); await wait(600);
  if (await p.run('coolink.panel.page') !== 'settings') p.bad('回车没打开设置');
  await key('Escape'); await wait(500); if (await p.run('coolink.panel.page') !== 'talk') p.bad('Esc 没收起设置');
  await p.run("document.getElementById('text').focus()"); await p.ask('Input.insertText', { text: '键盘打的' }); await key('Enter'); await wait(300);
  if (await p.run("document.getElementById('text').value") || !await p.run("coolink.chat.el.textContent.includes('键盘打的')")) p.bad('回车没发出去');
  await key('Escape'); await p.run("coolink.talk.clear(); coolink.chat.fill(Array.from({ length: 50 }, (_, i) => ({ kind: 'user', ts: Date.now(), text: '第 ' + i })))"); await wait(400);
  const y = await p.run('coolink.panel.y'); await mouse('mousePressed', 180, y + 8); for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', 180, y + 8 - i * 26, { buttons: 1 }); await wait(16); } await mouse('mouseReleased', 180, y - 252); await wait(700);
  if (await p.run('coolink.panel.page') !== 'chat') p.bad('鼠标拉不起对话');
  const top = await p.run("document.querySelector('.chat-list').scrollTop"); await mouse('mouseWheel', 180, 600, { deltaX: 0, deltaY: -300, button: 'none', buttons: 0 }); await wait(500);
  if (await p.run("document.querySelector('.chat-list').scrollTop") >= top) p.bad('滚轮翻不动对话');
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
      const gear = [...document.querySelectorAll('#places button')].at(-1).getBoundingClientRect(), field = $('.c-field'), mic = $('#btnTalk'), pad = parseFloat(getComputedStyle(document.getElementById('composer')).paddingBottom), at = R + '/' + top + '/' + bottom + ' ';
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
  await p.size(SIZES.phone[0], SIZES.phone[1] - 300); let low; for (let i = 0; i < 20 && low !== 14; i++) { await wait(100); low = await p.run("parseFloat(document.documentElement.style.getPropertyValue('--edge-bottom'))"); }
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
/** 对话里的动作折叠和 Coopanion 的对话页一个规矩:连着超过三行折成一行,Coo 的和人的分开数;正在做的一行跟着长,做完了展开着的还展开着。 */
async function steps(ws) {
  const p = await openPage(ws, '动作折叠', '?mock', SIZES.phone);
  const wrong = await p.run(`(async () => {
    const wrong = [], { chat, open } = coolink, list = document.querySelector('.chat-list'), wait = (ms) => new Promise((r) => setTimeout(r, ms)); open('chat');
    const did = (...steps) => ({ kind: 'activity', ts: Date.now(), steps, ms: 1000 }), act = (n) => Array.from({ length: n }, () => did('pet_act')), touch = (n) => Array.from({ length: n }, () => ({ kind: 'touch', ts: Date.now(), touch: 'pet' })), say = () => [{ kind: 'say', ts: Date.now(), beats: [{ text: '话' }] }];
    const rows = () => [...list.children].map((n) => (n.matches('.run') ? n.querySelector('button').lastChild.textContent.split(' · ')[0] : n.matches('.msg') ? '话' : n.matches('.chat-time') ? '时间' : '行')).filter((t) => t !== '时间').join(' ');
    const eq = (what, got, want) => { if (got !== want) wrong.push(what + ':' + got + ',该是 ' + want); };
    const cases = [[[...act(3), ...say(), ...act(4), ...say(), ...touch(3), ...say(), ...touch(4)], '行 行 行 话 连续 4 个动作 话 行 行 行 话 你连续做出了 4 个动作'],
      [[...act(2), ...touch(3), ...act(2), ...touch(4), ...act(5)], '行 行 行 行 行 行 行 你连续做出了 4 个动作 连续 5 个动作']];
    for (const [items, want] of cases) { chat.fill(items); eq('整份画', rows(), want); chat.fill([]); for (const m of items) chat.add(m); eq('一行行来', rows(), want); }
    chat.fill([]); for (const m of act(3)) chat.add(m); list.querySelector('.steps button').click(); chat.add(did('pet_act')); eq('原来展开着一行', list.querySelector('.run > button').getAttribute('aria-expanded'), 'true');
    const end = () => list.scrollHeight - list.scrollTop - list.clientHeight < 2; chat.fill(Array.from({ length: 40 }, () => say()[0])); list.scrollTop = 0; await wait(100); chat.add({ kind: 'user', text: '电脑上说的', via: 'desk' }); eq('电脑上说的不打断往回看', end(), false); chat.add({ kind: 'user', text: '我说的' }); eq('自己发的看得到', end(), true);
    chat.fill([]); for (const m of act(4)) chat.add(m); list.querySelector('.run button').click(); for (const m of touch(5)) chat.add(m); eq('点开的一串,后面再来别的还开着', list.querySelector('.run button').getAttribute('aria-expanded') + list.querySelector('.run .rows').hidden, 'truefalse');
    // 往上翻的时候接上前面的
    chat.fill([...act(30), ...say(), ...act(70)]); eq('只画了后面', list.querySelector('.run').lastChild.children.length, 60); list.scrollTop = 0; for (let i = 0; i < 30 && !rows().startsWith('连续 30'); i++) await wait(100); eq('翻到前面', rows(), '连续 30 个动作 话 连续 70 个动作');
    const head = (n) => n.querySelector('button').lastChild.textContent;
    chat.fill(say()); chat.doing('正在想'); chat.live(['pet_cua_screenshot'], 'pet_cua_screenshot'); let live = list.lastChild;
    eq('正在做一件', head(live), '操作电脑 · 1 步'); if (list.querySelector('.doing')) wrong.push('有了步骤,三个点还在');
    live.querySelector('button').click(); chat.live(['pet_cua_screenshot', 'alarm_set'], 'alarm_set'); eq('正在做两件', head(live), '完成了 2 项操作 · 设定闹钟'); eq('还是同一行', list.lastChild === live, true); eq('步骤', live.querySelectorAll('li').length, 2);
    chat.add({ kind: 'user', text: '嗯' }); eq('人说了话,正在做的还在最下面', list.lastChild === live, true);
    chat.add(did('pet_cua_screenshot', 'alarm_set')); chat.live([]); eq('做完了还展开着', [...list.querySelectorAll('.steps button')].map((b) => b.getAttribute('aria-expanded')).join(), 'true'); eq('正在做的收走了', !!list.querySelector('.live'), false);
    chat.doing(null); if (list.querySelector('.doing')) wrong.push('三个点没收走');
    const ol = list.querySelector('.steps ol'); await wait(300); const tall = ol.offsetHeight; list.querySelector('.steps button').click(); const slide = ol.getAnimations()[0]; if (!slide) wrong.push('收起没有过渡'); else { slide.pause(); slide.currentTime = 100; if (!(ol.offsetHeight > 0 && ol.offsetHeight < tall)) wrong.push('收起一半时高 ' + ol.offsetHeight + '/' + tall); slide.finish(); } await wait(50); eq('收起了', ol.hidden, true);
    return wrong;
  })()`);
  wrong.forEach(p.bad);
}
const TALKS = { 手机: SIZES.phone, 矮窗口: SIZES.short, 展开: SIZES.unfolded, 横屏: [844, 390], 平板: SIZES.tablet };
const WORDS = { 长文字: 1, 长文字大字号: 1.3 };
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
    const hold = [...document.querySelector('[aria-label=\"拿法\"]').children].map((b) => b.textContent).join(' '); if (hold !== '竖 左横 右横') wrong.push('拿法里有 ' + hold); if ([...document.querySelectorAll('button')].some((b) => !b.hidden && !b.textContent.trim() && !b.ariaLabel && !b.querySelector('svg'))) wrong.push('有空按钮');
    for (const name of ['标准', '平板', 'Galaxy Z Flip7', 'Open', 'Mi 11 Pro']) {
      const row = [...document.querySelectorAll('#list [role=option]')].find((o) => o.firstChild.textContent === name);
      if (!row) { if (!name.startsWith('Galaxy')) wrong.push('没有 ' + name); continue; }
      row.click(); await wait(100); look(name);
      for (const how of ['左横', '右横', '竖']) { await press(how); look(name + how); }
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
/** 输入栏:加号和话筒在一条里,写了字才有发送;字多了变高,变的每一帧底边不动、不出屏;加号弹出两项;写到一半说的话接在后面。 */
async function bar(ws) {
  const p = await openPage(ws, '输入栏', '?mock', SIZES.phone);
  for (const w of await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), box = (s) => $(s).getBoundingClientRect(), seen = (s) => !!$(s)?.offsetParent;
    const type = (t) => { const n = $('#text'); n.focus(); n.value = t; n.dispatchEvent(new Event('input')); };
    await wait(600); coolink.talk.clear();
    const low = box('.c-field'); if (seen('#btnSend') || !seen('#btnTalk') || !seen('#btnImage')) wrong.push('空着时该只有加号和话筒');
    type('在吗'); if (!seen('#btnSend') || $('.c-field').classList.contains('tall') || Math.abs(box('.c-field').height - low.height) > 1) wrong.push('一行字时该有发送,且还是一行高');
    const film = async (t) => { type(t); let off = 0, last = -1, steps = 0; for (const end = performance.now() + 420; performance.now() < end || $('.c-field').classList.contains('growing');) { await new Promise((r) => requestAnimationFrame(() => setTimeout(r))); const f = box('.c-field'); off = Math.max(off, Math.abs(f.bottom - low.bottom), Math.abs(box('#btnTalk').bottom - f.bottom)); if (Math.abs(f.height - last) > .5) steps++; last = f.height; } return [off, steps]; };
    const long = '这一段写得比较长,'.repeat(12), [off, steps] = await film(long);
    if (off > 2.5) wrong.push('变高时底边晃了 ' + off.toFixed(1)); if (steps < 3) wrong.push('变高没有动画'); if (!$('.c-field').classList.contains('tall')) wrong.push('字多了没分成两层');
    if (box('#text').bottom > box('#btnTalk').top + 1) wrong.push('字压到按钮那一排');
    type('短'); if (!$('.c-field').classList.contains('tall')) wrong.push('删短一点就缩回去了,会来回跳');
    const [off2] = await film(''); if (off2 > 2.5) wrong.push('变矮时底边晃了 ' + off2.toFixed(1)); if (Math.abs(box('.c-field').height - low.height) > 1 || seen('#btnSend')) wrong.push('清空后没回到一行');
    $('#btnImage').click(); const items = [...document.querySelectorAll('.adds button')]; if (items.map((b) => b.textContent).join() !== '拍照,从相册选') wrong.push('加号里不是拍照和相册'); if (box('.adds').bottom > box('.c-field').top) wrong.push('选项栏压着输入栏');
    if (!coolink.back() || seen('.adds')) wrong.push('返回键收不掉选项栏'); $('#btnImage').click(); $('.adds-back').click(); if (seen('.adds')) wrong.push('点别处收不掉选项栏');
    let gave = null; const media = navigator.mediaDevices, real = media.getUserMedia.bind(media); media.getUserMedia = async () => { throw new Error('no'); };
    $('#btnImage').click(); $('.adds button').click(); await wait(300); if (!$('.ask-sheet')) wrong.push('没有相机时没说'); coolink.back(); await wait(300);
    const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); g.fillStyle = 'red'; g.fillRect(0, 0, 640, 480); const tick = setInterval(() => g.fillRect(0, 0, 640, 480), 50); media.getUserMedia = async () => (gave = c.captureStream(20));
    $('#btnImage').click(); $('.adds button').click(); for (let i = 0; i < 30 && !$('.camera video')?.videoWidth; i++) await wait(100); if (!seen('.shutter')) wrong.push('相机没打开'); $('.shutter')?.click(); await wait(900); clearInterval(tick);
    if (document.querySelectorAll('#thumbs img').length !== 1) wrong.push('拍的照片没放进来'); if (gave?.getTracks().some((t) => t.readyState === 'live')) wrong.push('相机没关'); media.getUserMedia = real; $('#thumbs button')?.click();
    type('写到一半'); const sent = []; const was = coolink.link.send; coolink.link.send = (t) => sent.push(t); coolink.voice.listen(true); for (let i = 0; i < 40 && $('#text').value === '写到一半'; i++) await wait(200);
    if (!$('#text').value.startsWith('写到一半') || $('#text').value === '写到一半' || sent.length) wrong.push('写到一半说的话没接在后面'); if (!seen('#text')) wrong.push('边写边说时看不见字');
    $('#composer').requestSubmit(); await wait(100); if (sent.length !== 1 || coolink.voice.open) wrong.push('发出去以后还在听'); coolink.link.send = was;
    return wrong;
  })()`)) p.bad(w);
}
/** 装扮:拨到哪件 Coo 就试哪件,没换上之前不算数;撤销、重做、放弃、收藏;离开就换回来,草稿还在。 */
async function dressing(ws, name, dim) {
  const p = await openPage(ws, `装扮-${name}`, '?mock', dim);
  for (const w of await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)], { store, stage, open, chat, link } = coolink;
    const part = async (n) => { all('.parts > button').find((b) => b.getAttribute('aria-label') === n).click(); await wait(600); }, shown = () => getComputedStyle(document.documentElement).getPropertyValue('--skin-eye').trim(), told = [], until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await wait(100); await wait(300); }; link.figure = (f) => told.push(f);
    const centred = (dial) => { const d = $(dial).getBoundingClientRect(), a = $(dial + ' > .at').getBoundingClientRect(), up = getComputedStyle($(dial)).flexDirection === 'column'; return Math.abs(up ? a.top + a.height / 2 - d.top - d.height / 2 : a.left + a.width / 2 - d.left - d.width / 2); };
    await wait(800); coolink.talk.clear(); open('dress'); await wait(1600); const eye = shown(), kept = JSON.stringify(store.get().skin), rows = chat.el.querySelector('.chat-list').children.length;
    const l = stage.layout, mid = $('#podium').getBoundingClientRect(); if (Math.abs(l.x - mid.left - mid.width / 2) > 8 || Math.abs(l.y - mid.top - mid.height / 2) > 4) wrong.push('Coo 没站在台子上 ' + [l.x, l.y, mid.left + mid.width / 2, mid.top + mid.height / 2].map(Math.round));
    const order = all('.parts > button').map((b) => b.getAttribute('aria-label')).slice(0, 3).join(); if (order !== '大小,收藏,形象') wrong.push('部位的次序是 ' + order); if ($('.parts > .at')?.getAttribute('aria-label') !== '收藏') wrong.push('打开时停在 ' + $('.parts > .at')?.getAttribute('aria-label'));
    // 换部位、有没有改动,页面的上沿和两排拨盘都不动
    const still = () => [coolink.panel.top, ...['.w-body', '[data-wear]', '[data-save]'].flatMap((s) => { const b = $(s).getBoundingClientRect(); return [b.left, b.top - $('#panel').getBoundingClientRect().top, b.width]; })].map(Math.round).join(), stood = still(); for (const b of all('.parts > button').map((x) => x.getAttribute('aria-label'))) { await part(b); if (still() !== stood) wrong.push(b + ' 让页面动了 ' + stood + ' → ' + still()); if (b === '头顶' && !$('.w-more .dots')?.offsetWidth || b === '形象' && !$('.w-more .w-chip')?.offsetWidth) wrong.push(b + ' 的标题行里没有东西可点'); }
    await part('配色'); const picks = $('.picks'), up = getComputedStyle(picks).flexDirection === 'column', from = up ? picks.scrollTop : picks.scrollLeft, one = up ? $('.picks > button').offsetHeight : $('.picks > button').offsetWidth;
    // 像手指那样拨过四格
    const finger = (t, on) => picks.dispatchEvent(new TouchEvent(t, { touches: on ? [new Touch({ identifier: 1, target: picks })] : [] })); finger('touchstart', 1); for (let i = 1; i <= 16; i++) { picks.scrollTo({ [up ? 'top' : 'left']: from + one * i / 4, behavior: 'instant' }); await wait(i === 8 ? 400 : 16); } finger('touchend'); await wait(600);
    if ($('.picks > .at')?.getAttribute('aria-label') !== '红狐狸') wrong.push('拨过四格停在 ' + $('.picks > .at')?.getAttribute('aria-label')); if (centred('.picks') > 1.5) wrong.push('选中的没在正中 ' + centred('.picks')); if (centred('.parts') > 1.5) wrong.push('部位没在正中 ' + centred('.parts'));
    if (still() !== stood) wrong.push('有了改动让页面动了 ' + stood + ' → ' + still()); if (shown() === eye) wrong.push('拨过去 Coo 没试穿'); if (JSON.stringify(store.get().skin) !== kept) wrong.push('还没换上就存了');
    $('#tries button').click(); await wait(500); if (shown() !== eye || !$('#tries button').disabled) wrong.push('拨一次该是一步,撤销没回到原样 ' + [eye, shown(), $('#tries button').disabled, $('.picks > .at')?.getAttribute('aria-label')]); all('#tries button')[1].click(); await wait(500); if (shown() === eye) wrong.push('重做不管用');
    $('[data-revert]').click(); await wait(400); if (shown() !== eye || !$('[data-wear]').disabled) wrong.push('放弃更改不管用'); $('#tries button').click(); await wait(400);
    open('talk'); await wait(500); if (shown() !== eye) wrong.push('没换上就离开,Coo 没换回来'); if (told.length) wrong.push('试穿也告诉了 Coo'); open('dress'); await wait(700); if (shown() === eye) wrong.push('回来时草稿没了');
    await part('大小'); $('.ruler').focus(); for (let i = 0; i < 4; i++) $('.ruler').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); await wait(400); if ($('.w-scale output').textContent !== '120%') wrong.push('刻度读数是 ' + $('.w-scale output').textContent); if (store.get().scale !== 1) wrong.push('大小没换上就存了');
    $('[data-save]').click(); if (store.get().looks[0]?.name !== 'Coo · 红狐狸') wrong.push('收藏的名字是 ' + store.get().looks[0]?.name); $('[data-wear]').click(); await wait(300); if (store.get().skin.palette !== 'fox' || store.get().scale !== 1.2) wrong.push('换上不管用');
    await part('形象'); all('.picks > button')[1].click(); await until(() => stage.pack.id === 'whale'); if (stage.pack.id !== 'whale' || told.length || chat.el.querySelector('.chat-list').children.length !== rows) wrong.push('试别的形象不该留记录'); $('[data-wear]').click(); await until(() => told.length); if (told.length !== 1 || chat.el.querySelector('.chat-list').children.length === rows) wrong.push('换上别的形象没告诉 Coo');
    await part('收藏'); if (all('.picks > button').length !== 2 || !$('.picks > .loose.at')) wrong.push('收藏里没有现在这一身'); all('.picks > button')[1].click(); await until(() => stage.pack.id === 'coo'); if (stage.pack.id !== 'coo') wrong.push('点收藏没试穿 ' + [stage.pack.id, $('.picks > .at')?.getAttribute('aria-label'), $('[data-wear]').disabled, store.get().skin.figure, coolink.panel.page, document.hidden]); $('[data-save]').click(); if (store.get().looks.length) wrong.push('取消收藏不管用');
    return wrong;
  })()`)) p.bad(w);
  await p.run("coolink.open('dress')"); await wait(500); await p.run("[...document.querySelectorAll('.parts > button')].find((b) => b.getAttribute('aria-label') === '配色').click()"); await wait(500);
  await p.size(dim[1], dim[0]); await wait(700); const at = await p.run("document.querySelector('.parts > .at')?.getAttribute('aria-label')"); if (at !== '配色') p.bad(`转屏以后部位跳到 ${at}`); await p.size(...dim); await wait(500);
  // 点 Coo 旁边的空地是想点撤销没点准,不该把页面收走;按住 Coo 也不弹出别的按钮
  await p.run("(() => { const w = document.getElementById('wall'), o = { pointerId: 1, clientX: 8, clientY: 60, bubbles: true }; w.dispatchEvent(new PointerEvent('pointerdown', o)); w.dispatchEvent(new MouseEvent('click', o)); coolink.stage.poke(); })()");
  if (await p.run("coolink.panel.page") !== 'dress') p.bad('点空地把装扮页收走了');
  await p.shot(`dressing-${name}`);
}
/** 人会做、但不在正路上的事:第二根手指、按着话筒时被打断、半夜、填到一半页面重画、连按、粘贴图片、系统把应用关掉。 */
async function odd(ws) {
  const p = await openPage(ws, '意外的操作', '?mock', SIZES.phone);
  for (const w of await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), { open, panel, link, voice, talk, chat, store, stage, home, platform } = coolink, until = async (f, n = 50) => { for (let i = 0; i < n && !f(); i++) await wait(100); return f(); };
    await until(() => !talk.open); talk.clear();
    // 拉着页面时又放上一根手指
    open('settings'); await wait(700); const body = $('.page.settings .p-body'), at = (id, y) => new Touch({ identifier: id, target: body, clientX: 100, clientY: y }), touch = (t, ...l) => body.dispatchEvent(new TouchEvent(t, { touches: l, bubbles: true, cancelable: true }));
    touch('touchstart', at(1, 400)); for (let y = 410; y < 470; y += 10) { touch('touchmove', at(1, y)); await wait(16); } touch('touchstart', at(1, 460), at(2, 500)); touch('touchend', at(1, 460)); touch('touchend'); await wait(1000);
    if (Math.abs(panel.y - panel.top) > 1) wrong.push('第二根手指放上来,页面卡在半路 ' + [panel.y, panel.top].map(Math.round));
    // 别的形象还没装好就换回来
    const own = store.get().skin; void stage.wear({ ...own, figure: 'whale', scheme: '' }); await wait(20); if (stage.pack.id !== 'whale') wrong.push('没赶上装到一半'); void stage.wear(own); await wait(200); if (stage.pack.id !== 'coo') wrong.push('没装完就换回来,还当自己是 ' + stage.pack.id);
    // 点横杠:多高都收回去,没有页面时打开对话;往上拉才变高
    const bar = $('.grab'), poke = (t, y) => bar.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientY: y, bubbles: true })), cap = bar.setPointerCapture; bar.setPointerCapture = () => {};
    for (const [page, at] of [['chat', 'mid'], ['chat', 'full'], ['settings', 'mid'], ['settings', 'full'], ['dress', 'mid']]) { panel.show(page, at); await wait(100); poke('pointerdown', 300); poke('pointerup', 300); if (panel.page !== 'talk') wrong.push('点横杠没收起 ' + page + ' ' + at); }
    poke('pointerdown', 600); poke('pointerup', 600); if (panel.page !== 'chat' || panel.detent !== 'mid') wrong.push('没有页面时点横杠没打开对话'); await wait(900);
    poke('pointerdown', 300); for (let y = 280; y >= 60; y -= 20) { poke('pointermove', y); await wait(16); } poke('pointerup', 60); if (panel.detent !== 'full') wrong.push('往上拉横杠没变高 ' + panel.detent); bar.setPointerCapture = cap; open('settings'); await wait(700);
    // 称呼写到一半,页面因为别的事重画
    const name = () => $('.page.settings input.text'); name().focus(); name().value = '小明'; link.setState({}); await wait(50); name().blur(); if (store.get().user !== '小明') wrong.push('称呼写到一半时页面重画,没存上');
    // 按着话筒:不在前台了、断开了、又来一根手指
    const mic = $('#btnTalk'), press = (t, id = 1) => mic.dispatchEvent(new PointerEvent(t, { pointerId: id, clientY: 600, bubbles: true })), on = () => $('.c-field').classList.contains('hears'), sent = [], was = link.send; mic.setPointerCapture = () => {}; link.send = (t) => sent.push(t); open('talk'); await wait(500);
    press('pointerdown'); await wait(500); if (!on()) wrong.push('按着话筒没在听'); press('pointerdown', 2); press('pointerup', 2); if (!on()) wrong.push('另一根手指碰一下就不听了'); voice.listen(false); if (on()) wrong.push('按着话筒离开,还在听'); press('pointerup');
    press('pointerdown'); await wait(900); const enough = platform.ears.enough; platform.ears.enough = () => {}; press('pointerup'); await wait(5400); platform.ears.enough = enough; if (sent.length !== 1 || !$('#said').textContent || $('#said').textContent.includes('松开')) wrong.push('最后几个字一直不来,话没送出去 ' + JSON.stringify(sent)); sent.length = 0;
    voice.listen(true); await wait(200); open('settings'); if (voice.open) wrong.push('到了设置页还在听'); open('talk');
    // 带图片的一句先发,后一句不能抢先
    const c = document.createElement('canvas'); c.width = c.height = 40; const blob = await new Promise((ok) => c.toBlob(ok)), pic = new File([blob], 'a.png', { type: 'image/png' }), slow = File.prototype.arrayBuffer; File.prototype.arrayBuffer = async function () { await wait(300); return slow.call(this); };
    const text = $('#text'), clip = new DataTransfer(); clip.items.add(pic); text.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clip, bubbles: true, cancelable: true })); if (!await until(() => $('#thumbs img'))) wrong.push('粘贴的图片没放进来'); text.value = '一'; $('#composer').requestSubmit(); coolink.send('二'); await wait(700); File.prototype.arrayBuffer = slow; if (sent.join() !== '一,二') wrong.push('先后乱了 ' + sent); link.send = was;
    // 系统随时会把应用关掉:没发的字留着
    text.value = '没写完'; dispatchEvent(new Event('pagehide')); if (JSON.parse(localStorage.getItem('coolink.settings')).draft !== '没写完') wrong.push('没发的字没留下'); text.value = ''; dispatchEvent(new Event('pagehide'));
    // 输入法选字时按 Esc
    open('chat'); text.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true })); if (panel.page !== 'chat') wrong.push('输入法里按 Esc 把页面收了');
    // 过了零点
    const real = Date; chat.fill([{ kind: 'user', ts: Date.now(), text: '刚才' }]); const time = () => $('.chat-time').textContent, before = time(), next = Date.now() + 864e5; window.Date = class extends real { constructor(...a) { super(...(a.length ? a : [next])); } static now() { return next; } }; document.dispatchEvent(new Event('visibilitychange')); window.Date = real; if (!before.startsWith('今天') || !time().startsWith('昨天')) wrong.push('过了零点还写着 ' + time());
    // 填地址时找到了电脑,也认得中文输入法的标点
    const looked = [], look = link.look; link.look = async (v) => { looked.push(v); await wait(200); return null; }; open('connect'); await wait(100); const form = $('.page.connect form'); form.firstChild.focus(); form.firstChild.value = ' http://192。168．1.20：17790/x '; form.requestSubmit(); await wait(1200);
    if (looked[0] !== '192.168.1.20:17790') wrong.push('地址认成了 ' + looked[0]); if (!form.isConnected || document.activeElement !== form.firstChild || !$('.page.connect form + .scan').textContent.includes('没有应答')) wrong.push('找到电脑后,没连上的说明或光标没了'); link.look = look;
    // 找电脑的卡片收掉以后,后来找到的不再出声
    let late = null; const scan = link.scan; link.scan = async (f) => { late = f; await wait(1500); }; open('talk'); talk.clear(); home.find(); await until(() => late); talk.clear(); await wait(400); let threw = ''; try { late({ id: 'x', name: 'x', address: 'x' }); } catch (e) { threw = e.message; } if (threw || $('.finds .b-opt')) wrong.push('卡片收掉了还在加电脑 ' + threw); link.scan = scan;
    // 配对码只交一次;交着的时候卡片被收掉也不影响后来的
    let pairs = 0; const pair = link.pair; link.pair = async () => { pairs++; await wait(500); return { ok: false, why: 'code' }; }; home.pairWith(link.computers[1]); if (!await until(() => $('.code input'))) wrong.push('没有填配对码的格'); const code = $('.code input'); code.value = '１２３４５６'; code.dispatchEvent(new Event('input')); code.dispatchEvent(new Event('input')); await wait(700); if (pairs !== 1 || !$('.code small').textContent.includes('不对')) wrong.push('配对码交了 ' + pairs + ' 次'); link.pair = pair; talk.clear(); await wait(300);
    // 在别的页时 Coo 提问:有路可走
    open('settings'); link.emit('ask', { askId: 'z', question: '去吗？', options: ['去', '不去'] }); if (!await until(() => $('.b-go')?.offsetParent)) wrong.push('在设置页被问到,没有去回答的路'); else { $('.b-go').click(); await wait(400); if (panel.page !== 'talk' || !$('.answer')?.offsetParent) wrong.push('去回答没有带到选项前'); } talk.clear();
    return wrong;
  })()`)) p.bad(w);
}
/** 导入形象包:装得进、试得上、删得掉;坏的包和存不下的都说得出,弹窗收得干净。 */
async function packs(ws) {
  const p = await openPage(ws, '导入', '?mock', SIZES.phone), { id, data } = samplePack();
  for (const w of await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), until = async (f, n = 60) => { for (let i = 0; i < n && !f(); i++) await wait(100); return f(); }, { open, stage, platform, store } = coolink, good = Uint8Array.from(atob('${data}'), (c) => c.charCodeAt(0));
    const say = () => $('.ask-sheet h3')?.textContent, yes = () => [...document.querySelectorAll('.ask-sheet .primary')].at(-1).click(), have = () => stage.packs.some((x) => x.id === '${id}'), left = () => !!$('.ask-sheet') || $('#panel').inert, give = (bytes) => { const d = new DataTransfer(), f = $('.page.dress input[type=file]'); d.items.add(new File([bytes], 'a.zip')); f.files = d.files; f.dispatchEvent(new Event('change')); };
    open('dress'); await wait(600);
    give(new Uint8Array(9)); if (!await until(() => say() === '导入失败')) wrong.push('坏的压缩包没说 ' + say()); yes(); await wait(100); if (left()) wrong.push('坏的压缩包:弹窗没收干净');
    const save = platform.savePack; platform.savePack = async () => { throw new Error('存满了'); }; give(good); await until(() => $('.ask-sheet .primary')); if (say() === '导入失败') return [...wrong, '好的包读不出 ' + $('.ask-sheet').innerText];
    yes(); if (!await until(() => $('.ask-sheet')?.innerText.includes('存满了'))) wrong.push('存不下时没说'); yes(); platform.savePack = save; if (have()) wrong.push('没存下却列出来了');
    give(good); await until(() => $('.ask-sheet .primary')); yes(); if (!await until(() => stage.pack?.id === '${id}')) wrong.push('导入后没试上'); await wait(300); if (left()) wrong.push('导入后弹窗没收干净'); if (store.get().skin.figure !== 'coo') wrong.push('没换上就存了');
    [...document.querySelectorAll('.parts > button')].find((b) => b.getAttribute('aria-label') === '形象').click(); await wait(500); const gone = [...document.querySelectorAll('.w-chip')].find((b) => b.textContent.startsWith('删除'));
    if (!gone) wrong.push('导入的包删不掉'); else { gone.click(); await wait(100); yes(); if (!await until(() => !have() && stage.pack.id === 'coo')) wrong.push('删了以后还在'); }
    return wrong;
  })()`)) p.bad(w);
}
/** 相机:系统还在问时再按一次、离开应用、被别的应用拿走、两个镜头都打不开,都要关得干净。 */
async function camera(ws) {
  const p = await openPage(ws, '相机', '?mock', SIZES.phone);
  for (const w of await p.run(`(async () => {
    const wrong = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (s) => document.querySelector(s), media = navigator.mediaDevices, { takePhoto } = await import('/app/camera.js'), c = document.createElement('canvas'); c.width = 64; c.height = 48; const g = c.getContext('2d'), tick = setInterval(() => g.fillRect(0, 0, 64, 48), 50);
    let asked = 0, given = [], refuse = false; media.getUserMedia = async () => { asked++; await wait(150); if (refuse) throw new Error('no'); const s = c.captureStream(20); given.push(s); return s; }; media.enumerateDevices = async () => [{ kind: 'videoinput' }, { kind: 'videoinput' }];
    const live = () => given.some((s) => s.getTracks().some((t) => t.readyState === 'live')), hide = (on) => { Object.defineProperty(document, 'hidden', { configurable: true, value: on }); document.dispatchEvent(new Event('visibilitychange')); };
    const clean = (what) => { if ($('.camera') || live() || $('#panel').inert) wrong.push(what + ':没关干净 ' + [!!$('.camera'), live(), $('#panel').inert]); };
    const one = takePhoto(), two = takePhoto(); if (await two !== null || asked !== 1) wrong.push('连按两次开了两个'); await wait(300); if (document.querySelectorAll('.camera').length !== 1 || !$('#panel').inert) wrong.push('相机没盖住后面'); coolink.back(); if (await one !== null) wrong.push('返回键没关相机'); clean('返回');
    const away = takePhoto(); await wait(300); hide(true); await away; hide(false); clean('离开应用');
    const early = takePhoto(); hide(true); await early; hide(false); clean('还没打开就离开');
    const taken = takePhoto(); await wait(300); given.at(-1).getVideoTracks()[0].dispatchEvent(new Event('ended')); await taken; clean('被别的应用拿走');
    const both = takePhoto(); await wait(400); refuse = true; $('.flip').click(); const r = await Promise.race([both, wait(2000)]); if (!r?.denied) wrong.push('两个镜头都打不开时没说'); clean('镜头打不开');
    clearInterval(tick); return wrong;
  })()`)) p.bad(w);
}
const extra = [bar, steps, bench, fold, sources, plain, holes, old, reconnect, meanwhile, kept, shell, aloud, long, photos, odd, packs, camera, unfold, turned, hands, field, corners];

try {
  const { webSocketDebuggerUrl } = await until('浏览器', () => json('/json/version'));
  await until('开发服务', async () => (await fetch(`http://127.0.0.1:${port}/`)).ok);
  const ws = await connect(webSocketDebuggerUrl);
  const jobs = [...extra.map((f) => [f.name, () => f(ws)]), ...Object.entries(LOOKED).flatMap(([n, d]) => [0, 1, 2, 3, 4].map((k) => [`looks-${n}-${k + 1}`, () => looks(ws, n, d, k, 5)])), ...Array.from({ length: PARTS }, (_, k) => [`devices-${'abc'[Math.floor(k / 8)]}${k % 8 + 1}`, () => devices(ws, k)]), ...Object.entries({ 竖着: SIZES.phone, 横着: [844, 390], 分屏: [360, 400] }).map(([n, d]) => [`dressing-${n}`, () => dressing(ws, n, d)]), ...Object.entries(TALKS).map(([n, d]) => [`talks-${n}`, () => talks(ws, n, d)]), ...Object.entries(WORDS).map(([n, w]) => [`words-${n}`, () => words(ws, n, w)]), ...Object.entries(BROKEN).map(([n, b]) => [`broken-${n}`, () => broken(ws, n, b)])].filter(([n]) => !only.length || only.some((o) => n.includes(o)));
  if (!jobs.length) throw new Error(`没有叫 ${only.join('、')} 的检查`);
  // 大半时间在等动画,一次八个也不挤;核少的机器用 AT_ONCE 改小
  await Promise.all(Array.from({ length: Number(process.env.AT_ONCE ?? 8) }, async () => { while (jobs.length) { const [n, go] = jobs.shift(); await go().catch((e) => wrong.push(`${n}:${e.message}`)); } }));
  for (const [key, { w, on }] of found) wrong.push(`机型 ${key.split(' ')[0]} ${w}:${on.length} 种屏幕,如 ${on.slice(0, 3).join('、')}`);
  await ws.ask('Browser.close').catch(() => {});
} finally { server.kill(); chrome.kill(); }
await wait(500);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 200 }); } catch { /* 浏览器还没放手,留给系统清 */ }
console.log(wrong.length ? `${wrong.length} 处不对:\n${[...new Set(wrong)].map((w) => `  ${w}`).join('\n')}` : `都对。画面在 dist/ui/`);
process.exit(wrong.length ? 1 : 0);
