/**
 * 取真实机型的屏幕数值:大小、四角半径、归系统的四边、摄像头的孔,都换成 CSS 像素。界面检查(test/ui.mjs)和调试台用。
 *
 * - `test/devices/open.json`(进版本控制):国产机型。圆角、孔、状态栏取自 LineageOS 的机型配置,分辨率和名字取自它的机型名单,
 *   每条记着仓库和提交。这是移植者写的,不一定等于原厂系统;底边按三种导航各算一遍(0、24、48)。
 * - `gen/devices.json`(不进版本控制):三星和 Pixel 的实测,取自 windowinsets.info。那边的数据没写许可证,所以只在本机用。
 *
 *   node scripts/sync-devices.mjs [open] [measured]     不写就都取;open 要登录过 gh,或者有 GITHUB_TOKEN
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), only = process.argv.slice(2), want = (x) => !only.length || only.includes(x);
const get = async (url, headers = {}) => { for (let i = 0; i < 3; i++) try { const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) }); if (r.status === 404) return ''; if (r.ok) return await r.text(); } catch { /* 再试 */ } throw new Error(`取不到 ${url}`); };
const pool = async (n, list, go) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await go(list[k]); } })); return out; };
const round = (v) => Math.round(v * 10) / 10;
/** 一条一行,改了哪台看得清。 */
const save = (file, about, list) => writeFileSync(join(ROOT, file), `{\n"about": ${JSON.stringify(about)},\n"devices": [\n${list.map((d) => JSON.stringify(d)).join(',\n')}\n]\n}\n`);
mkdirSync(join(ROOT, 'gen'), { recursive: true });

