/**
 * 手机:典型的几种样子加上真实机型(scripts/sync-devices.mjs),都写成一种记录;转到哪边、用哪种导航时屏幕是什么样,由 `look` 算。
 *
 * 数值是 CSS 像素。`corner` 是左上起顺时针四个圆角,`hole` 是竖着拿时挖孔的左、上、宽、高,`safe` 是上右下左归系统的。
 * `turn` 是朝左转了几次 90 度。真实机型量过的样子照用,没量过的按同一台手机竖着时的数值推。
 */
export const NAV = { gesture: '手势条', hidden: '隐藏', three: '三键' };
const BAR = { gesture: 24, hidden: 0, three: 48 }, TYPICAL = '典型屏幕';
const typical = (name, w, h, top, corner, hole = null, more = {}) => ({ brand: TYPICAL, name, w, h, top, corner: [].concat(corner).length === 4 ? corner : Array(4).fill(corner), hole, views: [], ...more });
const ROUND = 24;
export const PHONES = [
  typical('标准', 390, 844, 36, 48, [183, 6, ROUND, ROUND]),
  typical('超大圆角', 412, 915, 36, 64, [194, 6, ROUND, ROUND]),
  typical('直角屏、没有挖孔', 360, 640, 24, 0),
  typical('左上挖孔', 360, 800, 34, 32, [16, 6, ROUND, ROUND]),
  typical('药丸', 430, 932, 59, 56, [153, 11, 124, 36]),
  typical('刘海', 393, 851, 44, 40, [111, 0, 170, 32]),
  typical('曲面屏', 412, 915, 36, 40, [194, 6, ROUND, ROUND], { curved: 14 }),
  typical('平板', 800, 1280, 24, 16),
];

/** 同一台折叠机的内外屏收成一台。 */
export function gather(records) {
  const all = new Map();
  for (const d of [...PHONES, ...records]) {
    const id = `${d.brand} ${d.name}`, was = all.get(id);
    if (was) was.screens.push(d); else all.set(id, { id, brand: d.brand, name: d.name, screens: [d] });
  }
  for (const p of all.values()) p.screens.sort((a, b) => (a.screen === '内屏') - (b.screen === '内屏'));
  return [...all.values()];
}

const swing = (r, turn) => r.map((_, i) => r[(i + turn) % 4]);
/** 孔转过去以后的位置。 */
const holeAt = ([x, y, w, h], d, turn) => [[x, y, w, h], [y, d.w - x - w, h, w], [d.w - x - w, d.h - y - h, w, h], [d.h - y - h, x, h, w]][turn];
/** 窄的那种,数值是孔连同到顶边的一块,镜头画在里面靠下的地方。 */
function lens([x, y, w, h]) {
  if (w > 70 || y > 0) return [x, y, w, h];
  const s = Math.min(w, h, 26);
  return [x + (w - s) / 2, Math.max(0, (h * 1.5 - s / 2) / 2 - s / 2), s, s];
}
export function look(d, turn, nav) {
  const side = turn % 2 === 1, [w, h] = side ? [d.h, d.w] : [d.w, d.h], known = (t, n) => d.views.find((v) => (v.turn ?? 0) === t && v.nav === n);
  const exact = known(turn, nav), top = d.top ?? (known(0, 'gesture') ?? d.views[0]).safe[0], low = !!d.hole && d.hole[1] > d.h / 2, big = Math.min(d.w, d.h) >= 600;
  let safe = exact?.safe;
  if (!safe) {
    const near = known(turn, 'gesture');
    if (nav === 'hidden' && near) safe = [near.safe[0], near.safe[1], low && !turn ? near.safe[2] : 0, near.safe[3]];
    else {
      // 挖孔那条边占多少;三键在手机横着时靠右手或左手那边,大屏一直在底下
      const cut = !d.hole || low ? 0 : top, foot = low ? d.h - d.hole[1] : 0, bar = BAR[nav], beside = side && nav === 'three' && !big;
      safe = [turn ? 24 : top, 0, beside ? 0 : bar, 0];
      if (turn === 0) safe[2] = Math.max(bar, foot);
      if (turn === 1) { safe[3] = cut; safe[1] = Math.max(foot, beside ? bar : 0); }
      if (turn === 2) { safe[2] = Math.max(bar, cut); safe[0] = Math.max(24, foot); }
      if (turn === 3) { safe[1] = cut; safe[3] = Math.max(foot, beside ? bar : 0); }
      if (d.curved) for (const i of side ? [0, 2] : [1, 3]) safe[i] = Math.max(safe[i], d.curved);
    }
  }
  const at = exact?.w ? [exact.w, exact.h] : [w, h];
  return {
    w: at[0], h: at[1], safe, nav, turn, low, side,
    corner: exact?.corner ?? swing(d.corner ?? [48, 48, 48, 48], turn), hole: d.hole && holeAt(lens(d.hole), d, turn),
    source: d.brand === TYPICAL ? '典型数值' : !exact ? '按竖屏推算' : exact.w ? '量出来的' : '机型配置里的',
  };
}
/** 折痕:竖着拿时在哪里,竖线还是横线。翻盖的横着折,三折的有两道。 */
export function creases(d) {
  if (d.screen !== '内屏') return [];
  if (d.w < 480) return [['y', .5]];
  return (/TriFold/.test(d.name) ? [1 / 3, 2 / 3] : [.5]).map((k) => ['x', k]);
}
