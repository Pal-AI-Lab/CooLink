/**
 * 无界面 Chrome 里的一台手机(390×844、3 倍像素、触摸屏),给截图和测帧率用。形象包在真的沙箱里跑。
 * `withPhone(url, run)` 开一次浏览器,`run(phone)` 结束就关掉;用自己的临时资料目录,静音。
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function withPhone(url, run, { width = 390, height = 844, slow = 1, args = [] } = {}) {
  // 沙箱页留在同一个进程:在别的进程里它不跟着模拟的屏幕缩放,截图上是空的。隔离照旧
  const dir = mkdtempSync(join(tmpdir(), 'coolink-phone-'));
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--mute-audio', '--no-first-run', '--hide-scrollbars', '--disable-features=IsolateSandboxedIframes', ...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const browser = await new Promise((resolve, reject) => { let s = ''; child.stderr.on('data', (d) => { s += d; const m = /ws:\/\/\S+/.exec(s); if (m) resolve(m[0]); }); child.on('exit', () => reject(new Error(s))); });
    const page = (await (await fetch(`http://${new URL(browser).host}/json`)).json()).find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => { ws.onopen = r; });
    let id = 0; const open = new Map(), logs = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) { const p = open.get(m.id); open.delete(m.id); if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result); }
      else if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push(m.params.args.map((a) => a.description ?? a.value).join(' '));
      else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') logs.push(`${m.params.entry.text} ${m.params.entry.url ?? ''}`);
    };
    const cdp = (method, params = {}) => new Promise((resolve, reject) => { open.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
    await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Log.enable');
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 3, mobile: true });
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (slow > 1) await cdp('Emulation.setCPUThrottlingRate', { rate: slow });
    const phone = {
      cdp, logs, wait,
      async js(expression) { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
      async shot(file) { const r = await cdp('Page.captureScreenshot', { format: file.endsWith('.jpg') ? 'jpeg' : 'png', ...(file.endsWith('.jpg') ? { quality: 88 } : {}) }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
      touch: (type, points) => cdp('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) }),
      async tap(x, y) { await phone.touch('touchStart', [[x, y]]); await wait(60); await phone.touch('touchEnd', []); },
      async drag(path, ms = 16) { await phone.touch('touchStart', [path[0]]); for (const p of path.slice(1)) { await wait(ms); await phone.touch('touchMove', [p]); } await phone.touch('touchEnd', []); },
      /** 平均每秒多少帧,和最长的一帧几毫秒。 */
      fps: (n = 120) => phone.js(`new Promise(r=>{const d=[];let l=performance.now();const f=()=>{const t=performance.now();d.push(t-l);l=t;if(d.length<${n})requestAnimationFrame(f);else r({fps:Math.round(1000*d.length/d.reduce((a,b)=>a+b)),worst:Math.round(Math.max(...d))})};requestAnimationFrame(f)})`),
    };
    await cdp('Page.navigate', { url });
    return await run(phone);
  } finally { child.kill(); await wait(400); try { rmSync(dir, { recursive: true, force: true }); } catch { /* 浏览器还没放手,留给系统清理 */ } }
}
