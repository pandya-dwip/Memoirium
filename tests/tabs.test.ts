/** M5: restoring is refused while another MEMOIRIUM tab is open. */
import { afterEach, describe, expect, it } from 'vitest';
import { answerOtherTabs, otherTabsOpen } from '@/services/database/tabs';

const channels: BroadcastChannel[] = [];
afterEach(() => channels.splice(0).forEach((c) => c.close()));

describe('other tabs', () => {
  it('does not count this tab, even while it answers roll calls', async () => {
    answerOtherTabs();
    expect(await otherTabsOpen(150)).toBe(false);
  });

  it('notices another tab that answers', async () => {
    const other = new BroadcastChannel('memoirium-tabs');
    channels.push(other);
    other.onmessage = (event: MessageEvent<{ type: string; from: string }>) => {
      if (event.data.type === 'who-is-there') other.postMessage({ type: 'here', from: 'other-tab', to: event.data.from });
    };
    expect(await otherTabsOpen(400)).toBe(true);
  });
});
