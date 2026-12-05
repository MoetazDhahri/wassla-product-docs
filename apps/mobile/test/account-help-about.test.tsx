import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AboutScreen } from '../src/features/account/AboutScreen';
import { HelpScreen } from '../src/features/account/HelpScreen';
import { ENVIRONMENT, json, mount, problem, requests, type Lang } from './account-harness';

afterEach(cleanup);

const SUPPORT = {
  id: '018f1a00-0000-7000-8000-000000000891',
  reference: 'SUP-3F9K2',
  created_at: '2026-12-05T19:40:00Z',
};

function helpApi(support: () => Response = () => json(SUPPORT, 201)) {
  return vi.fn(async () => support());
}

async function body(request: Request | undefined) {
  return (await request?.clone().json()) as Record<string, unknown>;
}

describe('HelpScreen', () => {
  it('opens the short answers, including how the money is protected and what Simulation is', async () => {
    mount(helpApi(), <HelpScreen />);
    fireEvent.click(screen.getByTestId('faq-protect'));
    expect(screen.getByTestId('faq-protect-answer').textContent).toContain('protected account');
    expect(screen.getByTestId('faq-protect').getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(screen.getByTestId('faq-simulation'));
    expect(screen.queryByTestId('faq-protect-answer')).toBeNull();
    expect(screen.getByTestId('faq-simulation-answer').textContent).toContain(
      'No real money moves',
    );
  });

  it('sends a support request and shows its reference', async () => {
    const fetchMock = helpApi();
    mount(fetchMock, <HelpScreen />);

    fireEvent.click(screen.getByTestId('support-topic-PAYMENT'));
    fireEvent.change(screen.getByTestId('support-message'), {
      target: { value: '  A buyer says they paid.  ' },
    });
    fireEvent.click(screen.getByTestId('support-send'));

    await waitFor(() => expect(screen.getByTestId('support-reference')).toBeTruthy());
    expect(screen.getByTestId('support-reference').textContent).toContain('SUP-3F9K2');
    const [request] = requests(fetchMock);
    expect(request?.method).toBe('POST');
    expect(await body(request)).toEqual({
      topic: 'PAYMENT',
      message: 'A buyer says they paid.',
      contact: null,
    });
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(request?.headers.get('Accept-Language')).toBe('en');

    fireEvent.click(screen.getByTestId('support-another'));
    expect((screen.getByTestId('support-message') as HTMLTextAreaElement).value).toBe('');
  });

  it('asks for a message first, and clears the error as soon as there is one', async () => {
    const fetchMock = helpApi();
    mount(fetchMock, <HelpScreen />);

    fireEvent.click(screen.getByTestId('support-send'));
    expect(screen.getByText('Write a message first.')).toBeTruthy();
    expect(requests(fetchMock)).toHaveLength(0);

    fireEvent.change(screen.getByTestId('support-message'), { target: { value: 'Hello' } });
    expect(screen.queryByText('Write a message first.')).toBeNull();
  });

  it('keeps the message and reuses the key when sending fails, then succeeds', async () => {
    let calls = 0;
    const fetchMock = helpApi(() =>
      ++calls === 1 ? problem(500, 'internal_error') : json(SUPPORT, 201),
    );
    mount(fetchMock, <HelpScreen />);
    fireEvent.change(screen.getByTestId('support-message'), { target: { value: 'Help me' } });
    fireEvent.click(screen.getByTestId('support-send'));

    await waitFor(() =>
      expect(screen.getByTestId('support-error').textContent).toBe(
        'We could not send your message. It is still here. Try again.',
      ),
    );
    expect((screen.getByTestId('support-message') as HTMLTextAreaElement).value).toBe('Help me');
    fireEvent.click(screen.getByTestId('support-send'));
    await waitFor(() => expect(screen.getByTestId('support-reference')).toBeTruthy());

    const [first, second] = requests(fetchMock);
    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });

  it('says the message was not sent when offline', async () => {
    mount(
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
      <HelpScreen />,
    );
    fireEvent.change(screen.getByTestId('support-message'), { target: { value: 'Help me' } });
    fireEvent.click(screen.getByTestId('support-send'));
    await waitFor(() =>
      expect(screen.getByTestId('support-error').textContent).toContain('No internet'),
    );
  });

  it('renders in French and in darija, right to left', () => {
    const view = mount(helpApi(), <HelpScreen />, 'fr');
    expect(screen.getByText('Comment Wassla protège l’argent')).toBeTruthy();
    view.unmount();
    mount(helpApi(), <HelpScreen />, 'ar-TN');
    expect(screen.getByText('شنوّة المحاكاة؟')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

function aboutApi(environment: () => Response = () => json(ENVIRONMENT)) {
  return vi.fn(async () => environment());
}

function showAbout(
  fetchMock: ReturnType<typeof vi.fn>,
  props: Partial<Parameters<typeof AboutScreen>[0]> = {},
  lang: Lang = 'en',
) {
  return mount(fetchMock, <AboutScreen version="1.2.3" {...props} />, lang);
}

describe('AboutScreen', () => {
  it('shows the version and the environment as Simulation with the plain line and the clock', async () => {
    const fetchMock = aboutApi();
    showAbout(fetchMock);
    expect(screen.getByTestId('app-version').textContent).toBe('1.2.3');
    await waitFor(() => expect(screen.getByTestId('environment-chip')).toBeTruthy());
    expect(screen.getByTestId('environment-chip').textContent).toContain('Simulation');
    expect(screen.getByTestId('environment-line').textContent).toBe(
      'No real money moves in Simulation.',
    );
    const card = screen.getByTestId('environment-card').textContent ?? '';
    expect(card).toContain('sandbox');
    expect(card).toContain('Fast clock');
    expect(new URL(requests(fetchMock)[0]?.url ?? '').pathname).toBe('/v1/meta/environment');
  });

  it('says what is simulated and what is real', async () => {
    showAbout(aboutApi());
    const what = screen.getByTestId('what-card').textContent ?? '';
    expect(what).toContain('Simulated bank');
    expect(what).toContain('The rules for fees, limits');
  });

  it('shows the live line when the environment is not a simulation, and degrades an unknown clock', async () => {
    showAbout(
      aboutApi(() => json({ ...ENVIRONMENT, simulation: false, clock_mode: 'SOMETHING_NEW' })),
    );
    await waitFor(() => expect(screen.getByTestId('environment-line')).toBeTruthy());
    expect(screen.getByTestId('environment-line').textContent).toContain('Real money moves here');
    expect(screen.getByTestId('environment-card').textContent).toContain('Not known');
  });

  it('opens the terms and the privacy notice when their addresses are set', () => {
    const onOpenUrl = vi.fn();
    showAbout(aboutApi(), {
      termsUrl: 'https://wassla.example/terms',
      privacyUrl: 'https://wassla.example/privacy',
      onOpenUrl,
    });
    fireEvent.click(screen.getByTestId('open-terms'));
    fireEvent.click(screen.getByTestId('open-privacy'));
    expect(onOpenUrl).toHaveBeenNthCalledWith(1, 'https://wassla.example/terms');
    expect(onOpenUrl).toHaveBeenNthCalledWith(2, 'https://wassla.example/privacy');
    expect(screen.queryByTestId('legal-unavailable')).toBeNull();
  });

  it('turns the legal buttons off and says why when nothing is published', () => {
    const onOpenUrl = vi.fn();
    showAbout(aboutApi(), { onOpenUrl });
    expect(screen.getByTestId('open-terms').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByTestId('open-terms'));
    expect(onOpenUrl).not.toHaveBeenCalled();
    expect(screen.getByTestId('legal-unavailable')).toBeTruthy();
  });

  it('says what failed and retries the environment', async () => {
    let calls = 0;
    showAbout(aboutApi(() => (++calls === 1 ? problem(500, 'internal_error') : json(ENVIRONMENT))));
    await waitFor(() =>
      expect(screen.getByTestId('environment-error').textContent).toBe(
        'We could not load the environment. Nothing changed. Try again.',
      ),
    );
    fireEvent.click(screen.getByTestId('retry-environment'));
    await waitFor(() => expect(screen.getByTestId('environment-chip')).toBeTruthy());
  });

  it('shows the offline message when the network is down', async () => {
    showAbout(
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('environment-error').textContent).toContain('No internet'),
    );
  });

  it('renders in French and in darija, right to left', async () => {
    const view = showAbout(aboutApi(), {}, 'fr');
    await waitFor(() => expect(screen.getByTestId('environment-chip')).toBeTruthy());
    expect(screen.getByText('Ce qui est simulé et ce qui est réel')).toBeTruthy();
    view.unmount();
    showAbout(aboutApi(), {}, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('environment-chip')).toBeTruthy());
    expect(screen.getByText('شنوّة محاكاة و شنوّة حقيقي')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
