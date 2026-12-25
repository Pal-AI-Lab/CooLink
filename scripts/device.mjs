/**
 * 驱动接在 adb 上的安卓设备(默认模拟器 emulator-5580)里装好的 CooLink 调试包:触摸走系统输入,看页面走开发者工具。
 * `withDevice(run)`,接口和 scripts/phone.mjs 的 phone 一样,坐标也是页面的 CSS 像素。页面换了新的一份就要重新连。
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const SERIAL = process.env.DEVICE ?? 'emulator-5580', PORT = 9333;
export const PACKAGE = 'ai.pal.coolink';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const adb = (...args) => execFileSync('adb', ['-s', SERIAL, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 120_000 }).trim();
/** 同上,失败了给空的。 */
export const ask = (...args) => { try { return adb(...args); } catch { return ''; } };
export const shot = (file) => writeFileSync(file, execFileSync('adb', ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }));
export async function until(what, get, ms = 30_000) { const end = Date.now() + ms; let last; do { try { const v = await get(); if (v) return v; } catch (err) { last = err; } await wait(300); } while (Date.now() < end); throw new Error(`等不到${what}${last ? `:${last.message}` : ''}`); }

/** 屏幕上写着 `words` 的东西,系统的窗口和通知栏里的也算;在它中间按一下。 */
export async function tapWords(words, ms = 20_000) {
  const [x, y] = await until(`屏幕上的「${words}」`, () => {
    adb('shell', 'uiautomator', 'dump', '/sdcard/u.xml');
    for (const [node] of adb('shell', 'cat', '/sdcard/u.xml').matchAll(/<node [^>]*>/g)) {
      const text = /\btext="([^"]*)"/.exec(node)[1], b = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node);
      if (words.test ? words.test(text) : text === words) return [(+b[1] + +b[3]) / 2, (+b[2] + +b[4]) / 2];
    }
    return null;
  }, ms);
  adb('shell', 'input', 'tap', String(x), String(y));
}

export async function withDevice(run) {
  const page = await until('页面', async () => {
    adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${adb('shell', 'pidof', PACKAGE)}`);
    return (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page' && t.url.startsWith('http://coolink.localhost'));
  }, 60_000);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(new Error('连不进页面')); });
  let id = 0; const open = new Map(), logs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { open.get(m.id)?.ok(m); open.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map((a) => a.description ?? a.value).join(' '));
  };
  ws.onclose = () => { for (const p of open.values()) p.bad(new Error('页面没了')); open.clear(); };
  const cdp = (method, params = {}) => new Promise((ok, bad) => { if (ws.readyState !== 1) { bad(new Error('页面没了')); return; } open.set(++id, { ok, bad }); ws.send(JSON.stringify({ id, method, params })); });
  await cdp('Runtime.enable');
  const js = async (expression) => { const { result: r } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const dpr = await js('devicePixelRatio'), px = (v) => String(Math.round(v * dpr));
  const phone = {
    logs, js, cdp,
    tap: (x, y) => adb('shell', 'input', 'tap', px(x), px(y)),
    drag: (from, to, ms = 300) => adb('shell', 'input', 'swipe', px(from[0]), px(from[1]), px(to[0]), px(to[1]), String(ms)),
    until: (expression, ms = 30_000, what = expression) => until(what, () => js(expression), ms),
    /** 按页面里的一个东西,`element` 是找它的式子;等它停稳了再按,跟着 Coo 轻轻晃的也算停稳。 */
    async press(element, what = element) {
      let last = null;
      const [x, y] = await until(`能按的${what}`, async () => { const at = await js(`(() => { const e = ${element}, r = e && e.getBoundingClientRect(); return r && r.width && !e.closest('[inert]') ? [r.x + r.width / 2, r.y + r.height / 2] : null; })()`), still = at && last && Math.hypot(at[0] - last[0], at[1] - last[1]) < 4; last = at; return still ? at : null; });
      phone.tap(x, y);
    },
    /** 在输入框里打字:系统的输入,一个字一个字来,对不上就重打。中文走开发者工具。 */
    async type(element, text) {
      const box = `(${element})`;
      for (let i = 0; i < 4; i++) {
        await phone.press(element); await until('光标', () => js(`document.activeElement === ${box}`)); await wait(1200);
        if (/^[\x21-\x7e]+$/.test(text)) for (const c of text) adb('shell', 'input', 'text', c); else await cdp('Input.insertText', { text });
        await wait(500);
        if (await js(`!${box} || ${box}.value === ${JSON.stringify(text)}`)) return;
        await js(`${box}.value = ''; ${box}.dispatchEvent(new Event('input'))`);
      }
      throw new Error(`打不进「${text}」`);
    },
    button: (label) => `[...document.querySelectorAll('button')].find((b) => b.offsetParent && b.textContent.includes(${JSON.stringify(label)}))`,
  };
  try { return await run(phone); } finally { ws.close(); }
}
