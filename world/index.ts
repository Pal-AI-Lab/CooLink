/** What the app's page takes from here, bundled by scripts/sync-link.mjs into gen/link.js. */
export { runLinkBody } from 'cortico/link/body.ts';
export { webSocketLink } from 'cortico/link/transport-ws.ts';
export { LINK_PATH, LINK_PORT, LINK_VERSION } from 'cortico/link/protocol.ts';
export { coolinkDefinition } from './world.ts';
export { conversation } from './conversation.ts';
import zh from './ENV_PROMPT.md';
import en from './ENV_PROMPT.en.md';
export const PROMPTS: Record<string, string> = { 'ENV_PROMPT.md': zh, 'ENV_PROMPT.en.md': en };
