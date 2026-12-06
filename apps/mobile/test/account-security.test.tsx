import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SecurityScreen } from '../src/features/account/SecurityScreen';
import { json, mount, problem, requests, type Lang } from './account-harness';

afterEach(cleanup);

const CURRENT = {
  id: '018f1a00-0000-7000-8000-000000000881',
  device_label: 'Pixel 8',
  platform: 'android',
  last_active_at: '2026-12-05T19:40:00Z',
  created_at: '2026-12-05T19:40:00Z',
  current: true,
};
const OTHER = {
  id: '018f1a00-0000-7000-8000-000000000882',
  device_label: 'iPhone de Sami',
  platform: 'ios',
  last_active_at: '2026-12-04T10:00:00Z',
  created_at: '2026-12-01T10:00:00Z',
  current: false,
};
const THIRD = { ...OTHER, id: '018f1a00-0000-7000-8000-000000000883', device_label: 'Laptop' };

function api(options: {
  sessions?: () => Response;
  revoke?: (id: string) => Response;
  logout?: () => Response;
}) {
  return vi.fn(async (input: Request) => {
    const url = new URL(input.url);
    if (url.pathname === '/v1/auth/logout') {
      return (options.logout ?? (() => new Response(null, { status: 204 })))();
    }
    if (input.method === 'DELETE') {
      const id = url.pathname.split('/')[3] ?? '';
      return (options.revoke ?? (() => json({ items: [CURRENT] })))(id);
    }
    return (options.sessions ?? (() => json({ items: [CURRENT, OTHER] })))();
  });
}

function show(fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en', appLock?: object) {
  return mount(
    fetchMock,
    <SecurityScreen {...(appLock ? { appLock: appLock as never } : {})} />,
    lang,
  );
}

async function loaded(fetchMock: ReturnType<typeof vi.fn>, lang: Lang = 'en') {
  const view = show(fetchMock, lang);
  await waitFor(() => expect(screen.getByTestId(`session-${CURRENT.id}`)).toBeTruthy());
  return view;
}

