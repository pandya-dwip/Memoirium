/**
 * Other MEMOIRIUM tabs. A tab keeps unsaved writing in memory and saves it a moment later, so a
 * second tab left open during a restore could write its old pages over the restored diary.
 * Restoring is therefore refused while another tab answers.
 *
 * A BroadcastChannel also delivers to other channel objects in the same tab, so every message
 * carries this tab's id and a tab never answers itself.
 */

const CHANNEL = 'memoirium-tabs';
const TAB_ID = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Math.random());
let listening: BroadcastChannel | null = null;

type RollCall = { type: 'who-is-there'; from: string } | { type: 'here'; from: string; to: string };

/** Answers other tabs' roll call. Called once at startup. */
export function answerOtherTabs(): void {
  if (listening || typeof BroadcastChannel === 'undefined') return;
  listening = new BroadcastChannel(CHANNEL);
  listening.onmessage = (event: MessageEvent<RollCall>) => {
    if (event.data?.type === 'who-is-there' && event.data.from !== TAB_ID) {
      listening?.postMessage({ type: 'here', from: TAB_ID, to: event.data.from } satisfies RollCall);
    }
  };
}

/** True if another tab of MEMOIRIUM (same browser profile and address) answers within `waitMs`. */
export async function otherTabsOpen(waitMs = 400): Promise<boolean> {
  if (typeof BroadcastChannel === 'undefined') return false;
  const channel = new BroadcastChannel(CHANNEL);
  try {
    return await new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), waitMs);
      channel.onmessage = (event: MessageEvent<RollCall>) => {
        if (event.data?.type === 'here' && event.data.to === TAB_ID && event.data.from !== TAB_ID) {
          clearTimeout(timer);
          resolve(true);
        }
      };
      channel.postMessage({ type: 'who-is-there', from: TAB_ID } satisfies RollCall);
    });
  } finally {
    channel.close();
  }
}
