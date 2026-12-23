/**
 * The conversation with Coo as the phone shows it, read from Core's events: what was said on the phone and what was said
 * to the desktop pet, in the order it happened. This World's events carry the desktop pet's `meta` (world.ts), so
 * Coopanion's own reader (chat.ts) reads both.
 */
import type { EventEnvelope } from 'cortico/core/types.ts';
import { chatHistory, type ChatItem } from 'coopanion/chat.ts';
import { COOLINK_ID } from './world.ts';

const WORLDS = [COOLINK_ID, 'desktop-pet'];

export interface Line { cursor: number; ts: number; from: 'phone' | 'desk'; item: ChatItem }

export function conversation(events: readonly EventEnvelope[]): Line[] {
  const mine = events.filter((e) => WORLDS.some((w) => e.type.startsWith(`${w}.`)));
  const from = new Map(mine.map((e) => [e.cursor, e.type.startsWith(`${COOLINK_ID}.`) ? 'phone' as const : 'desk' as const]));
  return chatHistory(mine.map((e) => ({ ...e, type: e.type.replace(/^[^.]+/, 'desktop-pet') })))
    .map((item) => ({ cursor: item.cursor, ts: Date.parse(item.ts), from: from.get(item.cursor) ?? 'desk', item }));
}
