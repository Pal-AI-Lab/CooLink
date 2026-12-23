/**
 * 驱动接在 adb 上的安卓设备(默认模拟器 emulator-5580)里装好的 CooLink 调试包:触摸走系统输入,看页面走开发者工具。
 * `withDevice(run)`,接口和 scripts/phone.mjs 的 phone 一样,坐标也是页面的 CSS 像素。
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const SERIAL = process.env.DEVICE ?? 'emulator-5580', PORT = 9333;
export const PACKAGE = 'ai.pal.coolink';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const adb = (...args) => execFileSync('adb', ['-s', SERIAL, ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }).trim();

export async function withDevice(run) {
  const pid = adb('shell', 'pidof', PACKAGE);
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  const page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((t) => t.type === 'page' && t.url.startsWith('http://coolink.localhost'));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  let id = 0; const open = new Map(), logs = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { open.get(m.id)?.(m); open.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map((a) => a.description ?? a.value).join(' '));
  };
  const cdp = (method, params = {}) => new Promise((resolve) => { open.set(++id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  await cdp('Runtime.enable');
  const js = async (expression) => { const { result: r } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  const dpr = await js('devicePixelRatio'), px = (v) => String(Math.round(v * dpr));
  const phone = {
    logs, wait, js, cdp, adb,
    shot(file) { writeFileSync(file, execFileSync('adb', ['-s', SERIAL, 'exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 })); },
    tap: (x, y) => adb('shell', 'input', 'tap', px(x), px(y)),
    drag: (from, to, ms = 300) => adb('shell', 'input', 'swipe', px(from[0]), px(from[1]), px(to[0]), px(to[1]), String(ms)),
    back: () => adb('shell', 'input', 'keyevent', '4'), home: () => adb('shell', 'input', 'keyevent', '3'),
    launch: () => adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`),
    async until(expression, ms, why = expression) { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expression)) return Date.now() - t; await wait(80); } phone.shot('scratch/a-timeout.png'); throw new Error(`timed out: ${why}\n${logs.join('\n')}`); },
    at: (element) => js(`(()=>{const r=(${element})?.getBoundingClientRect();return r&&[r.x+r.width/2,r.y+r.height/2]})()`),
    async press(element, why = element) { for (let i = 0; i < 90 && !await phone.at(element); i++) await wait(100); await wait(400); const c = await phone.at(element); if (!c) throw new Error(`nothing to press: ${why}`); phone.tap(...c); },
    button: (label) => `[...document.querySelectorAll('button')].find(b=>b.offsetParent&&b.textContent.includes(${JSON.stringify(label)}))`,
  };
  try { return await run(phone); } finally { ws.close(); }
}