describe('SecurityScreen', () => {
  it('lists the devices, marks this one and offers removal only for the others', async () => {
    await loaded(api({}));
    expect(screen.getByTestId(`current-${CURRENT.id}`).textContent).toContain('This device');
    expect(screen.getByTestId(`session-${CURRENT.id}`).textContent).toContain('Android phone');
    expect(screen.getByTestId(`session-${OTHER.id}`).textContent).toContain('iPhone de Sami');
    expect(screen.queryByTestId(`remove-${CURRENT.id}`)).toBeNull();
    expect(screen.getByTestId(`remove-${OTHER.id}`)).toBeTruthy();
  });

  it('explains app lock as unavailable and keeps the switch off', async () => {
    await loaded(api({}));
    const toggle = screen.getByTestId('toggle-app-lock');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(toggle.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('app-lock-unavailable').textContent).toContain('not available');
  });

  it('turns app lock on when the device can do it', async () => {
    const onChange = vi.fn();
    show(api({}), 'en', { available: true, enabled: false, onChange });
    await waitFor(() => expect(screen.getByTestId('toggle-app-lock')).toBeTruthy());
    expect(screen.queryByTestId('app-lock-unavailable')).toBeNull();
    fireEvent.click(screen.getByTestId('toggle-app-lock'));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('names the device in the confirmation and removes it with an idempotency key', async () => {
    const fetchMock = api({});
    await loaded(fetchMock);

    fireEvent.click(screen.getByTestId(`remove-${OTHER.id}`));
    expect(screen.getByTestId('confirm-remove').textContent).toContain('Remove iPhone de Sami?');
    expect(requests(fetchMock).some((r) => r.method === 'DELETE')).toBe(false);

    fireEvent.click(screen.getByTestId('confirm-remove-confirm'));
    await waitFor(() => expect(screen.getByTestId('security-note')).toBeTruthy());
    expect(screen.getByTestId('security-note').textContent).toBe('iPhone de Sami was removed.');
    expect(screen.queryByTestId(`session-${OTHER.id}`)).toBeNull();

    const del = requests(fetchMock).find((r) => r.method === 'DELETE');
    expect(new URL(del?.url ?? '').pathname).toBe(`/v1/sessions/${OTHER.id}`);
    expect(del?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
  });

  it('keeps the device when the seller changes their mind', async () => {
    const fetchMock = api({});
    await loaded(fetchMock);
    fireEvent.click(screen.getByTestId(`remove-${OTHER.id}`));
    fireEvent.click(screen.getByTestId('confirm-remove-keep'));
    expect(screen.queryByTestId('confirm-remove')).toBeNull();
    expect(requests(fetchMock).some((r) => r.method === 'DELETE')).toBe(false);
  });

  it('says the device is still signed in when removal fails, and a retry reuses the key', async () => {
    let calls = 0;
    const fetchMock = api({
      revoke: () => (++calls === 1 ? problem(500, 'internal_error') : json({ items: [CURRENT] })),
    });
    await loaded(fetchMock);

    fireEvent.click(screen.getByTestId(`remove-${OTHER.id}`));
    fireEvent.click(screen.getByTestId('confirm-remove-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('security-action-error').textContent).toBe(
        'We could not remove this device. It is still signed in. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId(`remove-${OTHER.id}`));
    fireEvent.click(screen.getByTestId('confirm-remove-confirm'));
    await waitFor(() => expect(screen.getByTestId('security-note')).toBeTruthy());

    const deletes = requests(fetchMock).filter((r) => r.method === 'DELETE');
    expect(deletes).toHaveLength(2);
    expect(deletes[1]?.headers.get('Idempotency-Key')).toBe(
      deletes[0]?.headers.get('Idempotency-Key'),
    );
  });

  it('signs out of all devices after a named confirmation: others first, then this one', async () => {
    const fetchMock = api({ sessions: () => json({ items: [CURRENT, OTHER, THIRD] }) });
    await loaded(fetchMock);

    fireEvent.click(screen.getByTestId('sign-out-all'));
    expect(screen.getByTestId('confirm-sign-out-all').textContent).toContain(
      'You will be signed out on 3 devices, including this one.',
    );
    expect(requests(fetchMock).some((r) => r.method === 'DELETE')).toBe(false);

    fireEvent.click(screen.getByTestId('confirm-sign-out-all-confirm'));
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
    const calls = requests(fetchMock)
      .filter((r) => r.method !== 'GET')
      .map((r) => `${r.method} ${new URL(r.url).pathname}`);
    expect(calls).toEqual([
      `DELETE /v1/sessions/${OTHER.id}`,
      `DELETE /v1/sessions/${THIRD.id}`,
      'POST /v1/auth/logout',
    ]);
  });

  it('stays signed in here and says how many devices were signed out when one fails', async () => {
    let calls = 0;
    const fetchMock = api({
      sessions: () => json({ items: [CURRENT, OTHER, THIRD] }),
      revoke: () => (++calls === 2 ? problem(500, 'internal_error') : json({ items: [CURRENT] })),
    });
    await loaded(fetchMock);
    fireEvent.click(screen.getByTestId('sign-out-all'));
    fireEvent.click(screen.getByTestId('confirm-sign-out-all-confirm'));

    await waitFor(() =>
      expect(screen.getByTestId('security-action-error').textContent).toContain(
        'We signed out 1 devices, but 1 are still signed in.',
      ),
    );
    expect(screen.getByTestId('signed-in').textContent).toBe('yes');
    expect(screen.queryByTestId(`session-${OTHER.id}`)).toBeNull();
    expect(screen.getByTestId(`session-${THIRD.id}`)).toBeTruthy();
  });

  it('shows an error with retry when the devices cannot load', async () => {
    let calls = 0;
    const fetchMock = api({
      sessions: () => (++calls === 1 ? problem(500, 'internal_error') : json({ items: [CURRENT] })),
    });
    show(fetchMock);
    await waitFor(() =>
      expect(screen.getByTestId('sessions-error').textContent).toBe(
        'We could not load your devices. Nothing changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-sessions'));
    await waitFor(() => expect(screen.getByTestId(`session-${CURRENT.id}`)).toBeTruthy());
  });

  it('shows an empty list message', async () => {
    show(api({ sessions: () => json({ items: [] }) }));
    await waitFor(() => expect(screen.getByTestId('sessions-empty')).toBeTruthy());
  });

  it('shows the offline message when the network is down', async () => {
    show(
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('sessions-error').textContent).toContain('No internet'),
    );
  });

  it('renders in French and in Arabic, right to left', async () => {
    const view = await loaded(api({}), 'fr');
    expect(screen.getByText('Cet appareil')).toBeTruthy();
    view.unmount();

    await loaded(api({}), 'ar-TN');
    expect(screen.getByText('التليفون هذا')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    expect(screen.getByTestId('toggle-app-lock').getAttribute('aria-label')).toBe(
      'اطلب قفل التليفون وين نحلّ وصلة',
    );
  });
});
