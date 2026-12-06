import { describe, expect, it } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import {
  createSupportRequest,
  fetchEnvironment,
  fetchSessions,
} from '../src/features/account/account-api';
import {
  fetchNotifications,
  fetchUnreadTotal,
} from '../src/features/notifications/notifications-api';

// Skipped unless a Prism mock runs: ACCOUNT_SMOKE_URL=http://127.0.0.1:4027
const url = process.env['ACCOUNT_SMOKE_URL'];
describe.skipIf(!url)('account smoke against Prism', () => {
  const client = createWasslaClient({ baseUrl: url ?? '', accessToken: 'x' });
  it('reads the documented examples', async () => {
    const out = {
      env: await fetchEnvironment(client),
      sessions: await fetchSessions(client, 'en'),
      list: await fetchNotifications(client, 'en', { unread: false }),
      unread: await fetchUnreadTotal(client, 'en'),
      support: await createSupportRequest(
        client,
        'en',
        { topic: 'OTHER', message: 'hi', contact: null },
        'smoke-key-0001',
      ),
    };
    console.log(JSON.stringify(out));
    expect(out.env.ok && out.sessions.ok && out.list.ok && out.support.ok).toBe(true);
    expect(out.unread).toBeTypeOf('number');
  });
});
