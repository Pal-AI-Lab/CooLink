/**
 * 界面的每一种样子,和样子对不对的量法。ui.mjs 在每种窗口里从头走到尾,不重新打开页面:很多毛病是从别处回来才有的。
 * 加了新的界面或状态,在 SCENES 里加一行。
 */

/** 在页面里跑,返回看得出的毛病。 */
export const LOOKS = `(() => {
  const said = [], W = innerWidth, H = innerHeight, cs = getComputedStyle;
  const name = (e) => { const n = e.closest('[id]'), own = e.id ? '#' + e.id : (e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).join('.') : '')); return (n && n !== e ? '#' + n.id + ' ' : '') + own; };
  const q = (t) => '「' + t.trim().replace(/\\s+/g, ' ').slice(0, 14) + '」';
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('.unseen, .leaving, iframe');
  const dialog = document.querySelector('.ask-sheet, .camera, .adds-back:not([hidden]) .adds'), under = (e) => dialog && !dialog.contains(e);
  // 颜色:一层层叠起来的底
  const cv = window.__cv ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const ground = (e) => { const all = []; for (let n = e; n; n = n.parentElement) { const c = rgba(cs(n).backgroundColor); if (c[3]) all.push(c); if (c[3] > .99) break; } let c = rgba(cs(document.getElementById('wall')).backgroundColor); for (const a of all.reverse()) c = over(a, c); return c; };
  const contrast = (e, colour) => { const b = ground(e), f = over(rgba(colour), b), [x, y] = [lum(f), lum(b)].sort((p, r) => r - p); return (x + .05) / (y + .05); };

  // 一、字:被切、出框、被盖住、看不清
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange(), seen = [];
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || !e || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || !shown(e) || under(e) || e.closest('.banner:not(.on)')) continue;
    range.selectNodeContents(n);
    let out = false, r = range.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const size = parseFloat(cs(e).fontSize);
    // 字形占的高,不算行距
    for (const l of range.getClientRects()) {
      const pad = Math.max(0, (l.height - size) / 2), box = { left: l.left, right: l.right, top: l.top + pad, bottom: l.bottom - pad };
      let scrolls = false;
      for (let a = e; a && a !== document.body && !out; a = a.parentElement) {
        const s = cs(a), b = a.getBoundingClientRect();
        if (s.display === 'inline') continue;
        const dots = s.textOverflow === 'ellipsis' && s.overflowX !== 'visible';
        if (s.webkitLineClamp !== 'none') { scrolls = true; break; } // 几行以后用省略号
        const cutY = s.overflowY !== 'visible', cutX = s.overflowX !== 'visible' && !dots;
        const rolls = /auto|scroll/.test(s.overflowY) && a.scrollHeight > a.clientHeight + 1 || /auto|scroll/.test(s.overflowX) && a.scrollWidth > a.clientWidth + 1;
        if (rolls) { if ( /^(auto|scroll)$/.test(s.overflowY) && a.scrollWidth > a.clientWidth + 1) said.push('横向撑破 ' + name(a)); scrolls = true; break; }
        const drawn = cutX || cutY || parseFloat(s.borderTopWidth) > 0 || rgba(s.backgroundColor)[3] > .02;
        if (drawn && ((box.top < b.top - .6 || box.bottom > b.bottom + .6) || (!dots && (box.left < b.left - .6 || box.right > b.right + .6)))) { said.push((cutX || cutY ? '字被切 ' : '字出框 ') + q(n.data) + ' ' + name(a)); out = true; }
        if (dots) break;
        if (s.position === 'fixed') break;
      }
      if (e.matches('.dial .at > *') && e.scrollWidth > e.clientWidth + 1) said.push('选中的名字没写全 ' + q(n.data));
      if (!out && !scrolls && !e.closest('.dial') && (box.left < -.6 || box.right > W + .6 || box.top < -.6 || box.bottom > H + .6)) { if (![...document.querySelectorAll('.l-text')].includes(e)) { said.push('字在窗口外 ' + q(n.data) + ' ' + name(e)); out = true; } }
      if (out) break;
    }
    if (e.closest(':disabled, .dim, .to-left-off')) continue;
    const k = contrast(e, cs(e).color), need = size >= 24 || size >= 18.6 && cs(e).fontWeight >= 600 ? 3 : 4.5;
    if (k < need - .05) said.push('看不清 ' + q(n.data) + ' ' + name(e) + ' ' + k.toFixed(1));
    seen.push([n, e]);
  }
  for (const e of document.querySelectorAll('img, button, .c-wait, .seg, .switch')) {
    if (!shown(e) || under(e) || cs(e).position === 'absolute' || e.matches('.set')) continue; // 设置的一行按下时的底色本来就比字宽
    const r = e.getBoundingClientRect();
    for (let a = e.parentElement; r.width && a && a !== document.body; a = a.parentElement) {
      const s = cs(a), b = a.getBoundingClientRect();
      if (/auto|scroll/.test(s.overflowY + s.overflowX) || s.position === 'fixed') break;
      if ((parseFloat(s.borderTopWidth) > 0 || rgba(s.backgroundColor)[3] > .02) && (r.left < b.left - .6 || r.right > b.right + .6 || r.top < b.top - .6 || r.bottom > b.bottom + .6)) { said.push('出框 ' + name(e) + ' 出了 ' + name(a)); break; }
    }
  }
  // 二、写字的框:装得下一行,字不掉出去
  for (const f of document.querySelectorAll('textarea, input:not([type=range]):not([type=file])')) {
    if (!shown(f) || under(f) || f.closest('.code')) continue;
    const s = cs(f), line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2, r = f.getBoundingClientRect(), max = parseFloat(s.maxHeight) || 1e9;
    if (r.height < line + (parseFloat(s.paddingTop) || 0) + (parseFloat(s.paddingBottom) || 0) - .6 || f.closest('.c-field')?.getBoundingClientRect().height < 43) said.push('框比一行字矮 ' + name(f) + ' ' + Math.round(r.height));
    if (f.tagName === 'TEXTAREA' && f.scrollHeight > f.clientHeight + 1 && r.height < max - 1) said.push('写的字没全露出来 ' + name(f));
    if (f.tagName === 'TEXTAREA' && r.height > Math.max(f.value.split('\\n').length ? line * 1.2 : 0, 0) + 22 + line * .5 && !f.value) said.push('空框太高 ' + name(f));
    const p = f.placeholder && !f.value && cs(f, '::placeholder').color; if (p && contrast(f, p) < 4.45) said.push('提示字看不清 ' + name(f) + ' ' + contrast(f, p).toFixed(1));
    if (f.placeholder && !f.value) { cv.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; const w = cv.measureText(f.placeholder).width, room = f.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); if (w > room + 1) said.push('提示字放不下 ' + name(f) + ' ' + Math.round(w) + '>' + Math.round(room)); }
  }
  // 三、按钮:点得到,图标在正中
  for (const b of document.querySelectorAll('button, [role=switch], input[type=range]')) {
    if (!shown(b) || under(b) || b.disabled) continue;
    const r = b.getBoundingClientRect(); if (!r.width) continue;
    let clip = { left: 0, top: 0, right: W, bottom: H };
    for (let a = b.parentElement; a && a !== document.body; a = a.parentElement) if (cs(a).overflowY !== 'visible' || cs(a).overflowX !== 'visible') { const c = a.getBoundingClientRect(); clip = { left: Math.max(clip.left, c.left), top: Math.max(clip.top, c.top), right: Math.min(clip.right, c.right), bottom: Math.min(clip.bottom, c.bottom) }; }
    const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    if (x > clip.left && x < clip.right && y > clip.top && y < clip.bottom) {
      const hit = document.elementFromPoint(x, y);
      if (hit && !b.contains(hit) && !hit.contains(b) && !(hit.matches('.to-bottom') && b.closest('.chat-list'))) said.push('被盖住 ' + (b.getAttribute('aria-label') || b.textContent.trim().slice(0, 12)) + ',上面是 ' + name(hit));
    }
    const icon = b.children.length === 1 && b.firstElementChild.tagName === 'svg' && !b.textContent.trim() && b.firstElementChild.getBoundingClientRect();
    if (icon && (Math.abs((icon.left + icon.right) / 2 - x) > 1 || Math.abs((icon.top + icon.bottom) / 2 - y) > 1)) said.push('图标不在正中 ' + name(b));
  }
  // 四、同一行的:输入条里的按钮和框一样高低,字不叠字
  const rects = seen.map(([n, e]) => { range.selectNodeContents(n); return [n, e, range.getBoundingClientRect()]; }).filter(([, , r]) => r.bottom > 0 && r.top < H);
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const [a, ea, ra] = rects[i], [b, eb, rb] = rects[j];
    const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (w < 3 || h < 6 || ea.contains(eb) || eb.contains(ea)) continue;
    // 上面那个盖住了下面的(各有各的底),或者下面的滚到外面去了:不是叠字
    const x = Math.max(ra.left, rb.left) + w / 2, y = Math.max(ra.top, rb.top) + h / 2, hits = document.elementsFromPoint(x, y), ia = hits.findIndex((q) => ea === q || q.contains(ea) && q !== document.body && q !== document.documentElement), ib = hits.findIndex((q) => eb === q || q.contains(eb) && q !== document.body && q !== document.documentElement);
    if (ia < 0 || ib < 0) continue;
    const [top, low] = ia < ib ? [ea, eb] : [eb, ea], solid = (() => { for (let q = top; q && !q.contains(low); q = q.parentElement) if (rgba(cs(q).backgroundColor)[3] > .9) return true; return false; })();
    if (!solid && hits.includes(ea) && hits.includes(eb)) said.push('字叠字 ' + q(a.data) + q(b.data));
  }
  if (!coolink.talk.open || coolink.talk.open.built) for (const b of document.querySelectorAll('#bubble, #said')) if (shown(b) && b.getBoundingClientRect().height && !b.textContent.trim() && !b.querySelector('svg, i, img')) said.push('空的气泡');
  // 五、整个的盒子不出窗口
  for (const b of document.querySelectorAll('#bubble, #said, .b-close, .ask-sheet > div, .banner.on, .tools .tool, .to-bottom')) { if (!shown(b)) continue; const r = b.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) said.push('出了窗口 ' + name(b) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); }
  // 六、按下时的底色、边框、外圈都算上,互相不压、不贴。样式里写着 :active 的都当成正按着来量
  const pressed = window.__pressed ??= [...document.styleSheets].flatMap((x) => [...x.cssRules]).filter((r) => r.selectorText?.includes(':active') && (r.style.backgroundColor || r.style.background)).flatMap((r) => r.selectorText.split(',').filter((x) => x.includes(':active')).map((x) => x.replaceAll(':active', '')));
  const layer = (e) => { for (let a = e; a; a = a.parentElement) if (cs(a).position === 'fixed') return a; return document.body; };
  const box = (e) => {
    const r = e.getBoundingClientRect(), s = cs(e), held = pressed.some((x) => e.matches(x)), line = parseFloat(s.borderTopWidth) > 0 && rgba(s.borderTopColor)[3] > .02, bg = rgba(s.backgroundColor)[3] > .02;
    if (!held && !line && !bg || !r.width || !r.height) return null;
    const out = Math.max(0, ...[...s.boxShadow.matchAll(/0px 0px 0px (\\d+)px/g)].map((m) => +m[1])), inner = !line && s.backgroundClip === 'padding-box';
    const i = (k) => (inner ? parseFloat(s['border' + k + 'Width']) : 0) - out;
    return { e, held, left: r.left + i('Left'), right: r.right - i('Right'), top: r.top + i('Top'), bottom: r.bottom - i('Bottom') };
  };
  // 滚动区里露出来的那一截
  const cut = (b, e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (cs(a).overflowY !== 'visible' || cs(a).overflowX !== 'visible') { const c = a.getBoundingClientRect(); b.left = Math.max(b.left, c.left); b.right = Math.min(b.right, c.right); b.top = Math.max(b.top, c.top); b.bottom = Math.min(b.bottom, c.bottom); } return b.right > b.left && b.bottom > b.top && b.top < H && b.bottom > 0 ? b : null; };
  const boxes = [...document.querySelectorAll('button, button *, textarea, input, .c-field, .c-thumbs *, .p-bar, .seg, #podium, .bubble')].filter((e) => shown(e) && !under(e) && !e.closest('.camera, .unseen, .grab, #forCoo')).map(box).filter((b) => b && cut(b, b.e));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j]; if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const la = layer(a.e), lb = layer(b.e), both = (e) => e.closest('button, .bubble, #podium');
    if (la !== lb && !(both(a.e) && both(b.e))) continue;
    if (a.e.closest('.c-thumbs') && b.e.closest('.c-thumbs') && a.e.closest('.c-thumbs > span') === b.e.closest('.c-thumbs > span')) continue; // 叉就在自己那张图的角上
    if (a.e.matches('.to-bottom') || b.e.matches('.to-bottom')) continue; // 浮在翻着的对话上面
    if ([a, b].some((x) => x.e.closest('.tools')) && [a, b].some((x) => x.e.id === 'podium')) continue; // Coo 身边的按钮跟着 Coo,Coo 就站在台子上
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w > .6 && h > .6) said.push('压着 ' + name(a.e) + ' 和 ' + name(b.e) + ' ' + w.toFixed(0) + '×' + h.toFixed(0));
    // 一排里挨着的(设置的行、同一组的格)本来就连着;别的至少隔开 2
    else if ((a.held || b.held) && a.e.parentElement !== b.e.parentElement && w > -1.9 && h > -1.9) said.push('贴着 ' + name(a.e) + ' 和 ' + name(b.e));
  }
  for (const [n, e] of seen) {
    range.selectNodeContents(n); const r = range.getBoundingClientRect(), mid = cut({ left: r.left + 1, right: r.right - 1, top: r.top + 3, bottom: r.bottom - 3 }, e); if (!mid) continue;
    for (const b of boxes) { if (!b.held || b.e.contains(e) || layer(b.e) !== layer(e) || b.e.matches('.to-bottom')) continue; if (Math.min(b.right, mid.right) > Math.max(b.left, mid.left) && Math.min(b.bottom, mid.bottom) > Math.max(b.top, mid.top)) said.push('按下的底色压着字 ' + name(b.e) + ' ' + q(n.data)); }
  }
  return [...new Set(said)];
})()`;

