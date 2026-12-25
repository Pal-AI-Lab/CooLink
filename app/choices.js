/** What the person chose, put into effect: how Coo and the app look, and what each setting does the moment it is changed. */
import { normalizeSkin, skinCss } from '/web/coo/coo.js';
import { accentColors, bubbleCss } from '/web/stage.js';
import { sheet } from './sheet.js';
import { T as S } from './text.js';

/** Dressing told to Coo once the person has stopped trying things on. */
const DRESSED_MS = 4000;
/** The phone's text size as far as the screens go along with it, and the largest the words over Coo's head get with the app's own size on top. */
const TEXT = [.85, 2], BUBBLE_MOST = 2.2;

/** `redraw()`: a setting changed under the settings page. `allowFloat()`: the way to the system's yes (over.js). */
export function createChoices({ store, stage, talk, sfx, link, platform, buzz, redraw, paused, failed, allowFloat }) {
  const saved = store.get(), root = document.documentElement;
  const styles = ['skin', 'accent', 'bubble'].map(() => document.head.appendChild(document.createElement('style')));
  let dressTimer = 0, textScale = 1;
  /** What Coo shows on the dressing page without wearing it, or null. */
  let trying = null;

  /** How large the phone writes. The app's own size is for what Coo says, and comes on top. */
  function sizeText(scale = textScale) {
    textScale = Math.max(TEXT[0], Math.min(TEXT[1], scale || 1));
    root.style.setProperty('--text-scale', textScale);
    root.style.setProperty('--bubble-font', Math.min(BUBBLE_MOST, 1.06 * saved.font * textScale).toFixed(3));
    dispatchEvent(new Event('resize'));
  }
  platform.on('textScale', sizeText);

  function paintLook() {
    const s = trying ?? saved.skin, pack = stage.pack, a = accentColors(pack, s);
    styles[0].textContent = skinCss(normalizeSkin(s));
    styles[1].textContent = a ? `html:root{--skin-eye:${a.light}}html:root[data-theme="dark"]{--skin-eye:${a.dark}}` : '';
    styles[2].textContent = bubbleCss(pack, s);
  }
  function wearSkin(s) {
    const dressed = s.figure === saved.skin.figure;
    trying = null;
    store.set({ skin: s, schemes: { ...saved.schemes, [s.figure]: s.scheme } });
    paintLook();
    void stage.wear(s).then(paintLook);
    if (dressed) { clearTimeout(dressTimer); dressTimer = setTimeout(() => link.figure(false), DRESSED_MS); }
  }
  function tryOn(s) { trying = s; paintLook(); void stage.wear(s ?? saved.skin).then(paintLook); }
  function apply(p) {
    store.set(p);
    if (p.theme) { platform.bars(p.theme === 'dark'); root.dataset.theme = p.theme; stage.set({ theme: p.theme }); }
    if ('sound' in p) sfx.set(p.sound);
    if (p.roam) stage.set({ roam: p.roam });
    if (p.font) sizeText();
    if ('paused' in p) { stage.set({ still: p.paused }); paused(); redraw(); }
  }
  /** Coo stays connected after the person leaves only where it may tell them something. */
  function stay() { platform.stay((saved.notify || saved.floating) && link.paired, link.state.computer?.name); platform.float(saved.floating); }
  async function allowNotify() {
    const ok = await platform.allowNotify();
    apply({ notify: ok }); stay(); redraw();
    if (!ok) sheet({ title: S.notify, text: S.notifyDenied, ok: S.floatGo, go: () => { asking = true; platform.settings(); } });
  }
  /** The person went from here to the system's settings to allow the notifications. */
  let asking = false;
  /** What the system allows, as the person comes back: a switch whose yes was taken away goes off. */
  function allowed(now) {
    platform.allowed = now;
    const p = { ...(saved.notify && !now.notify ? { notify: false } : asking && now.notify ? { notify: true } : {}), ...(saved.floating && !now.float ? { floating: false } : {}) };
    asking = false;
    if (Object.keys(p).length) { apply(p); stay(); redraw(); }
  }
  platform.on('allowed', allowed);
  /** A setting the person just changed: applied, and shown by Coo at once. */
  function change(p) {
    if (p.notify) { void allowNotify(); return; }
    if (p.floating) { void allowFloat(); return; }
    if ('paused' in p) void link.pause(p.paused).catch(failed);
    if ('user' in p || 'wake' in p || 'cua' in p) void link.change(p).catch(failed);
    apply(p);
    if ('notify' in p || 'floating' in p) stay();
    if (p.roam) {
      stage.hush();
      if (p.roam === 'off') stage.do('nod');
      else if (p.roam === 'calm') stage.walk(.38);
      else { stage.walk(.8, true); setTimeout(() => { if (saved.roam === 'free') stage.walk(.25, true); }, 1500); }
    }
    if (p.font && !talk.open?.sample) talk.say([{ text: S.fontSample }], null, true);
    if (p.sound || p.vibrate) stage.do('happy');
    if (p.vibrate) buzz(20);
  }
  return { apply, change, stay, wearSkin, tryOn, paintLook, sizeText, allowed };
}
