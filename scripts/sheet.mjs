/** 把几张截图拼成一张:node scripts/sheet.mjs <输出.png> <每行几张> <图…> */
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [out, per, ...files] = process.argv.slice(2), n = Number(per), W = 300, H = Math.round(W * 844 / 390);
const dir = mkdtempSync(join(tmpdir(), 'coolink-sheet-')), page = join(dir, 'sheet.html');
writeFileSync(page, `<body style="margin:0;display:grid;grid-template-columns:repeat(${n},${W}px);gap:8px;background:#777">${files.map((f) => `<img width=${W} height=${H} src="${pathToFileURL(resolve(f))}">`).join('')}`);
execFileSync(process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--allow-file-access-from-files', `--screenshot=${resolve(out)}`, `--window-size=${n * (W + 8) - 8},${Math.ceil(files.length / n) * (H + 8) - 8}`, '--hide-scrollbars', `--user-data-dir=${join(dir, 'u')}`, pathToFileURL(page).href], { stdio: 'ignore' });
try { rmSync(dir, { recursive: true, force: true }); } catch { /* 留给系统清理 */ }
