/**
 * Where Coo's mind is, and the way to it. The screens know only the calls and events below, so another place for it is
 * another module that answers them:
 *
 * - `link.js`: on a computer, over Cortico Link. The only one there is.
 * - `mock.js`: a script, for the preview; `?mock=alone` plays one that needs no computer.
 *
 * `lives` is 'computer' or 'phone'. On the phone there is nothing to find, pair with or lose, and no screens for it.
 *
 * Both kinds: `state` {phase: 'offline' | 'connecting' | 'connected', computer}, `paired` (set up and ready to start),
 * `start`, `send`, `answer`, `touch`, `figure`, `presence`, `pause`, `change`, `refresh`, `history`, `news`.
 * Events, by `on(type, fn)`: `state`, `say`, `ask`, `act`, `status`, `doing` (the steps so far), `activity` (those steps,
 * over), `settings`, `paused`, `problem`.
 * With a computer also: `canScan`, `scan`, `look`, `pair`, `pairBy`, `connect`, `disconnect`; events `pair`, `unpaired`.
 */
import { openPairing } from './keep.js';

export async function openSource({ platform, phone }) {
  const { createLink } = await import('./link.js');
  return createLink({ phone, platform, keep: await openPairing(platform) });
}
