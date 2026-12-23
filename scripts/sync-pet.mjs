/**
 * 从一份 Coopanion 检出把桌宠页的代码和内置形象包取到 `pet/`(不进版本控制):
 *
 * - `pet/web/`:`packages/cortico-world-coopanion/web/` 原样一份,应用按 `/web/…` 读它,形象包的沙箱和 kit 都在里面;
 * - `pet/packs.js`:桌宠 World 读形象包清单与 zip 的那几个函数(`src/packs.ts`、`src/pack-import.ts` 的 `filesFromZip`)
 *   打成浏览器能跑的一份,文件系统换成内存里的一张表。手机上导入的包与桌面用同一套校验;
 * - `pet/figures.json`:内置包的列表,形状同 Coopanion 的 `/api/figures`;
 * - `pet/SOURCE`:取自哪个提交。
 *
 * 源码在哪见 scripts/checkouts.mjs。
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { ROOT, coopanion as source } from './checkouts.mjs';

const OUT = join(ROOT, 'pet');
const pet = join(source, 'packages', 'cortico-world-coopanion');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync(join(pet, 'web'), join(OUT, 'web'), { recursive: true });

/** What the manifest reader takes from Node and Cortico, over `files`, a Map of absolute path to bytes. */
const SHIMS = {
  'node:fs': `
    export const files = (globalThis.__packFiles ??= new Map());
    export const existsSync = (p) => files.has(p) || [...files.keys()].some((k) => k.startsWith(p.replace(/\\/$/, '') + '/'));
    export const readdirSync = () => [];`,
  'node:fs/promises': `const no = () => { throw new Error('not here'); }; export { no as cp, no as mkdir, no as mkdtemp, no as readdir, no as readFile, no as rm, no as stat, no as writeFile };`,
  'node:os': `export const tmpdir = () => '/tmp';`,
  'node:crypto': `export const randomUUID = () => crypto.randomUUID();`,
  'node:url': `export const fileURLToPath = (u) => new URL(u).pathname;`,
  'node:path': `
    export const sep = '/';
    export const normalize = (p) => { const out = []; for (const s of p.split(/[\\\\/]+/)) { if (s === '..') out.pop(); else if (s !== '.') out.push(s); } return out.join('/') || '/'; };
    export const join = (...p) => normalize(p.join('/'));
    export const extname = (p) => /(\\.[^./]*)$/.exec(p.split('/').pop().slice(1))?.[1] ?? '';`,
  'cortico/core/util.ts': `import { files } from 'node:fs'; export const readTextFile = (p) => new TextDecoder().decode(files.get(p)).replace(/^\\uFEFF/, '');`,
};
await build({
  stdin: {
    contents: `export { readManifest, MANIFEST_FILE } from './packs.ts';
      export { filesFromZip, PACK_DEPTH, IMPORT_LARGE } from './pack-import.ts';
      export { files } from 'node:fs';`,
    resolveDir: join(pet, 'src'), loader: 'ts',
  },
  bundle: true, format: 'esm', target: 'es2022', platform: 'browser', outfile: join(OUT, 'packs.js'), logLevel: 'warning',
  nodePaths: [join(ROOT, 'node_modules')],
  // BUILTIN_PACKS resolves its directories from the module's address, which a bundle does not have
  define: { 'import.meta.url': '"file:///pet/src/packs.ts"' },
  plugins: [{
    name: 'shims',
    setup(b) {
      b.onResolve({ filter: /^(node:|cortico\/)/ }, (a) => (a.path in SHIMS ? { path: a.path, namespace: 'shim' } : a.kind === 'import-statement' ? { path: a.path, namespace: 'none' } : null));
      b.onLoad({ filter: /.*/, namespace: 'shim' }, (a) => ({ contents: SHIMS[a.path], loader: 'js' }));
      b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: '', loader: 'js' }));
    },
  }],
});

const { readManifest, files } = await import(pathToFileURL(join(OUT, 'packs.js')).href);
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const list = [];
for (const id of ['coo', 'whale', 'kitten']) {
  const dir = join(pet, 'web', id);
  if (!existsSync(dir)) continue;
  for (const f of walk(dir)) files.set(`/${id}/${relative(dir, f).split(sep).join('/')}`, readFileSync(f));
  const skipped = [], m = readManifest(`/${id}`, true, skipped);
  if (typeof m === 'string') throw new Error(`${id}: ${m}`);
  for (const s of skipped) console.warn(`${id}: ${s}`);
  list.push(entry(m, `/web/${id}/`));
}
writeFileSync(join(OUT, 'figures.json'), JSON.stringify(list));

const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' }).trim();
writeFileSync(join(OUT, 'SOURCE'), `Pal-AI-Lab/Coopanion ${git('rev-parse', 'HEAD')} ${git('log', '-1', '--format=%s')}\n`);
console.log(`pet/ 取自 ${git('rev-parse', '--short', 'HEAD')}:${list.map((p) => p.id).join('、')}`);

/** 一个包在 `/api/figures` 里的样子(Coopanion `src/server.ts`)。 */
function entry(m, base) {
  return {
    id: m.id, base, name: m.name, about: m.about, thumb: m.thumb ?? null, entry: m.entry, export: m.export, model: m.model ?? null, axes: m.axes, presets: m.presets,
    vocab: m.vocab, sounds: m.sounds, can: m.can, needs: m.needs,
    voice: m.voice, effects: m.effects, intrinsicScale: m.intrinsicScale, bubble: m.bubble ?? null, removable: false,
  };
}