/* ---------- 国产机型:LineageOS 的机型配置 ---------- */
const BRANDS = /^(Xiaomi|Realme|OnePlus|OPPO|vivo|Huawei|Honor|Nubia|ZTE|Lenovo|Meizu)$/i;
/** 名单上只有一块屏的折叠机,里面那块的分辨率。 */
const INNER = { zizhan: [1914, 2160], xueying: [2268, 2440] };
/** 孔的路径(原点在顶边正中,像素或 dp)占的矩形:[左, 右, 上, 下]。 */
function extent(path) {
  const t = path.replace(/@[a-z]+/g, ' ').match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [], X = [], Y = [];
  let x = 0, y = 0, sx = 0, sy = 0, c = '', k = 0;
  const n = () => Number(t[k++]), at = (a, b) => { X.push(a); Y.push(b); };
  while (k < t.length) {
    if (/^[a-zA-Z]$/.test(t[k])) c = t[k++];
    const u = c.toUpperCase(), ox = c === u ? 0 : x, oy = c === u ? 0 : y;
    if (u === 'Z') { x = sx; y = sy; if (k < t.length && !/[a-zA-Z]/.test(t[k])) return null; continue; }
    if (u === 'M') { x = n() + ox; y = n() + oy; sx = x; sy = y; at(x, y); c = c === u ? 'L' : 'l'; }
    else if (u === 'L' || u === 'T') { x = n() + ox; y = n() + oy; at(x, y); }
    else if (u === 'H') { x = n() + ox; at(x, y); }
    else if (u === 'V') { y = n() + oy; at(x, y); }
    else if ('CSQ'.includes(u)) { let a, b; for (let i = u === 'C' ? 3 : 2; i--;) { a = n() + ox; b = n() + oy; at(a, b); } x = a; y = b; }
    else if (u === 'A') { const r = n(); n(); n(); n(); n(); const nx = n() + ox, ny = n() + oy, mx = (x + nx) / 2, my = (y + ny) / 2; if (Math.hypot(nx - x, ny - y) > r * 1.9) { at(mx - r, my - r); at(mx + r, my + r); } x = nx; y = ny; at(x, y); }
    else return null;
  }
  return X.length && ![...X, ...Y].some(Number.isNaN) ? [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)] : null;
}
function fromConfig(d) {
  const files = Object.entries(d.txt).sort(([a], [b]) => /systemui/i.test(a) - /systemui/i.test(b)), text = files.map(([, t]) => t).join('\n').replace(/<!--[^]*?-->/g, '');
  const raw = (name) => text.match(new RegExp(`name="${name}"[^>]*>([^<]*)<`))?.[1].trim().replace(/^"|"$/g, '');
  let density = Number(text.match(/TARGET_SCREEN_DENSITY\s*[:?]?=\s*(\d+)/)?.[1] ?? text.match(/lcd_density=(\d+)/)?.[1]) / 160;
  if (!density || !d.res) return null;
  // 名单上有的横着写;2K 屏的手机有的只写了 1080 那一档的密度
  d.res.sort((a, b) => a - b);
  if (d.type === 'phone' && d.res[0] / density > 500) density *= d.res[0] / 1080;
  const size = (...names) => { for (const name of names) { let v = raw(name); for (let i = 0; v?.startsWith('@dimen/') && i < 3; i++) v = raw(v.slice(7)); const m = /^([\d.]+)\s*(px|dp|dip)$/.exec(v ?? ''); if (m && Number(m[1])) return m[2] === 'px' ? m[1] / density : Number(m[1]); } return 0; };
  const screen = (which, [pw, ph], path, second) => {
    const w = pw / density, h = ph / density, pre = second ? 'secondary_' : '', top = size(`${pre}rounded_corner_radius_top`, `${pre}rounded_corner_radius`), bottom = size(`${pre}rounded_corner_radius_bottom`, `${pre}rounded_corner_radius`);
    const e = path && extent(path.split(/@bottom/)[0]), unit = /@dp/.test(path ?? '') ? 1 : density, from = /@left/.test(path ?? '') ? 0 : /@right/.test(path ?? '') ? w : w / 2;
    const hole = e && e[3] > 0 && [from + e[0] / unit, 0, (e[1] - e[0]) / unit, e[3] / unit].map(round), deep = hole ? hole[3] : 0;
    const bar = Math.max(deep, size('status_bar_height_portrait', 'status_bar_height_default', 'status_bar_height') || 24), lying = size('status_bar_height_landscape', 'status_bar_height_default') || 24, r = [top, top, bottom, bottom].map((v) => round(v));
    if (hole && (hole[0] < -1 || hole[0] + hole[2] > w + 1 || deep > 90)) return null;
    // 圆角没写的不猜:页面那边也是按 48 算
    return { brand: d.vendor, name: d.name, ...(which && { screen: which }), w: Math.round(w), h: Math.round(h), corner: top || bottom ? r : null, hole: hole || null, views: [
      { nav: 'hidden', safe: [bar, 0, 0, 0] }, { nav: 'gesture', safe: [bar, 0, 24, 0] }, { nav: 'three', safe: [bar, 0, 48, 0] },
      // 转过去以后:孔在左,三键在右
      { nav: 'gesture', turn: 1, safe: [lying, 0, 24, deep] }, { nav: 'three', turn: 1, safe: [lying, 48, 0, deep] },
    ].map((v) => ({ ...v, safe: v.safe.map(round) })), from: `${d.repo}@${d.ref.slice(0, 10)}` };
  };
  const main = raw('config_mainBuiltInDisplayCutout'), other = raw('config_secondaryBuiltInDisplayCutout'), inner = INNER[d.code];
  return inner ? [screen('外屏', d.res, other, d.code === 'zizhan'), screen('内屏', inner, main)] : [screen('', d.res, main)];
}
async function open() {
  const token = process.env.GITHUB_TOKEN ?? execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim(), auth = { authorization: `Bearer ${token}` };
  const file = (repo, ref, path) => get(`https://raw.githubusercontent.com/${repo}/${ref}/${path}`), tree = async (repo) => { const t = await get(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, auth); return t ? JSON.parse(t).tree.map((x) => x.path) : null; };
  const repos = new Map();
  /** 一个仓库里用得着的文字,停在现在这个提交上。 */
  const read = (repo) => repos.get(repo) ?? repos.set(repo, (async () => {
    const paths = await tree(repo); if (!paths) return null;
    const ref = (await get(`https://api.github.com/repos/${repo}/commits/HEAD`, { ...auth, accept: 'application/vnd.github.sha' })).trim();
    const mine = paths.filter((p) => (/(overlay|rro)[^]*values\/(config|dimens)\.xml$/i.test(p) || /^[^/]*\.mk$/.test(p) || /\.prop$/.test(p) || p === 'lineage.dependencies'));
    return { ref, txt: Object.fromEntries(await Promise.all(mine.map(async (p) => [p, await file(repo, ref, p)]))) };
  })()).get(repo);
  const list = (await tree('LineageOS/lineage_wiki')).filter((p) => /^_data\/devices\/.*\.yml$/.test(p));
  const known = (await pool(32, list, async (p) => { const t = await file('LineageOS/lineage_wiki', 'HEAD', p), g = (k) => t.match(new RegExp(`^${k}: *['"]?([^'"\\n]*)`, 'm'))?.[1].trim(); return { code: g('codename'), vendor: g('vendor'), name: g('name'), type: g('type'), res: t.match(/resolution: *['"]?(\d+)x(\d+)/)?.slice(1).map(Number), year: Number(t.match(/release: *['"]?(\d{4})/)?.[1] ?? t.match(/\d{4}-\d{2}/)?.[0].slice(0, 4)), repo: `LineageOS/${g('tree') ?? `android_device_${g('vendor_short')}_${g('codename')}`}` }; }))
    .filter((d) => BRANDS.test(d.vendor) && d.year >= 2018 && /phone|tablet|fold/i.test(d.type));
  const missing = [], out = (await pool(8, known, async (d) => {
    const own = await read(d.repo); if (!own) { missing.push(d.code); return []; }
    let txt = own.txt;
    // 自己没写的在同一系列共用的仓库里
    const lacks = () => !/TARGET_SCREEN_DENSITY\s*[:?]?=\s*\d|lcd_density=\d/.test(Object.values(txt).join('\n')) || !/rounded_corner_radius/.test(Object.values(txt).join('\n'));
    if (lacks()) for (const { repository } of JSON.parse(own.txt['lineage.dependencies'] || '[]').filter((x) => /^android_device_.*common/.test(x.repository))) { const more = await read(`LineageOS/${repository}`); if (more) txt = { ...txt, ...Object.fromEntries(Object.entries(more.txt).map(([k, v]) => [`zz/${repository}/${k}`, v])) }; }
    const got = fromConfig({ ...d, txt, ref: own.ref })?.filter(Boolean);
    if (!got?.length) missing.push(d.code);
    return got ?? [];
  })).flat();
  // 同一套数值的合成一条
  const same = new Map();
  for (const d of out) { const { name, ...rest } = d, key = JSON.stringify(rest), was = same.get(key); if (was) { if (!was.name.split(' / ').includes(name)) was.name += ` / ${name}`; } else same.set(key, { ...d }); }
  const all = [...same.values()].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name, 'en', { numeric: true }));
  save('test/devices/open.json', 'scripts/sync-devices.mjs 生成。CSS 像素。corner:左上、右上、右下、左下的半径,null 是配置里没写。hole:孔到顶边占的矩形,左、上、宽、高。safe:上、右、下、左归系统的;turn 1 是向左转了 90 度。底边是假设的三种。', all);
  const n = {}; for (const d of all) n[d.brand] = (n[d.brand] ?? 0) + 1;
  console.log('test/devices/open.json', all.length, n, `没写圆角 ${all.filter((d) => !d.corner).length}`, `数值不全没收 ${new Set(missing).size}:${[...new Set(missing)].join(' ')}`);
}

/* ---------- 三星和 Pixel:windowinsets.info 的实测 ---------- */
async function measured() {
  const { devices } = JSON.parse(await get('https://windowinsets.info/data/all.json')), SCREEN = { cover: '外屏', main: '内屏' };
  const shots = devices.flatMap((d) => (d.development?.captures ?? []).filter((c) => c.rawCapture).map((c) => ({ d, c })));
  const read = await pool(24, shots, async ({ d, c }) => {
    const t = await get(c.rawCapture.replace('https://github.com/', 'https://raw.githubusercontent.com/').replace('/blob/', '/'));
    return t && { d, c, raw: JSON.parse(t) };
  });
  const out = new Map(); let left = 0;
  for (const x of read) {
    if (!x) { left++; continue; }
    const { d, c, raw } = x, k = raw.display.densityDpi / 160, sides = (s) => ['top', 'right', 'bottom', 'left'].map((e) => (raw.insets[s]?.px?.[e] ?? 0) / k), bars = sides('systemBars'), cut = sides('displayCutout');
    const safe = bars.map((v, i) => round(Math.max(v, cut[i]))), w = Math.round(raw.display.widthPx / k), h = Math.round(raw.display.heightPx / k), r = corners(raw, k), box = hole(raw, k);
    const folds = d.screens.length > 1, key = `${d.device.slug}/${c.screen}`, one = out.get(key) ?? { brand: d.device.brand, name: d.device.name, ...(folds && { screen: SCREEN[c.screen] ?? c.screen }), w: 0, h: 0, corner: null, hole: null, views: [], from: `windowinsets.info/${d.device.slug}` };
    if (c.rotation === 0) Object.assign(one, { w, h, corner: r, hole: box });
    one.views.push({ nav: c.navigation === 'gesture' ? 'gesture' : 'three', ...(c.rotation && { turn: c.rotation }), w, h, safe, corner: r });
    out.set(key, one);
  }
  const all = [...out.values()].filter((d) => d.w).sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name, 'en', { numeric: true }));
  save('gen/devices.json', 'scripts/sync-devices.mjs 生成,取自 windowinsets.info 的实测,只在本机用。格式同 test/devices/open.json;每个 view 另有自己的大小和圆角。', all);
  console.log('gen/devices.json', all.length, '块屏', all.reduce((n, d) => n + d.views.length, 0), '种情形', left ? `没取到 ${left}` : '');
}
const corners = (raw, k) => { const c = raw.roundedCorners?.windowInsets ?? raw.roundedCorners?.display; if (!c) return null; const v = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'].map((n) => { const e = c[n]; return round((e?.radiusPx ?? 0) / k); }); return v.some(Number.isNaN) ? null : v; };
const hole = (raw, k) => { const r = raw.displayCutout?.boundingRects?.[0] ?? raw.displayCutout?.boundsPx?.[0]; if (!r) return null; const b = r.px ?? r; const v = [b.left, b.top, (b.right ?? b.left + b.width) - b.left, (b.bottom ?? b.top + b.height) - b.top].map((n) => round(n / k)); return v.some(Number.isNaN) ? null : v; };

if (want('open')) await open();
if (want('measured')) await measured();
