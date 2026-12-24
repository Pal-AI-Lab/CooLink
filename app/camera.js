/**
 * The camera in the page, over everything else: to take a picture (`takePhoto`), or to read the pairing code on the
 * computer's screen (`scanCode`; Coopanion shows it under 「其他设备」):
 * `cortico-link://<host>:<port>?core=<id>&code=<pairing code>&also=<host>:<port>,…`.
 *
 * Both give `{ denied: true }` without a camera, and null when the person closes it or it is taken away: by leaving the
 * app, or by another one that wants it.
 */
import { button, make } from './dom.js';
import { modal } from './focus.js';
import { icons } from './icons.js';
import { T as S } from './text.js';

/** The long side asked for: a picture to send, which photo.js makes smaller; a code to read; and how large and how often that is looked at. */
const PHOTO = 2560, CODE = 1280, LOOK = 640, LOOK_MS = 150;
export const hasCamera = !!navigator.mediaDevices?.getUserMedia;

let open = false;
/** `fill({ el, video, done, turn })` puts what else there is over the picture; `turn()` changes to the other camera, false while it does. */
async function camera({ cls = '', width }, fill) {
  // a second press while the system still asks whether it may
  if (open || !hasCamera) return open ? null : { denied: true };
  open = true;
  let stream = null, facing = 'environment', turning = false, away = null, finish;
  const over = new Promise((resolve) => { finish = resolve; }), video = make('video', { playsInline: true, muted: true });
  const stop = () => { for (const t of stream?.getTracks() ?? []) t.stop(); };
  const start = async (which) => {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: which, width: { ideal: width } } });
    stream.getVideoTracks()[0].addEventListener('ended', () => finish(null));
    facing = which; video.srcObject = stream; video.classList.toggle('mirror', which === 'user');
    void video.play().catch(() => {});
  };
  async function turn() {
    if (turning) return;
    turning = true;
    const was = facing;
    // a phone opens one camera at a time
    stop();
    try { await start(was === 'user' ? 'environment' : 'user'); } catch { await start(was).catch(() => finish({ denied: true })); }
    if (!away) stop();
    turning = false;
  }
  const hidden = () => { if (document.hidden) finish(null); };
  try {
    try { await start(facing); } catch (err) { console.warn(err); return { denied: true }; }
    if (document.hidden) return null;
    const el = make('div', { className: `camera ${cls}`, tabIndex: -1 }, video, button({ className: 'p-back', label: S.close, innerHTML: icons.cross }, () => finish(null)));
    document.addEventListener('visibilitychange', hidden);
    away = modal(el);
    fill({ el, video, turn, done: (v) => { if (!turning) finish(v); } });
    return await over;
  } finally { document.removeEventListener('visibilitychange', hidden); stop(); away?.(); away = null; open = false; }
}

/** The picture, as a File. */
export const takePhoto = () => camera({ cls: 'photo', width: PHOTO }, ({ el, video, done, turn }) => {
  const flip = button({ className: 'p-back flip', label: S.flip, innerHTML: icons.flip, hidden: true }, turn);
  el.append(flip, button({ className: 'shutter', label: S.shoot }, () => {
    if (!video.videoWidth) return;
    const c = make('canvas', { width: video.videoWidth, height: video.videoHeight });
    c.getContext('2d').drawImage(video, 0, 0);
    c.toBlob((b) => done(b && new File([b], 'photo.jpg', { type: 'image/jpeg' })), 'image/jpeg', .92);
  }));
  // looking them up can take a second; the camera does not wait for it
  void navigator.mediaDevices.enumerateDevices().then((all) => { flip.hidden = all.filter((d) => d.kind === 'videoinput').length < 2; }).catch(() => {});
});

function codeIn(text) {
  if (!text.startsWith('cortico-link://')) return null;
  // older WebViews do not take apart the address of a scheme they do not know
  const u = new URL(text.replace(/^cortico-link:/, 'http:')), of = (k) => u.searchParams.get(k) ?? '';
  return of('core') && of('code') ? { core: of('core'), code: of('code'), addresses: [u.host, ...of('also').split(',').filter(Boolean)] } : null;
}
/** The code, as `{ core, code, addresses }`. */
export async function scanCode() {
  const { default: jsQR } = await import('/gen/qr.js');
  return camera({ width: CODE }, ({ el, video, done }) => {
    const note = make('p', { textContent: S.scanHint }), canvas = make('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
    el.append(note);
    const timer = setInterval(() => {
      if (!el.isConnected) { clearInterval(timer); return; }
      const { videoWidth: w, videoHeight: h } = video, k = Math.min(1, LOOK / Math.max(w, h));
      if (!w) return;
      canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
      const { data } = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) ?? {};
      if (!data) return;
      const got = codeIn(data);
      if (got) done(got); else note.textContent = S.scanOther;
    }, LOOK_MS);
  });
}