/** 回到平常的样子,不重新打开。 */
export const RESET = `(async () => {
  const c = coolink, { HISTORY } = await (window.__mock ??= import('/app/mock.js')), $ = (s) => document.querySelector(s);
  if (document.body.classList.contains('floating')) c.setFloating(false);
  c.voice.listen(false); $('#btnTalk').dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1 }));
  for (let i = 0; i < 5 && document.querySelector('.ask-sheet, .camera'); i++) c.back();
  window.__busy?.(); window.__busy = null;
  c.link.canScan = true; if (window.__scan) c.link.scan = window.__scan; window.__scan = c.link.scan;
  if (c.store.get().paused) c.apply({ paused: false });
  c.link.setState({ phase: 'connected', computer: c.link.computers[0] }); c.link.emit('status', null);
  document.querySelector('.adds-back:not([hidden])')?.click(); c.buttons.close(); c.talk.clear(); document.activeElement?.blur?.();
  for (let b; (b = $('#thumbs button'));) b.click();
  $('#text').value = ''; $('#text').dispatchEvent(new Event('input'));
  if (c.store.get().skin.figure !== 'coo') c.wearSkin({ ...c.store.get().skin, figure: 'coo' });
  c.store.set({ looks: [], user: '' }); if (c.panel.page === 'dress') document.querySelector('[data-revert]').click(); $('.banner')?.classList.remove('on');
  c.chat.live([]); c.chat.doing(null); c.chat.fill(HISTORY.map((m) => ({ ...m }))); c.open('talk'); $('#said').hidden = true;
})()`;

