/**
 * 把 CooLink 的 World(world/)和 Cortico Link 的本体侧库打成一个给网页用的模块 gen/link.js。
 *
 * 源码在哪见 scripts/checkouts.mjs;打进来的是哪个提交写在 gen/SOURCE。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { ROOT as root, coopanion, cortico } from './checkouts.mjs';

const sources = { 'cortico/': join(cortico, 'src'), 'coopanion/': join(coopanion, 'packages/cortico-world-coopanion/src') };
const result = await build({
  entryPoints: [join(root, 'world/index.ts')], outfile: join(root, 'gen/link.js'), bundle: true, format: 'esm', platform: 'browser', target: 'es2022', charset: 'utf8',
  loader: { '.md': 'text' }, metafile: true, logLevel: 'warning',
  plugins: [{ name: 'checkouts', setup(b) { for (const [prefix, dir] of Object.entries(sources)) b.onResolve({ filter: new RegExp(`^${prefix}`) }, (a) => ({ path: join(dir, a.path.slice(prefix.length)) }));
    // 状态跟踪只拿十一种语言的界面文字当缺省的「在忙」,这里自己给了,不必整份打进来
    b.onResolve({ filter: /^\.\/i18n\/index\.ts$/ }, () => ({ path: 'pet-text', namespace: 'stub' }));
    b.onLoad({ filter: /./, namespace: 'stub' }, () => ({ contents: 'export const petText = () => ({ busy: "" });' })); } }],
});
// 读二维码的库也在这里打成网页能直接用的模块
await build({ stdin: { contents: "export { default } from 'jsqr';", resolveDir: root }, outfile: join(root, 'gen/qr.js'), bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, logLevel: 'warning' });
const node = Object.values(result.metafile.inputs).flatMap((i) => i.imports).filter((i) => i.external);
if (node.length) throw new Error(`打进网页的代码引用了外部模块:${node.map((i) => i.path).join(', ')}`);
const head = (dir) => execFileSync('git', ['-C', dir, 'log', '-1', '--format=%h %cs %s'], { encoding: 'utf8' }).trim();
mkdirSync(join(root, 'gen'), { recursive: true });
writeFileSync(join(root, 'gen/SOURCE'), `Cortico   ${head(cortico)}\nCoopanion ${head(coopanion)}\n`);
console.log(`gen/link.js ${(Object.values(result.metafile.outputs)[0].bytes / 1024).toFixed(0)} KB\n${Object.keys(result.metafile.inputs).map((f) => `  ${f}`).join('\n')}`);
