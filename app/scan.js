/**
 * Reads the pairing code on the computer's screen with the camera (Coopanion shows it under 「其他设备」):
 * `cortico-link://<host>:<port>?core=<id>&code=<pairing code>&also=<host>:<port>,…`.
 */
import { T as S } from './text.js';

const LOOK_MS = 150, SIDE = 640;
export const canScan = !!navigator.mediaDevices?.getUserMedia;

function read(text) {
  if (!text.startsWith('cortico-link://')) return null;
  // older WebViews do not take apart the address of a scheme they do not know
  const u = new URL(text.replace(/^cortico-link:/, 'http:')), of = (k) => u.searchParams.get(k) ?? '';
  return of('core') && of('code') ? { core: of('core'), code: of('code'), addresses: [u.host, ...of('also').split(',').filter(Boolean)] } : null;
}

/** `{ core, code, addresses }`, `{ denied: true }` without the camera, or null when the person closes it. */
export async function scan(icons) {
  const { default: jsQR } = await import('/gen/qr.js');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch (err) { console.warn(err); return { denied: true }; }
  const el = document.createElement('div');
  el.className = 'camera';
  el.innerHTML = `<video playsinline muted></video><button class="p-back" type="button" aria-label="${S.close}">${icons.cross}</button><p>${S.scanHint}</p>`;
  const video = el.firstChild, note = el.lastChild, canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
  document.body.append(el);
  video.srcObject = stream;
  void video.play();
  try {
    return await new Promise((resolve) => {
      el.querySelector('.p-back').addEventListener('click', () => resolve(null));
      // leaving the app takes the camera away
      document.addEventListener('visibilitychange', () => resolve(null), { once: true });
      const timer = setInterval(() => {
        if (!el.isConnected) { clearInterval(timer); return; }
        const { videoWidth: w, videoHeight: h } = video, k = Math.min(1, SIDE / Math.max(w, h));
        if (!w) return;
        canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
        g.drawImage(video, 0, 0, canvas.width, canvas.height);
        const { data } = jsQR(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height) ?? {};
        if (!data) return;
        const got = read(data);
        if (got) resolve(got); else note.textContent = S.scanOther;
      }, LOOK_MS);
    });
  } finally { for (const t of stream.getTracks()) t.stop(); el.remove(); }
}
