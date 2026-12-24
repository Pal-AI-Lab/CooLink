/**
 * 给人看的预览:一个不需要服务器的文件夹(dist/preview),双击或放到任何地方都能开。手机上铺满屏幕,电脑上是手机框
 * 加场景按钮和功能清单。Coo 的回答是写好的(app/mock.js)。
 *
 * 和正式版不同的只有装载方式:脚本打成普通脚本,形象包的贴图按配色合成几个脚本文件(单个文件夹的文件数有上限),
 * 沙箱页和应用同源。
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => join(root, ...p), out = at('dist/preview');
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'tex'), { recursive: true });
const figures = JSON.parse(readFileSync(at('pet/figures.json'), 'utf8'));
const slash = (p) => p.replaceAll('\\', '/');
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));

/* ---------- 贴图:每个包按配色分组,每组一个脚本 ---------- */
const groups = {};
for (const p of figures) {
  const dir = at('pet', p.base.replace(/^\//, ''));
  const thumbs = new Set([p.thumb, ...p.axes.flatMap((a) => a.options.map((o) => o.thumb))].filter(Boolean));
  for (const t of thumbs) { mkdirSync(dirname(join(out, 'packs', p.id, t)), { recursive: true }); cpSync(join(dir, t), join(out, 'packs', p.id, t)); }
  const byGroup = new Map();
  for (const f of walk(dir).filter((f) => f.endsWith('.png'))) {
    const path = slash(relative(dir, f));
    if (thumbs.has(path)) continue;
    const g = /^schemes\/([^/]+)\//.exec(path)?.[1] ?? 'base';
    byGroup.set(g, [...(byGroup.get(g) ?? []), [path, f]]);
  }
  groups[p.id] = [...byGroup.keys()];
  for (const [g, files] of byGroup) {
    const map = {};
    for (const [path, f] of files) map[path] = `data:image/webp;base64,${(await sharp(f).webp({ quality: 88, alphaQuality: 95, effort: 5 }).toBuffer()).toString('base64')}`;
    writeFileSync(join(out, 'tex', `${p.id}-${g}.js`), `TEX[${JSON.stringify(`${p.id}/${g}`)}]=${JSON.stringify(map)};`);
  }
}

/* ---------- 脚本 ---------- */
const swap = (s, pairs, name) => { for (const [a, b] of pairs) { if (s.split(a).length !== 2) throw new Error(`${name}:要替换的地方变了:${a.slice(0, 60)}`); s = s.replace(a, () => b); } return s; };
const patched = {
  'pet/web/body-host.js': [
    ["frame.setAttribute('sandbox', 'allow-scripts');", ''],
    ['frame.src = `/figure-frame?pack=${encodeURIComponent(pack.id)}`;', "frame.src = 'figure-frame.html';"],
    ['await (await fetch(new URL(pack.base + pack.model, location.href))).json()', 'pack.modelData'],
    ['entry: new URL(pack.base + pack.entry, location.href).href,', 'entry: pack.id,'],
  ],
  'pet/web/figure-frame.js': [
    ['const mod = await import(m.entry);', 'const mod = await PACKS[m.entry](); await textures(m.entry, m.scheme);'],
    ['asset: (p) => new URL(p, base)', 'asset: (p) => texture(p)'],
    ['await body.setScheme?.(m.id, { fade: m.fade });', 'await textures(null, m.id); await body.setScheme?.(m.id, { fade: m.fade });'],
    ["const root = document.getElementById('root');", `const root = document.getElementById('root');
const PACKS = { ${figures.map((p) => `${JSON.stringify(p.id)}: () => import(${JSON.stringify(slash(at('pet', p.base.replace(/^\//, ''), p.entry)))})`).join(', ')} };
const GROUPS = ${JSON.stringify(groups)};
window.TEX = {};
let packOn = null;
const load = (key) => (TEX[key] ? null : new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'tex/' + key.replace('/', '-') + '.js'; s.onload = ok; s.onerror = () => bad(new Error(key)); document.head.append(s); }));
/** 换到一套配色前先把它的贴图脚本装进来;哈基米各配色都要基础那套。 */
async function textures(pack, scheme) { packOn = pack ?? packOn; const has = GROUPS[packOn] ?? []; await Promise.all(has.filter((g) => g === 'base' || String(scheme ?? '').split('-').includes(g)).map((g) => load(packOn + '/' + g))); }
function texture(p) { const g = /^schemes\\/([^/]+)\\//.exec(p)?.[1] ?? 'base'; return TEX[packOn + '/' + g]?.[p] ?? 'data:,'; }`],
  ],
  'app/stage.js': [["await (await fetch('/api/figures')).json()", 'window.COOLINK_FIGURES']],
};
const fromRoot = { name: 'from-root', setup(b) {
  // 预览里 Coo 的话是写好的,真的连接不装
  b.onResolve({ filter: /^\.\/link\.js$/ }, () => ({ path: 'no-link', namespace: 'none' }));
  b.onResolve({ filter: /^\/gen\/qr\.js$/ }, () => ({ path: 'no-qr', namespace: 'none' }));
  b.onLoad({ filter: /./, namespace: 'none' }, () => ({ contents: 'export const createLink = null; export default null;' }));
  b.onResolve({ filter: /^\/(web|pet)\// }, (a) => (a.path === '/pet/packs.js' ? { path: a.path, external: true } : { path: at('pet', a.path.replace(/^\/pet\//, '').replace(/^\//, '')) }));
  b.onLoad({ filter: /\.js$/ }, (a) => { const name = slash(relative(root, a.path)), pairs = patched[name]; return pairs ? { contents: swap(readFileSync(a.path, 'utf8'), pairs, name), loader: 'js' } : undefined; });
} };
const common = { bundle: true, target: 'es2022', charset: 'utf8', plugins: [fromRoot], logLevel: 'error', logOverride: { 'empty-import-meta': 'silent' } };
await build({ ...common, format: 'iife', entryPoints: [at('pet/web/figure-frame.js')], outfile: join(out, 'figure-frame.js') });
// main.js 在最外层等形象包,普通脚本不许这样写,包进一个函数里
const main = await build({ ...common, format: 'esm', entryPoints: [at('app/main.js')], write: false });
writeFileSync(join(out, 'app.js'), `(async()=>{\n${main.outputFiles[0].text}\n})();\n`);
const data = figures.map((p) => ({ ...p, base: `packs/${p.id}/`, modelData: p.model ? JSON.parse(readFileSync(at('pet', p.base.replace(/^\//, ''), p.model), 'utf8')) : null }));
writeFileSync(join(out, 'figures.js'), `window.COOLINK_STATIC=true;window.COOLINK_FIGURES=${JSON.stringify(data)};\n`);

/* ---------- 页面 ---------- */
cpSync(at('pet/web/pet.css'), join(out, 'pet.css')); cpSync(at('app/style.css'), join(out, 'app.css')); cpSync(at('preview/scenes.js'), join(out, 'scenes.js'));
writeFileSync(join(out, 'app.html'), swap(readFileSync(at('app/index.html'), 'utf8'), [
  ['href="/web/pet.css"', 'href="pet.css"'], ['href="/app/style.css"', 'href="app.css"'],
  ['<script src="/app/start.js"></script>', '<script src="figures.js"></script>\n<script src="app.js"></script>'],
], 'app/index.html'));
writeFileSync(join(out, 'figure-frame.html'), swap(readFileSync(at('pet/web/figure-frame.html'), 'utf8'), [['<script type="module" src="/web/figure-frame.js"></script>', '<script src="figure-frame.js"></script>']], 'figure-frame.html'));

/* 功能清单 → 表格 */
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
const tone = { 保留: 'keep', 新增: 'new', 改做法: 'change', 简化: 'less', 待定: 'less', 不做: 'no' };
/** 只认本仓两篇文档用到的写法:小标题、三列的表、列表、段落。 */
function toHtml(file) {
  let html = '', open = '', para = [];
  const flush = () => { if (para.length) html += `<p>${esc(para.join(''))}</p>`; para = []; }, end = () => { flush(); if (open) html += `</${open}>`; open = ''; };
  const start = (tag) => { flush(); if (open !== tag) { end(); html += `<${tag}>`; open = tag; } };
  for (const line of readFileSync(at(file), 'utf8').split(/\r?\n/).slice(1)) {
    if (/^##+ /.test(line)) { const deep = line.startsWith('### '); end(); html += deep ? `<h4>${esc(line.slice(4))}</h4>` : `<h3>${esc(line.slice(3))}</h3>`; } else if (/^\| ?(功能|事情) |^\|-/.test(line)) { /* 表头 */ } else if (line.startsWith('|')) {
      start('dl');
      const [name, how, why] = line.split('|').slice(1, 4).map((x) => x.trim());
      html += `<div><dt>${esc(name)}</dt><dd>${tone[how] ? `<b class="${tone[how]}">${how}</b>` : `<span>${esc(how)}</span>`}${why ? `<span>${esc(why)}</span>` : ''}</dd></div>`;
    } else if (line.startsWith('- ')) { start('ul'); html += `<li>${esc(line.slice(2))}</li>`; } else if (line.trim()) { if (open) end(); para.push(line); } else flush();
  }
  end();
  return html;
}
writeFileSync(join(out, 'index.html'), swap(readFileSync(at('preview/index.html'), 'utf8'), [['<!--design-->', toHtml('docs/design.md')], ['<!--features-->', toHtml('docs/features.md')]], 'preview/index.html'));

const all = walk(out);
console.log(`${all.length} 个文件,${(all.reduce((n, f) => n + statSync(f).size, 0) / 1e6).toFixed(1)} MB,最大 ${(Math.max(...all.map((f) => statSync(f).size)) / 1e6).toFixed(1)} MB`);
if (!existsSync(join(out, 'app.js'))) process.exit(1);
