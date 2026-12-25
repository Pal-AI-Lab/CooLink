/** 真实机型的屏幕(scripts/sync-devices.mjs 取来的),摊成一种种情形:转没转、哪种导航。差不到一个像素的只留一种。 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (path) => { const f = fileURLToPath(new URL(path, import.meta.url)); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).devices : []; };
/** 三星和 Pixel 的那份只在本机,没取过就只有国产的。 */
export const DEVICES = [...read('devices/open.json'), ...read('../gen/devices.json')];

/** 屏幕转过去以后的四个角,左上起顺时针。 */
const turned = (r, turn) => r && r.map((_, i) => r[(i + turn) % 4]);
const NAV = { hidden: '隐藏手势条', gesture: '手势条', three: '三键' };
export function cases(devices = DEVICES) {
  const out = new Map();
  for (const d of devices) for (const v of d.views) {
    // 配置来的底边是假设的,24 夹在 0 和 48 中间
    if (!v.w && v.nav === 'gesture' && !v.turn) continue;
    const turn = v.turn ?? 0, [w, h] = v.w ? [v.w, v.h] : turn % 2 ? [d.h, d.w] : [d.w, d.h];
    const c = { dim: [w, h], safe: v.safe, corner: v.corner ?? turned(d.corner, turn) }, key = JSON.stringify(c, (_, x) => (typeof x === 'number' ? Math.round(x) : x)), was = out.get(key);
    const name = `${d.brand} ${d.name.split(' / ')[0]}${d.screen ?? ''} ${['竖', '左转', '倒', '右转'][turn]} ${NAV[v.nav]}`;
    if (was) was.also++; else out.set(key, { name, also: 0, ...c });
  }
  return [...out.values()];
}
