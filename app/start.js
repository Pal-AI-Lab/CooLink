/* Starts the app where the system's web view can show it. Phones without Google Play may have one that is years old: below
   89 nothing would run and the screen stay white, below 111 most colours are missing. So this file is written for old ones. */
(function () {
  if (window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red, blue)')) {
    var s = document.createElement('script');
    s.type = 'module'; s.src = '/app/main.js';
    document.body.appendChild(s);
    return;
  }
  var has = /Chrome\/(\d+)/.exec(navigator.userAgent), p = document.createElement('div');
  p.id = 'tooOld';
  p.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:999;display:flex;flex-direction:column;justify-content:center;padding:32px;background:#fff;color:#1b1724;font:16px/1.7 sans-serif';
  p.innerHTML = '<b style="font-size:20px">这部手机的网页组件太旧了</b><p style="margin:12px 0 0">' + (has
    ? 'CooLink 需要 111 或更新的「Android System WebView」，现在是 ' + has[1] + '。在应用商店里搜索它并更新；搜不到时，更新手机系统。'
    : '更新手机系统后就能用了。') + '</p><p style="margin:12px 0 0">更新后，把 CooLink 从最近任务里划掉，再重新打开。</p>';
  document.body.appendChild(p);
})();
