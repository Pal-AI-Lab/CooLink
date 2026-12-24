/** The icons of the app: Coopanion's own (/web/ui.js), and those only a phone has, drawn the same way. */
import { ICONS } from '/web/ui.js';

const line = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icons = {
  ...ICONS, star: ICONS.addLook,
  cross: line('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'), back: line('<path d="M14.5 5.5 8 12l6.5 6.5"/>'), next: line('<path d="M9.5 6l6 6-6 6"/>'), up: line('<path d="m7 14 5-5 5 5"/>'), check: line('<path d="m5 12.5 4.5 4.5L19 7.500"/>'),
  stop: line('<rect x="7.5" y="7.5" width="9" height="9" rx="1.8" fill="currentColor"/>'),
  image: line('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 4.8-4.2 3.2 2.6 3-2.8 4 3.6"/>'),
  desk: line('<rect x="3.5" y="5" width="17" height="11.5" rx="2"/><path d="M9 20h6M12 16.5V20"/>'),
  tap: line('<path d="M9.2 12.5V5.8a1.7 1.7 0 0 1 3.4 0v4.9l4.4 1a2 2 0 0 1 1.5 2.3l-.8 4.3a2.6 2.6 0 0 1-2.6 2.2h-3.3a3 3 0 0 1-2.3-1.1l-3.4-4.200a1.500 1.500 0 0 1 2.200-2z"/>'),
};
