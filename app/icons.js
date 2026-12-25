/** The icons of the app: Coopanion's own (/web/ui.js), and those only a phone has, drawn the same way. */
import { ICONS } from '/web/ui.js';

const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icons = {
  ...ICONS, star: ICONS.addLook,
  cross: line('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'), back: line('<path d="M14.5 5.5 8 12l6.5 6.5"/>'), next: line('<path d="M9.5 6l6 6-6 6"/>'), up: line('<path d="m7 14 5-5 5 5"/>'), check: line('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  stop: line('<rect x="7.5" y="7.5" width="9" height="9" rx="1.8" fill="currentColor"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>'), arrow: line('<path stroke-width="2.2" d="M12 19V5.5M6 11.5l6-6 6 6"/>'),
  image: line('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 4.8-4.2 3.2 2.6 3-2.8 4 3.6"/>'),
  camera: line('<path d="M4.5 7.5h3l1.6-2.5h5.8l1.6 2.5h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5Z"/><circle cx="12" cy="13" r="3.6"/>'),
  flip: line('<path d="M4.5 10.5A8 8 0 0 1 19 8.5M19.5 13.5A8 8 0 0 1 5 15.5"/><path d="M19.5 4v4.7h-4.7M4.5 20v-4.7h4.7"/>'),
  undo: line('<path d="M9 14.5 4 9.5l5-5"/><path d="M4 9.5h9.5a6 6 0 0 1 0 12H11"/>'), redo: line('<path d="m15 14.5 5-5-5-5"/><path d="M20 9.5h-9.5a6 6 0 0 0 0 12H13"/>'),
  shuffle: line('<path d="M3 7h2.6c1.3 0 2.5.6 3.2 1.7l4.4 6.6c.7 1.1 1.9 1.7 3.2 1.7H20.5M3 17h2.6c1.3 0 2.5-.6 3.2-1.7l.5-.8M12.7 9.5l.5-.8c.7-1.1 1.9-1.7 3.2-1.7h4.1"/><path d="m17.8 4.2 2.8 2.8-2.8 2.8M17.8 14.2l2.8 2.8-2.8 2.8"/>'),
  desk: line('<rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16.5V20"/>'),
  // the steps, as Coopanion's conversation page draws them; a file and a clock are ours
  activity: line('<path d="M3 12h4l2-7 4 14 2-7h6"/>'),
  walk: line('<path d="M4 16v-2.38C4 11.5 3 10.5 3 8c0-2.72 1.5-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1-3.12 1-5.62 0-2.72-1.5-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4"/>'),
  sparkles: line('<path fill="currentColor" d="M11 3.5 12.7 8.3 17.5 10 12.7 11.7 11 16.5 9.3 11.7 4.5 10 9.3 8.3ZM18 14.5 18.8 16.7 21 17.5 18.8 18.3 18 20.5 17.2 18.3 15 17.5 17.2 16.7Z"/>'),
  sliders: line('<path d="M4 7h10M18 7h2M4 17h3M11 17h9"/><circle cx="16" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  file: line('<path d="M6 3.5h8l4 4v13H6zM13.5 3.5V8H18M9 12.5h6M9 16h6"/>'), clock: line('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  tap: line('<path d="M9.2 12.5V5.8a1.7 1.7 0 0 1 3.4 0v4.9l4.4 1a2 2 0 0 1 1.5 2.3l-.8 4.3a2.6 2.6 0 0 1-2.6 2.2h-3.3a3 3 0 0 1-2.3-1.1l-3.4-4.2a1.5 1.5 0 0 1 2.2-2z"/>'),
};
