/** The little that every screen's code needs to make its nodes and write its dates. */
import { icons } from './icons.js';
import { T as S } from './text.js';

export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
/** `props` with `label`: what it is called where it shows no words. */
export function button({ label, ...props }, go) {
  const b = make('button', { type: 'button', ...props });
  if (label) b.setAttribute('aria-label', label);
  if (go) b.addEventListener('click', go);
  return b;
}
/** The top of a page: its name, what else stands there, and the cross that puts it away. */
export const head = (name, close, ...more) => make('header', { className: 'p-head' }, make('h2', { textContent: name }), ...more, button({ className: 'p-close', label: S.close, innerHTML: icons.cross }, close));

export const clock = (ts) => { const d = new Date(ts); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** 「昨天」, a date before that, and nothing for today. */
export function day(ts) {
  const d = new Date(ts), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? '' : days === 1 ? S.yesterday : S.monthDay(d.getMonth() + 1, d.getDate());
}
