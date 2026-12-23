/**
 * CooLink 用到的两份源码:Coopanion(形象包和桌宠页)、Cortico(Link 的库)。默认是子模块 vendor/coopanion 和它里面的
 * vendor/cortico;要对着自己改过的检出跑,用 `--coopanion <目录>`、`--cortico <目录>`。
 */
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
const option = (name) => { const i = process.argv.indexOf(name); return i < 0 ? null : resolve(process.argv[i + 1]); };
export const coopanion = option('--coopanion') ?? join(ROOT, 'vendor/coopanion');
export const cortico = option('--cortico') ?? join(coopanion, 'vendor/cortico');
for (const [dir, file] of [[coopanion, 'packages/cortico-world-coopanion/web/figure-frame.js'], [cortico, 'src/link/body.ts']]) {
  if (!existsSync(join(dir, file))) throw new Error(`${dir} 里没有 ${file}。先跑 git submodule update --init --recursive`);
}
