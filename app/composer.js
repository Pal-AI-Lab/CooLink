/** The bar the person writes in, the pictures that go along, and what happens to a line once it is said. */
import { cssMs, growFrom } from '/web/motion-frames.js';
import { createMenu } from './attach.js';
import { takePhoto } from './camera.js';
import { $, esc } from './dom.js';
import { tier } from './edges.js';
import { icons } from './icons.js';
import { readPhoto } from './photo.js';
import { sheet } from './sheet.js';
import { T as S } from './text.js';

const PICTURES = 4;

/**
 * One bar with everything in it: the plus on the left, the microphone on the right and, once something is written, the
 * way to send it. Text past one row takes the whole width and the buttons get a row of their own under it, as Coopanion's
 * typing box does (pet-app.js); it stays so until the text is gone, so the bar does not swing to and fro at the edge.
 *
 * `lost()`: something was said and there is no computer to hear it. `fitted()`: the bar was drawn anew. `sent()`: what
 * was written has gone.
 */
export function createComposer({ link, panel, stage, talk, chat, sfx, store, lost, fitted, sent }) {
  const text = $('#text'), field = $('.c-field'), box = $('#thumbs'), file = $('#imageFile');
  /** `{ file, url }` of each picture for the next message. `reading`: how many are still being made ready. */
  let pictures = [], reading = 0, asked = false, asking = false;
  /** The line before is on its way: one with pictures takes longer to get ready, and is not overtaken. */
  let sending = Promise.resolve();

  /** The person's line over Coo's head; the conversation page shows it itself. */
  function said(t, { mic = false, note = '' } = {}) {
    if (panel.chatting) return;
    talk.said(`${mic ? `<span class="said-mark">${icons.mic}</span>` : ''}<span class="b-text">${esc(t)}</span>${note ? `<span class="b-hint">${note}</span>` : ''}`);
  }
  function deliver(t, { via = 'chat', images = [] } = {}) {
    chat.add({ kind: 'user', ts: Date.now(), text: t, via, images: images.map((p) => p.url) });
    // while Coo is paused Core keeps what is said and hands it over on resuming
    said(t || S.images(images.length), { mic: via === 'voice', note: store.get().paused ? S.heldBack : '' });
    const files = Promise.all(images.map(async (p) => ({ bytes: new Uint8Array(await p.file.arrayBuffer()), mime: p.file.type, name: p.file.name })));
    sending = sending.then(async () => link.send(t, { via, images: await files })).catch(console.error);
  }
  /** False when there is no computer to hear it: Coo says so, and what was said stays in the bar. */
  function send(t, o) {
    if (link.state.phase !== 'connected') {
      if (t && !text.value) { text.value = t; fit(); }
      lost();
      return false;
    }
    if (talk.open?.kind === 'say') talk.clear();
    if (stage.layout?.mode === 'sleep') stage.do('stand');
    deliver(t, o);
    return true;
  }
  function submit() {
    // sent as soon as the pictures are ready
    if (reading) { asked = true; return; }
    const t = text.value.trim();
    if (!t && !pictures.length) return;
    if (asking && t && !pictures.length) { talk.answer(t); text.value = ''; fit(); text.blur(); sent(); return; }
    if (!send(t, { images: pictures })) return;
    text.value = ''; pictures = []; drawPictures(); fit(); sent(); sfx.play('pop', 'ui');
  }
  const typed = () => !!text.value.trim() || pictures.length + reading > 0;
  /** What was said to the phone while something is being written goes after it. */
  function write(t) { text.value += /[\w,.!?]$/.test(text.value) && /^\w/.test(t) ? ` ${t}` : t; fit(); text.scrollTop = text.scrollHeight; }

  /** The bar on its way to a new height, and the height it last had. */
  let growing = null, high = 0;
  /**
   * As high as what is written, and there over --motion-slow. Not there to be measured on another page or while it
   * listens: it is once it shows again. `anew`: the width is another one, so whether one row is enough is too.
   */
  function fit(anew = false) {
    const was = growing ? field.offsetHeight : high;
    growing?.cancel();
    field.classList.toggle('typed', typed());
    if (!text.value || anew) field.classList.remove('tall');
    text.style.height = '';
    if (text.offsetParent) {
      // a low window has no room for a row of buttons
      if (text.value && !tier.short && text.scrollHeight > parseFloat(getComputedStyle(text).lineHeight) * 1.5) field.classList.add('tall');
      text.style.height = `${text.scrollHeight}px`;
    }
    ends(); fitted();
    high = field.offsetHeight;
    if (anew || !was || !high || was === high) return;
    const ms = cssMs(document.documentElement, '--motion-slow', 280);
    const mine = growing = growFrom(field, { h: was }, { duration: ms, easing: 'cubic-bezier(.2,.7,.3,1)' }) ?? null;
    panel.follow(ms + 80); stage.smooth(ms + 80);
    if (!mine) return;
    field.classList.add('growing');
    const over = () => { if (growing === mine) { growing = null; field.classList.remove('growing'); } };
    mine.finished.then(over, over);
  }
  /** Text fades at an end past which there is more of it. */
  function ends() { text.classList.toggle('above', text.scrollTop > 2); text.classList.toggle('below', text.scrollTop + text.clientHeight < text.scrollHeight - 2); }

  async function pick(files) {
    const some = files.slice(0, Math.max(0, PICTURES - pictures.length - reading));
    if (!some.length) return;
    reading += some.length; drawPictures(); fit();
    let failed = 0;
    // one after another: a phone's camera makes pictures of a hundred megabytes unpacked
    for (const f of some) {
      try { pictures.push(await readPhoto(f)); } catch (err) { console.warn(err); failed++; }
      reading--; drawPictures(); fit();
    }
    if (failed) { asked = false; sheet({ title: S.pictureFailed, text: S.pictureFailedText(failed) }); }
    if (asked && !reading) { asked = false; submit(); }
  }
  function drawPictures() {
    box.hidden = !pictures.length && !reading;
    $('#btnImage').disabled = pictures.length + reading >= PICTURES;
    box.innerHTML = pictures.map((p, i) => `<span><img src="${p.url}" alt="${S.picture}"><button type="button" data-i="${i}" aria-label="${S.removeImage}">${icons.cross}</button></span>`).join('') + '<span class="c-wait"><i class="spin"></i></span>'.repeat(reading);
    for (const b of box.querySelectorAll('button')) b.addEventListener('click', () => { URL.revokeObjectURL(pictures.splice(Number(b.dataset.i), 1)[0].url); drawPictures(); fit(); });
  }

  text.placeholder = S.placeholder;
  // half written when the system did away with the app
  text.value = store.get().draft;
  const keep = () => { if (text.value !== store.get().draft) store.set({ draft: text.value }); };
  document.addEventListener('visibilitychange', keep); addEventListener('pagehide', keep);
  text.addEventListener('input', () => fit());
  // a picture from the keyboard or the clipboard
  text.addEventListener('paste', (e) => {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
    if (files.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); void pick(files); }
  });
  text.addEventListener('scroll', ends, { passive: true });
  addEventListener('resize', () => fit(true)); // the window, or how large the phone writes (choices.js)
  // the bar round the words is the field too, and its buttons leave the keyboard where it is
  field.addEventListener('click', (e) => { if (!e.target.closest('button, .c-listen')) text.focus(); });
  field.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  // a new width breaks the lines anew: the window's, or none before because it was not on the screen
  let wide = 0;
  new ResizeObserver(() => { if (field.offsetWidth === wide) return; wide = field.offsetWidth; fit(true); }).observe(field);
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  $('#composer').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('#btnSend').innerHTML = icons.arrow; $('#btnSend').setAttribute('aria-label', S.send);
  $('#btnImage').innerHTML = icons.plus; $('#btnImage').setAttribute('aria-label', S.addImage);
  const menu = createMenu({ button: $('#btnImage'), under: field, list: () => [[icons.camera, S.takePhoto, () => void shoot()], [icons.image, S.fromAlbum, () => file.click()]] });
  async function shoot() {
    const got = await takePhoto();
    if (got?.denied) sheet({ title: S.noCamera, text: S.noCameraText }); else if (got) await pick([got]);
  }
  file.addEventListener('change', () => { const files = [...file.files]; file.value = ''; void pick(files); });

  return {
    said, deliver, send, typed, write, fit, pick,
    /** Coo's question is open to an answer in the person's own words. */
    setAsking(on) { asking = on; },
    /** Puts away what the plus brought out; false when nothing was. */
    shut: () => menu.close(),
    blur: () => text.blur(),
    get focused() { return document.activeElement === text; },
  };
}