const long = '周会资料我看完了，分三块说。第一块是上周的数据：新增比前一周多两成，主要来自周三那篇文章。第二块是还没定的事，有三件：发布时间、谁来写说明、要不要先给老用户试。第三块是下周的安排，最要紧的是周二前把说明写完，别的都要等它。';
const url = 'https://example.com/a/very/long/path/that/never/breaks/because-it-has-no-spaces-at-all?with=query&and=more';
const picks = ['先发给老用户试两天，没问题再全部放开', '周三直接发，说明晚一天补上', '等说明写完再一起发，最晚推到下周一，到时候你再提醒我一次'];
const say = (t) => `coolink.link.emit('say', [{ text: ${JSON.stringify(t)} }])`;
const ask = (o, more = '') => `coolink.link.emit('ask', { askId: 'q', question: '新版本什么时候发？说明还差一点没写完。', options: ${JSON.stringify(o)}${more} })`;
const type = (t) => `(() => { const n = document.getElementById('text'); n.focus(); n.value = ${JSON.stringify(t)}; n.dispatchEvent(new Event('input')); })()`;
const pictures = (n) => `(async () => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#7ab'; g.fillRect(0, 0, 400, 300); const b = await new Promise((ok) => c.toBlob(ok)); await coolink.pick(Array.from({ length: ${n} }, (_, i) => new File([b], i + '.png', { type: 'image/png' }))); })()`;
const gif = "'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2280%22 height=%2260%22><rect width=%2280%22 height=%2260%22 fill=%22%237ab%22/></svg>'";
const chat = (...go) => `coolink.open('chat'); ${go.join('; ')}`;
const scroll = (page, to) => `setTimeout(() => { const n = document.querySelector('.page[data-page=${page}] .scroll'); n.scrollTop = ${to}; }, 500)`;
const press = "(() => { const b = document.getElementById('btnTalk'); b.setPointerCapture = () => {}; b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientY: 600, bubbles: true })); })()";
const turn = (dial, i) => `[...document.querySelectorAll('${dial} > *')].at(${i}).click()`;
const pill = (t) => `[...document.querySelectorAll('#bubble button, .ask-sheet button')].find((b) => b.textContent.includes('${t}'))?.click()`;

