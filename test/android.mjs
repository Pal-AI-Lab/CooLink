/**
 * 在安卓模拟器里把装好的调试包从头用一遍:第一次见面、配对、说话、通知、离开和回来、页面或应用被系统关掉、悬浮、权限、字号、开合。
 * 触摸走系统输入,Coo 住在 test/core.ts 起的 Core 里(模拟器里的 10.0.2.2 就是这台电脑)。
 *
 *   node scripts/build-android.mjs --debug && node scripts/test-core.mjs start && node test/android.mjs [步骤名里的字]
 *
 * 按次序走,后面的接着前面的样子;一步不对就记下来,接着走。画面、记录存到 dist/android-check/。云端见 .github/workflows/check.yml。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PACKAGE, adb, ask, shot, tapWords, until, wait, withDevice } from '../scripts/device.mjs';
import { SEEN, WEB } from '../scripts/test-core.mjs';
import { samplePack } from './pack.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)), out = `${root}dist/android-check`, api = Number(adb('shell', 'getprop', 'ro.build.version.sdk'));
mkdirSync(out, { recursive: true });
const steps = [], step = (name, run) => steps.push([name, run]);
const launch = () => adb('shell', 'am', 'start', '-n', `${PACKAGE}/.MainActivity`), home = () => adb('shell', 'input', 'keyevent', '3'), back = () => adb('shell', 'input', 'keyevent', '4');
const set = (where, key, value) => adb('shell', 'settings', 'put', where, key, String(value));
const READY = '!!window.coolink?.stage?.layout', UP = `${READY} && coolink.link.state.phase === 'connected'`;
/** 模型最近收到的话。 */
const told = async (words) => (await (await fetch(SEEN)).text()).includes(words);
const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}是 ${JSON.stringify(got)},该是 ${JSON.stringify(want)}`); };
const yes = (what, ok) => { if (!ok) throw new Error(what); };
/** 不管屏幕上是哪个应用,都转过去。 */
const turn = (to) => { for (const c of ['fixed-to-user-rotation', 'set-fix-to-user-rotation']) ask('shell', 'wm', c, to ? 'enabled' : 'disabled'); set('system', 'accelerometer_rotation', 0); set('system', 'user_rotation', to); };
const shade = () => adb('shell', 'cmd', 'statusbar', 'expand-notifications'), notices = () => adb('shell', 'dumpsys', 'notification', '--noredact');
const EDGES = `(() => { const s = getComputedStyle(document.documentElement); return ['top', 'right', 'bottom', 'left'].map((k) => Math.round(parseFloat(s.getPropertyValue('--safe-' + k)) || 0)); })()`;

step('打开', () => withDevice(async (p) => {
  await p.until(READY, 90_000, 'Coo 出来');
  await p.until(`((e) => e[0] > 0 && e[2] > 0)(${EDGES})`, 10_000, '外壳告诉页面状态栏和手势条有多高');
  same('能做的事', await p.js('coolink.platform.can'), { notify: true, float: true, stay: true, discover: true, secret: true, packs: true });
}));
step('配对', () => withDevice(async (p) => {
  await p.press(p.button('你好，Coo'), '打招呼'); await p.press(p.button('我来填地址'), '填地址');
  await p.type("document.querySelector('.page.connect form input')", '10.0.2.2:17981');
  await until('键盘', () => adb('shell', 'dumpsys', 'input_method').includes('mInputShown=true'));
  yes('键盘盖住了地址', await p.js("(() => { const r = document.activeElement.getBoundingClientRect(); return r.bottom <= visualViewport.height && r.top >= 0; })()"));
  same('键盘出来时底下让的', (await p.js(EDGES))[2], 0);
  shot(`${out}/键盘.png`);
  adb('shell', 'input', 'keyevent', '66');
  await p.until("!!document.querySelector('.code input')", 20_000, '填配对码的格');
  const { code } = await (await fetch(`${WEB}/api/link/code`, { method: 'POST' })).json();
  await p.type("document.querySelector('.code input')", code);
  await p.until(UP, 60_000, '连上');
  // 这里不收通知,留给「权限」那步
  await p.press(p.button('不用'), '先不要通知');
}));
step('说话和回答', () => withDevice(async (p) => {
  await p.type("document.getElementById('text')", '晚上七点要出门');
  await p.until("(() => { const r = document.querySelector('.c-field').getBoundingClientRect(); return innerHeight < screen.height - 150 && r.bottom <= visualViewport.height; })()", 5000, '输入栏站到键盘上面');
  await p.press("document.getElementById('btnSend')", '发送');
  await p.until("document.querySelectorAll('.answer').length === 3", 30_000, '三个选项'); await wait(600); shot(`${out}/提问.png`);
  if (await p.js("document.body.classList.contains('typing')")) { back(); await wait(800); }
  await p.press("document.querySelectorAll('.answer')[1]", '第二个选项');
  await p.until("coolink.chat.el.textContent.includes('设好了')", 30_000, 'Coo 的回话');
  yes('电脑没收到选的那句', await told('改成六点半'));
}));
step('戳一下、拖一下', () => withDevice(async (p) => {
  await p.js('coolink.talk.clear(); coolink.open("talk"); document.activeElement.blur()'); await wait(2500);
  const body = () => p.js('(() => { const [h] = coolink.stage.layout.hit; return [h.x, h.y]; })()');
  // 它会走开,没戳着就再戳
  await until('戳到 Coo', async () => { p.tap(...await body()); await wait(1200); return p.js("coolink.chat.el.textContent.includes('戳')"); });
  await wait(1500);
  await until('拎起 Coo', async () => { const [a, b] = await body(); p.drag([a, b], [a + 60, b - 160], 700); await wait(1500); return p.js("coolink.chat.el.textContent.includes('拎')"); });
}));
step('面板和返回键', () => withDevice(async (p) => {
  await p.press("document.querySelector('#places [data-page=\"settings\"]')", '设置'); await p.until("coolink.panel.page === 'settings'", 5000); await wait(900); shot(`${out}/设置.png`);
  back(); await p.until("coolink.panel.page === 'talk'", 5000, '返回键收起设置');
  await p.press("document.querySelector('#places [data-page=\"dress\"]')", '装扮'); await p.until("coolink.panel.page === 'dress'", 5000); await wait(1200); shot(`${out}/装扮.png`);
  const [x, y] = await p.js("(() => { const r = document.querySelector('.grab').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  p.tap(x, y); await p.until("coolink.panel.page === 'talk'", 5000, '点横杠收起'); await wait(900);
  // 手指从输入栏上沿往上拉,出来的是对话
  const top = await p.js('coolink.panel.y'); p.drag([200, top + 10], [200, top - 260], 400); await p.until("coolink.panel.page === 'chat'", 5000, '拉起对话'); await wait(800);
  back(); await wait(800); yes('返回键没收起对话', await p.js("coolink.panel.page === 'talk'"));
  back(); await until('没有可收的就离开', () => !adb('shell', 'dumpsys', 'activity', 'activities').match(/ResumedActivity.*coolink/)); launch(); await p.until('!document.hidden', 10_000, '回来');
}));
step('导入形象包', () => withDevice(async (p) => {
  const { id, data } = samplePack();
  await p.js(`(async () => { coolink.open('dress'); await new Promise((r) => setTimeout(r, 800)); const f = document.querySelector('.page.dress input[type=file]'), d = new DataTransfer(); d.items.add(new File([Uint8Array.from(atob('${data}'), (c) => c.charCodeAt(0))], 'a.zip')); f.files = d.files; f.dispatchEvent(new Event('change')); })()`);
  await p.press("document.querySelector('.ask-sheet .primary')", '导入'); await p.until(`coolink.stage.pack.id === '${id}'`, 20_000, '试上导入的形象');
  await p.press("document.querySelector('[data-wear]')", '换上装扮'); await wait(800);
}));
step('关掉重开', async () => {
  await withDevice((p) => p.js("coolink.open('settings'); coolink.change({ user: '小明' })")); await wait(1000);
  adb('shell', 'am', 'force-stop', PACKAGE); launch();
  await withDevice(async (p) => {
    await p.until(UP, 60_000, '重开后自己连上');
    same('称呼', await p.js('coolink.store.get().user'), '小明'); same('导入的形象', await p.js('coolink.stage.pack.id'), samplePack().id);
    yes('重开后没有之前的对话', await p.until("coolink.chat.el.textContent.includes('改成六点半')", 20_000));
    yes('配对存在了网页里', await p.js("localStorage.getItem('coolink.pair') === null"));
    await p.js(`(async () => { const s = coolink.store.get().skin; coolink.wearSkin({ ...s, figure: 'coo' }); await coolink.platform.removePack('${samplePack().id}'); await coolink.stage.listPacks(); })()`);
    await p.until("coolink.stage.pack.id === 'coo'", 15_000, '换回 Coo'); await wait(5000);
  });
});
step('通知', async () => {
  await withDevice(async (p) => {
    const asks = api >= 33 && !await p.js('coolink.platform.allowed.notify');
    await p.js("coolink.talk.clear(); void coolink.change({ notify: true })");
    if (asks) await tapWords(/^(Allow|允许)$/);
    await p.until('coolink.store.get().notify', 15_000, '通知打开');
    home(); await p.until('document.hidden', 10_000, '离开');
    const before = await p.js("coolink.chat.el.textContent.split('设好了').length");
    await p.js("coolink.link.send('晚上七点有事')");
    await until('通知', () => notices().includes('晚上七点要出门'), 40_000);
    shade(); await wait(1500); shot(`${out}/通知.png`); await tapWords('改成六点半');
    await p.until(`coolink.chat.el.textContent.split('设好了').length > ${before}`, 30_000, '从通知里回答以后 Coo 的回话');
    adb('shell', 'cmd', 'statusbar', 'collapse'); launch(); await p.until('!document.hidden', 10_000, '回来'); await wait(1000);
    yes('回来以后通知没收掉', !/NotificationRecord\(.*coolink.* id=1 /.test(notices()));
  });
});
step('页面被系统收走', async () => {
  await withDevice((p) => p.js("window.old = true"));
  for (const line of adb('shell', 'ps', '-A', '-o', 'PID,NAME').split('\n')) if (line.includes('webview') && line.includes('sandboxed')) ask('shell', 'kill', '-9', line.trim().split(/\s+/)[0]);
  await wait(1500);
  await withDevice(async (p) => { await p.until(UP, 60_000, '换新页面后自己连上'); yes('还是原来那一页', !await p.js('window.old')); shot(`${out}/换新页面.png`); });
});
step('应用没了,从通知里回答', async () => {
  await withDevice(async (p) => { home(); await p.until('document.hidden', 10_000, '离开'); await p.js("coolink.link.send('明早闹钟')"); await until('通知', () => /id=1 /.test(notices()) && notices().includes('晚上七点要出门'), 40_000); });
  const before = (await (await fetch(SEEN)).json()).calls;
  adb('shell', 'kill', '-9', adb('shell', 'pidof', PACKAGE)); await wait(2500);
  yes('应用一没,通知也没了', notices().includes('晚上七点要出门'));
  shade(); await wait(1500); await tapWords('不用了');
  await until('电脑收到回答', async () => { const { calls } = await (await fetch(SEEN)).json(); return calls > before && await told('不用了'); }, 60_000);
  adb('shell', 'cmd', 'statusbar', 'collapse'); launch(); await withDevice((p) => p.until(UP, 60_000, '回来后连着'));
});
step('字号', async () => {
  try {
    set('system', 'font_scale', 1.5);
    await withDevice(async (p) => { await p.until("getComputedStyle(document.documentElement).getPropertyValue('--text-scale').trim() === '1.5'", 10_000, '页面跟着变大'); await wait(800); shot(`${out}/大字号.png`); });
  } finally { set('system', 'font_scale', 1); await wait(2000); }
});
step('显示大小', async () => {
  const fits = (dpi) => withDevice((p) => p.until(`devicePixelRatio === ${dpi / 160} && Math.abs(innerWidth * devicePixelRatio - 1080) < 4`, 15_000, `密度 ${dpi} 时页面和屏幕一样宽`));
  try { for (const dpi of [540, 360, 480]) { adb('shell', 'wm', 'density', String(dpi)); await fits(dpi); } } finally { ask('shell', 'wm', 'density', 'reset'); }
  await fits(420);
});
step('权限在系统里改了', async () => {
  await withDevice((p) => p.until(UP, 60_000, '连着'));
  home(); await wait(1000);
  adb('shell', 'appops', 'set', PACKAGE, 'SYSTEM_ALERT_WINDOW', 'allow');
  launch();
  await withDevice(async (p) => {
    await p.until('coolink.platform.allowed.float === true', 10_000, '知道能悬浮了');
  });
  // 收回通知的权限,系统会顺手关掉应用
  if (api >= 33) {
    adb('shell', 'pm', 'revoke', PACKAGE, 'android.permission.POST_NOTIFICATIONS'); await wait(1500); launch();
    await withDevice((p) => p.until(`${UP} && coolink.store.get().notify === false && coolink.platform.allowed.notify === false`, 60_000, '知道通知被关了'));
  }
});
step('悬浮', async () => {
  try {
    await withDevice(async (p) => {
      await p.js("coolink.talk.clear(); coolink.open('talk'); coolink.change({ floating: true })"); await p.until('coolink.store.get().floating', 10_000, '悬浮打开'); await wait(600);
      home(); await p.until("document.body.classList.contains('floating') && !document.hidden", 15_000, 'Coo 留在外面'); await wait(3000); shot(`${out}/悬浮.png`);
      const before = await p.js(EDGES);
      turn(1);
      await p.until('innerWidth > innerHeight', 15_000, '跟着转成横屏'); await wait(1500); shot(`${out}/悬浮横屏.png`);
      const now = await p.js(EDGES);
      yes(`转屏以后让的边还是竖着时的 ${now}`, JSON.stringify(now) !== JSON.stringify(before));
      turn(0); await p.until('innerWidth < innerHeight', 15_000, '转回来');
      launch(); await p.until("!document.body.classList.contains('floating')", 10_000, '回到应用'); await p.js('coolink.change({ floating: false })');
    });
  } finally { turn(0); }
});
step('展开折叠屏', async () => {
  await withDevice(async (p) => {
    try {
      await p.js("coolink.open('chat')"); await p.type("document.getElementById('text')", '写到一半');
      adb('shell', 'wm', 'size', '1080x1212'); adb('shell', 'wm', 'density', '231'); await p.until("document.body.classList.contains('wide')", 15_000, '展开后换成左右两边'); await wait(1500); shot(`${out}/展开.png`);
      yes(`应用没占满内屏,只有 ${await p.js('innerWidth')}`, await p.js('Math.abs(innerWidth * devicePixelRatio - 1080) < 4'));
      same('写到一半的话', await p.js("document.getElementById('text').value"), '写到一半'); same('所在的页', await p.js('coolink.panel.page'), 'chat');
    } finally { ask('shell', 'wm', 'size', 'reset'); ask('shell', 'wm', 'density', 'reset'); }
    await p.until("!document.body.classList.contains('wide')", 15_000, '合上'); await until('合上后页面和屏幕一样宽', () => p.js('Math.abs(innerWidth * devicePixelRatio - 1080) < 4')); same('合上后写到一半的话', await p.js("document.getElementById('text').value"), '写到一半');
    await p.js("(() => { const t = document.getElementById('text'); t.value = ''; t.dispatchEvent(new Event('input')); coolink.open('talk'); })()");
  });
});
step('麦克风', () => withDevice(async (p) => {
  const hears = await p.js('coolink.platform.hears');
  launch(); await p.js("coolink.talk.clear(); coolink.open('talk')"); await p.until(`${UP} && !document.hidden`, 30_000, '连着'); await wait(800); await p.press("document.getElementById('btnTalk')", '话筒');
  if (!hears) { await p.until("document.getElementById('bubble').textContent.includes('语音')", 10_000, '说没有语音识别'); return; }
  await tapWords(/^(While using the app|仅在使用该应用时允许|使用时允许)$/); await wait(1500);
  yes('没在听,也没说为什么', await p.js("coolink.voice.open || !!coolink.talk.open")); await p.js('coolink.voice.listen(false)');
}));
step('没有网', async () => {
  try {
    await withDevice(async (p) => {
      adb('shell', 'svc', 'wifi', 'disable'); adb('shell', 'svc', 'data', 'disable');
      await p.until("coolink.link.state.phase === 'offline'", 60_000, '知道断开了');
      await p.js('coolink.talk.clear(); coolink.home.find()'); await p.until("document.getElementById('bubble').textContent.includes('Wi-Fi')", 20_000, '说手机没连 Wi-Fi'); shot(`${out}/没有网.png`);
      adb('shell', 'svc', 'wifi', 'enable'); adb('shell', 'svc', 'data', 'enable'); await p.until(UP, 60_000, '有网以后自己连回来');
    });
  } finally { adb('shell', 'svc', 'wifi', 'enable'); adb('shell', 'svc', 'data', 'enable'); }
});

/* ---------- 走 ---------- */
ask('root'); adb('wait-for-device');
for (const k of ['window_animation_scale', 'transition_animation_scale']) set('global', k, 0);
set('secure', 'show_ime_with_hard_keyboard', 1); set('system', 'notification_cooldown_enabled', 0); set('system', 'accelerometer_rotation', 0);
ask('uninstall', PACKAGE); adb('install', `${root}dist/coolink.apk`); adb('logcat', '-c'); launch();
const wrong = [], only = process.argv.slice(2);
/** 系统的网页组件太旧时,只看说没说清楚。 */
const web = await withDevice((p) => p.js("Number(/Chrome.(\\d+)/.exec(navigator.userAgent)[1])"));
console.log(`安卓 API ${api},网页组件 ${web}`);
if (web < 111) steps.splice(0, Infinity, ['网页组件太旧', () => withDevice(async (p) => { await p.until("!!document.getElementById('tooOld')", 30_000, '说组件太旧'); shot(`${out}/太旧.png`); })]);
let since = ask('shell', 'date', '+%s.000');
for (const [name, run] of steps) {
  if (only.length && !only.some((o) => name.includes(o))) continue;
  const t = Date.now();
  // 谷歌的服务刚开机时会更新自己,连带关掉正在用网页组件的应用;这不是应用的错,再走一次
  const go = async () => { const from = since; since = ask('shell', 'date', '+%s.000'); if (!ask('shell', 'pidof', PACKAGE)) { launch(); await wait(3000); } try { await run(); } catch (err) { if (!ask('logcat', '-d', '-T', from).match(/Killing \d+:ai\.pal\.coolink.*dying proc/)) throw err; console.log(`  ${name}:系统关掉了应用,再走一次`); launch(); await withDevice((p) => p.until(READY, 60_000)); await run(); } };
  try { await go(); console.log(`✓ ${name} ${((Date.now() - t) / 1000).toFixed(0)} 秒`); } catch (err) { wrong.push(name); console.log(`✗ ${name}:${err.message}`); try { shot(`${out}/错-${name.replace(/[^\w\u4e00-\u9fff]/g, '')}.png`); } catch { /* 连画面也没有 */ } ask('reconnect', 'offline'); await until('模拟器还在', () => adb('get-state') === 'device', 60_000); if (name === '配对') { console.log('没配上对,后面的都不走了'); break; } ask('shell', 'cmd', 'statusbar', 'collapse'); launch(); await wait(1500); }
}
const log = ask('logcat', '-d', '-v', 'time'); writeFileSync(`${out}/logcat.txt`, log);
const bad = log.split('\n').filter((l) => /FATAL EXCEPTION|ANR in ai\.pal|E\/CooLink/.test(l));
if (bad.length) console.log(`记录里的错:\n${[...new Set(bad.map((l) => l.replace(/^\S+ \S+ /, '')))].slice(0, 30).map((l) => `  ${l.slice(0, 300)}`).join('\n')}`);
if (/FATAL EXCEPTION[\s\S]{0,300}ai\.pal\.coolink/.test(log)) wrong.push('应用崩了');
console.log(wrong.length ? `不对:${wrong.join('、')}` : '都对'); process.exit(wrong.length ? 1 : 0);
