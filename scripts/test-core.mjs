/**
 * 起停连测用的 Core(test/core.ts)。
 *   node scripts/test-core.mjs start [--data <目录>] [--host 0.0.0.0] …   起一份,等到能答话再返回
 *   node scripts/test-core.mjs stop                                       停掉自己起的那一份
 * 用子模块里的 Cortico,先在 vendor/coopanion/vendor/cortico 里装过依赖(pnpm install)。日志在 dist/test-core.log。
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), cortico = join(root, 'vendor/coopanion/vendor/cortico'), note = join(root, 'dist/test-core.pid');
export const WEB = 'http://127.0.0.1:17980', LINK = '127.0.0.1:17981', SEEN = 'http://127.0.0.1:17982';
const up = async () => { try { return (await fetch(`${SEEN}/seen`)).ok; } catch { return false; } };

export async function stop() {
  if (!existsSync(note)) return;
  try { process.kill(Number(readFileSync(note, 'utf8'))); } catch { /* 已经不在了 */ }
  rmSync(note);
  while (await up()) await new Promise((r) => setTimeout(r, 100));
}
export async function start(args = []) {
  await stop();
  if (await up()) throw new Error('17980–17982 上有别的进程');
  mkdirSync(join(root, 'dist'), { recursive: true });
  const log = openSync(join(root, 'dist/test-core.log'), 'w');
  // tsx 的命令行会再开一个子进程,停不干净;用它的加载器直接跑
  const child = spawn(process.execPath, ['--import', pathToFileURL(join(root, 'test/no-vitest.mjs')).href, '--import', pathToFileURL(join(cortico, 'node_modules/tsx/dist/loader.mjs')).href, join(root, 'test/core.ts'), ...args],
    { cwd: root, env: { ...process.env, TSX_TSCONFIG_PATH: join(cortico, 'tsconfig.json') }, stdio: ['ignore', log, log], detached: true, windowsHide: true });
  child.unref();
  writeFileSync(note, String(child.pid));
  for (let i = 0; i < 150; i++) { if (await up()) return; if (child.exitCode !== null) break; await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(readFileSync(join(root, 'dist/test-core.log'), 'utf8').slice(-2000));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const [what, ...args] = process.argv.slice(2); if (what === 'stop') await stop(); else { await start(args); console.log(readFileSync(join(root, 'dist/test-core.log'), 'utf8').trim().split('\n').at(-1)); } }