/** 名字、怎么走到、等多久再看(毫秒)。 */
export const SCENES = [
  // Coo 一个人
  ['talk', '1'],
  ['talk-empty', 'coolink.chat.fill([])'],
  ['talk-say', say('要我打包发给你吗？'), 1500],
  ['talk-long', say(long), 6000],
  ['talk-url', say(`链接在这里 ${url}`), 3500],
  ['talk-status', "coolink.link.emit('status', { kind: 'browse', text: '正在打开「导出」文件夹' })"],
  ['talk-said', "coolink.send('你好')", 350],
  ['talk-saidlong', `coolink.send(${JSON.stringify(long)})`, 350],
  ['talk-paused', "coolink.apply({ paused: true })"],
  ['talk-pausedsaid', "coolink.apply({ paused: true }); coolink.send('在吗')", 350],
  ['talk-connecting', "coolink.link.setState({ phase: 'connecting' })"],
  ['talk-offline', "coolink.link.disconnect()"],
  ['talk-longname', "coolink.link.setState({ phase: 'offline', computer: { id: 'x', name: 'DESKTOP-8F3K2LQ-客厅的那台旧电脑', address: '192.168.100.200' } })"],
  ['talk-nocomputer', "coolink.link.setState({ phase: 'offline', computer: null })"],
  ['talk-tools', "coolink.buttons.open()"],
  // 写和说
  ['type-one', type('晚上七点要出门')],
  ['type-many', type(long + long)],
  ['type-two', type('晚上七点要出门，记得提醒我带上钥匙和伞，还有那本书')],
  ['type-shorter', type(long + long) + '; ' + type('改短了')],
  ['add', "document.getElementById('btnImage').click()"],
  ['add-typed', type(long) + "; document.getElementById('btnImage').click()"],
  ['type-photo', pictures(1), 900],
  ['type-photos', pictures(4) + '; ' + type('这几张你看看'), 1500],
  ['type-listen', type('写到一半') + '; coolink.voice.listen(true)', 1700],
  ['type-hold', type('写到一半') + '; ' + press, 1500],
  ['listen', 'coolink.voice.listen(true)', 1700],
  ['listen-waits', 'coolink.voice.listen(true)', 5200],
  ['hold', press, 1500],
  ['hold-off', press + "; setTimeout(() => document.getElementById('btnTalk').dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientY: 400 })), 900)", 1500],
  // 提问
  ['ask', ask(['好，设上', '改成六点半', '不用了']), 2600],
  ['ask-long', ask(picks), 2600],
  ['ask-only', ask(['好', '不好'], ', own: false'), 2600],
  ['ask-one', ask(['知道了']), 2600],
  ['ask-chosen', ask(picks) + "; setTimeout(() => [...document.querySelectorAll('.answer')].forEach((b, i) => b.classList.add(i ? 'dim' : 'chosen')), 2600)", 2900],
  ['ask-dress', "coolink.open('dress'); " + ask(picks), 2600],
  ['ask-settings', "coolink.open('settings'); " + ask(picks), 2600],
  ['ask-typing', ask(picks) + `; setTimeout(() => ${type('都不要')}, 2000)`, 2600],
  // 第一次见面和找电脑
  ['first', "coolink.chat.fill([]); coolink.link.setState({ phase: 'offline', computer: null }); coolink.home.firstRun()", 2600],
  ['find', "coolink.link.setState({ phase: 'offline', computer: null }); coolink.link.scan = () => new Promise(() => {}); coolink.home.find()", 1800],
  ['find-all', "coolink.link.setState({ phase: 'offline', computer: null }); coolink.home.find()", 3600],
  ['find-none', "coolink.link.setState({ phase: 'offline', computer: null }); coolink.link.scan = async () => {}; coolink.home.find()", 2400],
  ['find-noscan', "coolink.link.setState({ phase: 'offline', computer: null }); coolink.link.canScan = false; coolink.home.find()", 2400],
  ['pair', "coolink.home.pairWith(coolink.link.computers[0])", 2400],
  ['pair-wrong', "coolink.home.pairWith(coolink.link.computers[0]); setTimeout(() => { coolink.link.pair = async () => ({ ok: false, why: 'unreachable' }); const i = document.querySelector('.code input'); i.focus(); i.value = '123456'; i.dispatchEvent(new Event('input')); }, 2000)", 3000],
  ['lost', "coolink.link.disconnect(); coolink.home.lost()", 3400],
  // 对话
  ['chat', chat()],
  ['chat-full', "coolink.panel.show('chat', 'full')", 1500],
  ['chat-empty', chat('coolink.chat.fill([])')],
  ['chat-long', chat(`coolink.chat.add({ kind: 'user', text: ${JSON.stringify(long)} })`, `coolink.chat.add({ kind: 'say', beats: [{ text: ${JSON.stringify(long)} }, { text: '${url}' }] })`, `coolink.chat.add({ kind: 'user', text: '${url}', via: 'voice' })`)],
  ['chat-pictures', chat(`coolink.chat.add({ kind: 'user', text: '这两张', images: [${gif}, ${gif}] })`, `coolink.chat.add({ kind: 'say', beats: [{ text: '看这张' }], images: [${gif}] })`)],
  ['chat-steps', chat("coolink.chat.add({ kind: 'activity', steps: ['查看电脑屏幕', '打开「导出」文件夹', '" + url + "'], ms: 65000 })", "document.querySelector('.chat-list').lastChild.querySelector('button').click()", "coolink.chat.add({ kind: 'say', beats: [{ text: '好了' }] })")],
  ['chat-doing', chat("coolink.link.emit('status', { kind: 'browse', text: '正在打开「导出」文件夹' })")],
  ['chat-live', chat("coolink.chat.live(['pet_cua_screenshot', 'pet_cua_click', 'alarm_set'], 'alarm_set')", "document.querySelector('.live button').click()")],
  ['chat-runs', chat("for (let i = 0; i < 4; i++) coolink.chat.add({ kind: 'activity', steps: ['pet_cua_screenshot', 'edit_file', 'pet_act'].slice(i % 3), ms: 9000 })", "document.querySelector('.run button').click()", "for (let i = 0; i < 5; i++) coolink.chat.add({ kind: 'touch', touch: 'throw' })", 'setTimeout(coolink.chat.shown, 400)')],
  ['chat-runs-mine', chat("for (let i = 0; i < 5; i++) coolink.chat.add({ kind: 'touch', touch: i % 2 ? 'throw' : 'crash' })", "document.querySelector('.run button').click()")],
  ['chat-up', chat(`coolink.chat.fill(Array.from({ length: 60 }, (_, i) => ({ kind: i % 2 ? 'say' : 'user', ts: Date.now() - 1e6 + i * 1000, text: '第' + i + '句', beats: [{ text: '第' + i + '句的回答' }] })))`, scroll('chat', 900))],
  ['chat-ask', chat(ask(picks)), 1600],
  ['chat-offline', chat('coolink.link.disconnect()')],
  ['chat-paused', chat('coolink.apply({ paused: true })')],
  // 装扮
  ['dress', "coolink.open('dress')"],
  ['dress-size', "coolink.open('dress'); " + turn('.parts', 0), 1500],
  ['dress-head', "coolink.open('dress'); " + turn('.parts', 4) + "; setTimeout(() => " + turn('.picks', 6).replace(/;$/, '') + ", 400)", 1800],
  ['dress-bare', "coolink.open('dress'); " + turn('.parts', 5), 1500],
  ['dress-saved', "coolink.open('dress'); document.querySelector('[data-save]').click(); " + turn('.parts', 1), 1500],
  ['dress-whale', "coolink.wearSkin({ ...coolink.store.get().skin, figure: 'whale' }); coolink.open('dress'); setTimeout(() => " + turn('.parts', 4).replace(/;$/, '') + ", 300)", 2500],
  ['dress-low', "coolink.open('dress'); " + scroll('dress', 9999), 1500],
  // 设置
  ['settings', "coolink.open('settings')"],
  ['settings-mid', "coolink.open('settings'); " + scroll('settings', 420), 1500],
  ['settings-end', "coolink.open('settings'); " + scroll('settings', 9999), 1500],
  ['settings-offline', "coolink.link.disconnect(); coolink.open('settings')"],
  ['settings-longname', "coolink.link.setState({ computer: { id: 'x', name: 'DESKTOP-8F3K2LQ-客厅的那台旧电脑', address: '192.168.100.200' } }); coolink.store.set({ user: '一个写满了二十个字的特别长的称呼看看会' }); coolink.open('settings')"],
  ['connect', "coolink.open('connect')", 2600],
  ['connect-scan', "coolink.link.scan = () => new Promise(() => {}); coolink.open('connect')", 700],
  ['connect-offline', "coolink.link.disconnect(); coolink.open('connect')", 2600],
  ['connect-wrong', "coolink.open('connect'); setTimeout(() => { const l = coolink.link, was = l.look; l.look = async () => null; const f = document.querySelector('.page.connect form'); f.firstChild.value = '192.168.100.200:17980'; f.requestSubmit(); setTimeout(() => { l.look = was; document.querySelector('.page.connect .scroll').scrollTop = 9999; }, 200); }, 2200)", 2900],
  // 弹窗、通知、悬浮
  ['sheet', "coolink.sheet({ title: '移除「我的形象」', text: '移除以后要重新导入才能用。', ok: '移除', go() {} })"],
  ['sheet-picture', `coolink.sheet({ title: '小鲸鱼', picture: ${gif}, text: '版本 1.2.0 · 作者\\n3 项可换，12 个动作，5 种声音\\n2 个文件没有用上', ok: '导入', go() {} })`],
  ['sheet-plain', "window.__busy = coolink.sheet({ title: '正在读取', plain: true })"],
  ['sheet-long', `coolink.sheet({ title: '导入不了这个形象包', text: ${JSON.stringify(long + long + long)} })`],
  ['float', 'coolink.setFloating(true)', 1500],
  ['float-say', `coolink.setFloating(true); ${say(long)}`, 6000],
  ['float-ask', `coolink.setFloating(true); ${ask(picks)}`, 3500],
  ['float-tools', 'coolink.setFloating(true); setTimeout(() => coolink.buttons.open(), 700)', 1500],
  ['banner', "coolink.setFloating(true); coolink.notify('还有十分钟就七点了，该出门啦。外面在下雨，记得带伞，钥匙在门口的柜子上。')", 1200],
  // 回来以后还是好的
  ['back-typed', type('写了一半') + "; document.activeElement.blur(); coolink.open('settings'); setTimeout(() => { const s = coolink.store.get(); coolink.open('dress'); coolink.open('talk'); }, 500)", 1500],
];
