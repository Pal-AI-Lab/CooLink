/** The bar the person writes in, the pictures that go along, and what happens to a line once it is said. */
import { icons } from './icons.js';
import { readPhoto } from './photo.js';
import { sheet } from './sheet.js';
import { esc } from './talk.js';
import { T as S } from './text.js';

const PICTURES = 4;
const $ = (s) => document.querySelector(s);

/** `lost()`: something was said and there is no computer to hear it. `fitted()`: the bar was drawn anew. */
export function createComposer({ link, panel, stage, talk, chat, sfx, store, lost, fitted }) {
  const text = $('#text'), box = $('#thumbs'), file = $('#imageFile');
  /** `{ file, url }` of each picture for the next message. `reading`: how many are still being made ready. */
  let pictures = [], reading = 0, asked = false, asking = false;

  /** The person's line over Coo's head; the conversation page shows it itself. */
  function said(t, { mic = false, note = '' } = {}) {
    if (panel.chatting) return;
    talk.said(`${mic ? `<span class="said-mark">${icons.mic}</span>` : ''}<span class="b-text">${esc(t)}</span>${note ? `<span class="b-hint">${note}</span>` : ''}`);
  }
  function deliver(t, { via = 'chat', images = [] } = {}) {
    chat.add({ kind: 'user', ts: Date.now(), text: t, via, images: images.map((p) => p.url) });
    // while Coo is paused Core keeps what is said and hands it over on resuming
    said(t || S.images(images.length), { mic: via === 'voice', note: store.get().paused ? S.heldBack : '' });
    void Promise.all(images.map(async (p) => ({ bytes: new Uint8Array(await p.file.arrayBuffer()), mime: p.file.type, name: p.file.name }))).then((files) => link.send(t, { via, images: files }));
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
    if (asking && t && !pictures.length) { talk.answer(t); text.value = ''; fit(); text.blur(); return; }
    if (!send(t, { images: pictures })) return;
    text.value = ''; pictures = []; drawPictures(); fit(); sfx.play('pop', 'ui');
  }
  const typed = () => !!text.value.trim() || pictures.length + reading > 0;
  function placeholder() { text.placeholder = S.placeholder; }
  /** As high as what is written. Not there to be measured on another page or while it listens: it is once it shows again. */
  function fit() { text.style.height = ''; if (text.offsetParent) text.style.height = `${text.scrollHeight}px`; fitted(); }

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
    box.innerHTML = pictures.map((p, i) => `<span><img src="${p.url}" alt="${S.picture}"><button type="button" data-i="${i}" aria-label="${S.removeImage}">${icons.cross}</button></span>`).join('') + '<span class="c-wait"><i class="spin"></i></span>'.repeat(reading);
    for (const b of box.querySelectorAll('button')) b.addEventListener('click', () => { URL.revokeObjectURL(pictures.splice(Number(b.dataset.i), 1)[0].url); drawPictures(); fit(); });
  }

  text.addEventListener('input', fit);
  addEventListener('resize', fit); // the window, or how large the phone writes (choices.js)
  // a new width breaks the lines anew: the window's, or none before because it was not on the screen
  // the bar round the words is the field too
  $('.c-field').addEventListener('click', (e) => { if (!e.target.closest('button, .c-listen')) text.focus(); });
  let wide = 0;
  new ResizeObserver(() => { if (text.offsetWidth === wide) return; wide = text.offsetWidth; fit(); }).observe(text);
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  $('#composer').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('#btnImage').innerHTML = icons.image; $('#btnImage').setAttribute('aria-label', S.addImage);
  $('#btnImage').addEventListener('click', () => file.click());
  file.addEventListener('change', () => { const files = [...file.files]; file.value = ''; void pick(files); });

  return {
    said, deliver, send, submit, typed, fit, placeholder, pick,
    /** Coo's question is open to an answer in the person's own words. */
    setAsking(on) { asking = on; },
    blur: () => text.blur(),
    get focused() { return document.activeElement === text; },
  };
}
