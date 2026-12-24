/**
 * 鼠标当手指:手机画面里按住拖就能滑,和 Chrome 处理触摸的次序一样。先把 touchmove 交给页面,页面不拦才由这里滚动,
 * 滚起来时页面收到 pointercancel,松手后不算点击,还会滑一段。
 */
const SLOP = 8;
export function asFinger(win) {
  const doc = win.document;
  let f = null, glide = 0, swallow = false;
  const style = doc.head.appendChild(doc.createElement('style'));
  const dot = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='30'%3E%3Ccircle cx='15' cy='15' r='12.5' fill='%23808890' fill-opacity='.32' stroke='%23fff' stroke-opacity='.85' stroke-width='1.5'/%3E%3C/svg%3E\") 15 15, pointer";
  style.textContent = `*{cursor:${dot} !important} ::-webkit-scrollbar{display:none}`;
  const fire = (type, e) => {
    const t = new win.Touch({ identifier: 1, target: f.target, clientX: e.clientX, clientY: e.clientY }), on = type === 'touchend' || type === 'touchcancel' ? [] : [t];
    return f.target.dispatchEvent(new win.TouchEvent(type, { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: [t] }));
  };
  /** 往上找这个方向滚得动的;路上有不许滑的就算了。 */
  function scroller(from, axis) {
    for (let n = from; n && n !== doc.documentElement; n = n.parentElement) {
      const s = win.getComputedStyle(n), over = axis === 'y' ? s.overflowY : s.overflowX;
      if (s.touchAction === 'none') return null;
      if (/auto|scroll/.test(over) && (axis === 'y' ? n.scrollHeight > n.clientHeight + 1 : n.scrollWidth > n.clientWidth + 1)) return n;
    }
    return null;
  }
  const stop = () => { win.cancelAnimationFrame(glide); glide = 0; };
  doc.addEventListener('pointerdown', (e) => {
    if (!e.isTrusted || e.pointerType !== 'mouse' || e.button) return;
    // 滑着的时候按下去是停住,不算点
    swallow = !!glide; stop();
    f = { target: e.target, id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: e.timeStamp, v: 0, how: null };
    fire('touchstart', e);
  }, true);
  win.addEventListener('pointermove', (e) => {
    if (!f || !e.isTrusted) return;
    const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (!f.how) {
      if (Math.hypot(dx, dy) < SLOP) return;
      const axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
      if (!fire('touchmove', e)) { f.how = 'page'; swallow = true; } else {
        const box = scroller(f.target, axis);
        // 一格一格停的(app/dial.js)自己接鼠标;在这里一点点推,每次都被拉回那一格
        if (box && win.getComputedStyle(box).scrollSnapType !== 'none') { f.how = 'none'; f.lx = e.clientX; return; }
        f.box = box; f.axis = axis; f.how = f.box ? 'scroll' : 'none';
        if (f.box) { swallow = true; f.target.dispatchEvent(new win.PointerEvent('pointercancel', { bubbles: true, pointerId: f.id, pointerType: 'mouse' })); fire('touchcancel', e); }
      }
    } else if (f.how === 'page') fire('touchmove', e);
    if (f.how === 'scroll') {
      const step = f.axis === 'y' ? f.ly - e.clientY : f.lx - e.clientX;
      f.box[f.axis === 'y' ? 'scrollTop' : 'scrollLeft'] += step;
      f.v = .6 * f.v + .4 * (step / Math.max(1, e.timeStamp - f.t));
    }
    f.lx = e.clientX; f.ly = e.clientY; f.t = e.timeStamp;
  }, true);
  const up = (e) => {
    if (!f || !e.isTrusted) return;
    if (f.how !== 'scroll') fire(e.type === 'pointercancel' ? 'touchcancel' : 'touchend', e);
    else if (e.timeStamp - f.t < 60 && Math.abs(f.v) > .1) {
      const { box, axis } = f; let { v } = f, last = win.performance.now();
      const run = (now) => { const dt = Math.min(40, now - last); last = now; box[axis === 'y' ? 'scrollTop' : 'scrollLeft'] += v * dt; v *= Math.exp(-dt / 325); glide = Math.abs(v) > .02 ? win.requestAnimationFrame(run) : 0; };
      glide = win.requestAnimationFrame(run);
    }
    f = null;
    // 松手的那一下点击紧跟着来,没来就不等了
    if (swallow) setTimeout(() => { swallow = false; }, 30);
  };
  win.addEventListener('pointerup', up, true); win.addEventListener('pointercancel', up, true);
  win.addEventListener('click', (e) => { if (swallow && e.isTrusted) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
  // 手指滑过不会选中文字
  doc.addEventListener('selectstart', (e) => { if (f && !(e.target.nodeType === 1 ? e.target : e.target.parentElement)?.closest('input, textarea')) e.preventDefault(); });
  doc.addEventListener('dragstart', (e) => e.preventDefault());
}
