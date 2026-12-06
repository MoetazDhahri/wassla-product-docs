import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DisputeDetailScreen } from '../src/features/fulfilment/DisputeDetailScreen';
import { DisputesScreen } from '../src/features/fulfilment/DisputesScreen';
import { RespondScreen } from '../src/features/fulfilment/RespondScreen';
import {
  DISPUTE_ID,
  NOW,
  ORDER_ID,
  dispute,
  fakeApi,
  json,
  mount,
  photoPicker,
  problem,
  stubStoragePut,
  click,
} from './fulfilment-helpers';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ONE = `/v1/disputes/${DISPUTE_ID}`;

describe('DisputesScreen', () => {
  const list = (items: unknown[], next: string | null = null) =>
    fakeApi({ 'GET /v1/disputes': () => json({ items, next_cursor: next }) });

  it('lists problems with order, amount, reason, state in words and the reply deadline', async () => {
    const api = list([
      dispute(),
      dispute({
        id: '018f1a00-0000-7000-8000-000000000602',
        order_public_ref: 'WSL-AAAA11',
        state: 'DECIDED',
        reason: 'DAMAGED',
      }),
    ]);
    const onOpen = vi.fn();
    mount(api.mock, <DisputesScreen onOpen={onOpen} now={NOW} />);
    expect(screen.getByTestId('disputes-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByText('WSL-7F2K9Q')).toBeTruthy());
    const first = screen.getByTestId(`dispute-${DISPUTE_ID}`).textContent ?? '';
    expect(first).toContain('€80.00');
    expect(first).toContain('Did not arrive');
    expect(screen.getByTestId(`dispute-state-${DISPUTE_ID}`).textContent).toContain(
      'Waiting for your reply',
    );
    expect(screen.getByTestId(`dispute-deadline-${DISPUTE_ID}`).textContent).toBe(
      'Reply by 8 Dec 2026, 20:40, 2 days left',
    );
    expect(screen.getByText('Arrived broken')).toBeTruthy();
    expect(api.calls[0]?.query.get('limit')).toBe('25');
    expect(api.calls[0]?.query.has('state')).toBe(false);

    await click(`dispute-${DISPUTE_ID}`);
    expect(onOpen).toHaveBeenCalledWith(DISPUTE_ID);
  });

  it('says when the reply time has passed', async () => {
    mount(
      list([dispute()]).mock,
      <DisputesScreen onOpen={vi.fn()} now={new Date('2026-12-09T09:00:00Z').getTime()} />,
    );
    await waitFor(() =>
      expect(screen.getByTestId(`dispute-deadline-${DISPUTE_ID}`).textContent).toBe(
        'The reply time has passed',
      ),
    );
  });

  it('shows an unknown state and reason as a neutral label instead of failing', async () => {
    mount(
      list([dispute({ state: 'MEDIATION', reason: 'SOMETHING_NEW' })]).mock,
      <DisputesScreen onOpen={vi.fn()} now={NOW} />,
    );
    await waitFor(() =>
      expect(screen.getByTestId(`dispute-state-${DISPUTE_ID}`).textContent).toContain(
        'Problem reported',
      ),
    );
  });

  it('explains an empty list, and a filter with nothing in it', async () => {
    const api = fakeApi({
      'GET /v1/disputes': (call) =>
        json({ items: call.query.get('state') ? [] : [], next_cursor: null }),
    });
    mount(api.mock, <DisputesScreen onOpen={vi.fn()} now={NOW} />);
    await waitFor(() => expect(screen.getByText('No problems reported')).toBeTruthy());

    await click('dispute-filter-OPEN');
    await waitFor(() => expect(screen.getByText('No problems here')).toBeTruthy());
    expect(api.calls[1]?.query.get('state')).toBe('OPEN');
  });

  it('loads the next page with the cursor', async () => {
    const api = fakeApi({
      'GET /v1/disputes': (call) =>
        call.query.get('cursor')
          ? json({ items: [dispute({ order_public_ref: 'WSL-PAGE02' })], next_cursor: null })
          : json({ items: [dispute()], next_cursor: 'c2' }),
    });
    mount(api.mock, <DisputesScreen onOpen={vi.fn()} now={NOW} />);
    await waitFor(() => expect(screen.getByTestId('more-disputes')).toBeTruthy());
    await click('more-disputes');
    await waitFor(() => expect(screen.getByText('WSL-PAGE02')).toBeTruthy());
    expect(api.calls[1]?.query.get('cursor')).toBe('c2');
    expect(screen.queryByTestId('more-disputes')).toBeNull();
  });

  it('retries after an error and says nothing changed', async () => {
    let calls = 0;
    const api = fakeApi({
      'GET /v1/disputes': () => {
        calls += 1;
        return calls === 1 ? problem(500, 'internal_error') : json({ items: [dispute()] });
      },
    });
    mount(api.mock, <DisputesScreen onOpen={vi.fn()} now={NOW} />);
    await waitFor(() =>
      expect(screen.getByTestId('disputes-error').textContent).toBe(
        'We could not load the reported problems. Nothing changed. Try again.',
      ),
    );
    await click('retry-disputes');
    await waitFor(() => expect(screen.getByText('WSL-7F2K9Q')).toBeTruthy());
  });

  it('shows the offline message and then recovers', async () => {
    let calls = 0;
    const api = fakeApi({
      'GET /v1/disputes': () => {
        calls += 1;
        if (calls === 1) throw new TypeError('fetch failed');
        return json({ items: [] });
      },
    });
    mount(api.mock, <DisputesScreen onOpen={vi.fn()} now={NOW} />);
    await waitFor(() =>
      expect(screen.getByTestId('disputes-error').textContent).toContain('No internet'),
    );
    await click('retry-disputes');
    await waitFor(() => expect(screen.getByTestId('disputes-empty')).toBeTruthy());
  });

  it('renders in darija, right-to-left, with Western digits', async () => {
    mount(list([dispute()]).mock, <DisputesScreen onOpen={vi.fn()} now={NOW} />, 'ar-TN');
    await waitFor(() => expect(screen.getByText('WSL-7F2K9Q')).toBeTruthy());
    expect(screen.getByText('المشاكل المبلّغ عليها')).toBeTruthy();
    expect(screen.getByTestId(`dispute-${DISPUTE_ID}`).textContent).toMatch(/80[.,]00/);
    expect(screen.getByTestId(`dispute-deadline-${DISPUTE_ID}`).textContent).not.toMatch(/[٠-٩]/);
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('DisputeDetailScreen (SC-18)', () => {
  const mountDetail = (
    api: ReturnType<typeof fakeApi>,
    lang: 'en' | 'fr' | 'ar-TN' = 'en',
    now = NOW,
  ) => {
    const handlers = { onBack: vi.fn(), onReply: vi.fn(), onAppeal: vi.fn(), onOpenOrder: vi.fn() };
    mount(api.mock, <DisputeDetailScreen disputeId={DISPUTE_ID} now={now} {...handlers} />, lang);
    return handlers;
  };

  it('shows reason, buyer text and photo, deadline, what may happen, timeline and the reply action', async () => {
    const api = fakeApi({ [`GET ${ONE}`]: () => json(dispute()) });
    const handlers = mountDetail(api);
    expect(screen.getByTestId('dispute-loading')).toBeTruthy();

    await waitFor(() => expect(screen.getByText('Problem on order WSL-7F2K9Q')).toBeTruthy());
    expect(screen.getByTestId('dispute-state').textContent).toContain('Waiting for your reply');
    const summary = screen.getByTestId('dispute-summary').textContent ?? '';
    expect(summary).toContain('Did not arrive');
    expect(summary).toContain('€80.00');
    expect(screen.getByTestId('dispute-buyer-text').textContent).toBe('The parcel never arrived.');
    expect(
      screen.getByTestId('dispute-buyer-photos').querySelectorAll('[aria-label="Photo 1"]').length,
    ).toBe(1);
    expect(screen.getByTestId('dispute-status-text').textContent).toBe(
      'You have 72 hours to reply. Reply by 8 Dec 2026, 20:40, 2 days left.',
    );
    const mayHappen = screen.getByTestId('dispute-may-happen').textContent ?? '';
    expect(mayHappen).toContain('refunded in full');
    expect(mayHappen).toContain('If you do not reply in time');
    expect(screen.getByTestId('dispute-timeline').textContent).toContain('Problem reported');
    expect(screen.queryByTestId('dispute-appeal')).toBeNull();
    expect(api.calls[0]?.headers.get('Accept-Language')).toBe('en');

    await click('dispute-reply');
    expect(handlers.onReply).toHaveBeenCalledWith(DISPUTE_ID);
    await click('dispute-open-order');
    expect(handlers.onOpenOrder).toHaveBeenCalledWith(ORDER_ID);
  });

  it('shows the deadline-passed state with the consequence and no reply action', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () => json(dispute({ can_respond: false })),
    });
    mountDetail(api, 'en', new Date('2026-12-09T09:00:00Z').getTime());
    await waitFor(() => expect(screen.getByTestId('dispute-status-text')).toBeTruthy());
    expect(screen.getByTestId('dispute-status-text').textContent).toBe(
      'The reply time has passed. We will decide with what we have. You can still contact support.',
    );
    expect(screen.queryByTestId('dispute-reply')).toBeNull();
  });

  it('says we are reviewing, with the decision deadline, after the seller replied', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () =>
        json(
          dispute({
            state: 'UNDER_REVIEW',
            seller_choice: 'DISAGREE',
            can_respond: false,
            evidence: [
              ...dispute().evidence,
              {
                id: '018f1a00-0000-7000-8000-000000000613',
                kind: 'TEXT',
                url: null,
                text: 'It was delivered, see the photo.',
                from: 'SELLER',
              },
            ],
          }),
        ),
    });
    mountDetail(api);
    await waitFor(() => expect(screen.getByTestId('dispute-seller-side')).toBeTruthy());
    expect(screen.getByTestId('dispute-seller-side').textContent).toContain(
      'You disagreed and sent your side.',
    );
    expect(screen.getByTestId('dispute-seller-side').textContent).toContain(
      'It was delivered, see the photo.',
    );
    expect(screen.getByTestId('dispute-status-text').textContent).toBe(
      'We are reviewing this problem. We decide within 5 working days, by 12 Dec 2026, 20:40.',
    );
  });

  it('shows the 48-hour appeal window with its end, and the appeal action, once decided', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () =>
        json(
          dispute({
            state: 'DECIDED',
            can_respond: false,
            can_appeal: true,
            timeline: [
              { type: 'dispute.opened', actor: 'buyer', at: '2026-12-05T19:40:00Z' },
              { type: 'dispute.decided', actor: 'staff', at: '2026-12-06T07:00:00Z' },
            ],
          }),
        ),
    });
    const handlers = mountDetail(api);
    await waitFor(() => expect(screen.getByTestId('dispute-status-text')).toBeTruthy());
    expect(screen.getByTestId('dispute-status-text').textContent).toBe(
      'A decision was made. You can appeal until 8 Dec 2026, 08:00, 46 hours left. The money stays frozen during this time.',
    );
    expect(screen.queryByTestId('dispute-may-happen')).toBeNull();
    await click('dispute-appeal');
    expect(handlers.onAppeal).toHaveBeenCalledWith(DISPUTE_ID);
  });

  it('says the appeal time has passed, and shows an unknown timeline entry as an update', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () =>
        json(
          dispute({
            state: 'DECIDED',
            can_respond: false,
            can_appeal: false,
            timeline: [
              { type: 'dispute.something_new', actor: 'system', at: '2026-12-06T07:00:00Z' },
            ],
          }),
        ),
    });
    mountDetail(api);
    await waitFor(() => expect(screen.getByTestId('dispute-status-text')).toBeTruthy());
    expect(screen.getByTestId('dispute-status-text').textContent).toBe(
      'The 48 hours to appeal have passed.',
    );
    expect(screen.getByTestId('dispute-timeline').textContent).toContain('Update');
    expect(screen.queryByTestId('dispute-appeal')).toBeNull();
  });

  it('says it is not available on a 404, and retries after a server error', async () => {
    let calls = 0;
    const api = fakeApi({
      [`GET ${ONE}`]: () => {
        calls += 1;
        return calls === 1 ? problem(404, 'not_found') : json(dispute());
      },
    });
    mountDetail(api);
    await waitFor(() =>
      expect(screen.getByTestId('dispute-error').textContent).toBe(
        'This is not available. It may have been removed or belong to another account.',
      ),
    );
    await click('retry-dispute');
    await waitFor(() => expect(screen.getByTestId('dispute-summary')).toBeTruthy());
  });

  it('shows the offline message, and signs out when the token is refused', async () => {
    mountDetail(
      fakeApi({
        [`GET ${ONE}`]: () => {
          throw new TypeError('fetch failed');
        },
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('dispute-error').textContent).toContain('No internet'),
    );
    cleanup();

    mountDetail(fakeApi({ [`GET ${ONE}`]: () => problem(401, 'unauthenticated') }));
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('renders in French and darija', async () => {
    mountDetail(fakeApi({ [`GET ${ONE}`]: () => json(dispute()) }), 'fr');
    await waitFor(() =>
      expect(screen.getByText('Problème sur la commande WSL-7F2K9Q')).toBeTruthy(),
    );
    expect(screen.getByTestId('dispute-reply').textContent).toBe('Répondre au problème');
    cleanup();

    mountDetail(fakeApi({ [`GET ${ONE}`]: () => json(dispute()) }), 'ar-TN');
    await waitFor(() => expect(screen.getByText('مشكل في الطلبية WSL-7F2K9Q')).toBeTruthy());
    expect(screen.getByTestId('dispute-reply').textContent).toBe('جاوب على المشكل');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('RespondScreen (SC-19)', () => {
  const RESPONSE = `POST ${ONE}/response`;
  const APPEAL = `POST ${ONE}/appeal`;

  const mountRespond = (
    api: ReturnType<typeof fakeApi>,
    mode: 'respond' | 'appeal' = 'respond',
    lang: 'en' | 'fr' | 'ar-TN' = 'en',
    now = NOW,
  ) => {
    const onDone = vi.fn();
    const onBack = vi.fn();
    mount(
      api.mock,
      <RespondScreen
        disputeId={DISPUTE_ID}
        mode={mode}
        onBack={onBack}
        onDone={onDone}
        pickPhoto={photoPicker()}
        now={now}
      />,
      lang,
    );
    return { onDone, onBack };
  };

  it('asks for a choice first, and shows the problem only after one is picked', async () => {
    const api = fakeApi({ [`GET ${ONE}`]: () => json(dispute()) });
    mountRespond(api);
    await waitFor(() => expect(screen.getByTestId('respond-choice')).toBeTruthy());
    expect(screen.queryByTestId('respond-text')).toBeNull();

    await click('respond-send');
    expect(screen.getByTestId('respond-choice-error').textContent).toBe(
      'Choose one answer to continue.',
    );
    await click('respond-choice-disagree');
    expect(screen.queryByTestId('respond-choice-error')).toBeNull();
    expect(screen.getByTestId('respond-choice-disagree').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('respond-text')).toBeTruthy();
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('sends a disagreement with text and evidence photos, and reuses the key on retry', async () => {
    stubStoragePut();
    let attempts = 0;
    const api = fakeApi({
      [`GET ${ONE}`]: () => json(dispute()),
      [RESPONSE]: () => {
        attempts += 1;
        return attempts === 1
          ? problem(500, 'internal_error')
          : json(dispute({ state: 'UNDER_REVIEW', seller_choice: 'DISAGREE', can_respond: false }));
      },
    });
    const { onDone } = mountRespond(api);
    await waitFor(() => expect(screen.getByTestId('respond-choice')).toBeTruthy());

    await click('respond-choice-disagree');
    const field = screen.getByTestId('respond-text');
    fireEvent.change(field, { target: { value: 'Too short' } });
    fireEvent.blur(field);
    expect(
      screen.getByText('Write at least 20 characters so we can understand your side.'),
    ).toBeTruthy();
    fireEvent.change(field, {
      target: { value: 'It was delivered on 4 Dec, see the carrier photo.' },
    });
    expect(screen.queryByText(/Write at least 20 characters/)).toBeNull();

    await click('respond-photos-add');
    await waitFor(() =>
      expect(screen.getByTestId('respond-photos-photo-1-status').textContent).toContain(
        'Photo added',
      ),
    );
    await click('respond-send');
    await waitFor(() =>
      expect(screen.getByTestId('respond-error').textContent).toBe(
        'Your reply was not sent. Nothing changed. Try again.',
      ),
    );
    await click('respond-send');
    await waitFor(() => expect(screen.getByTestId('respond-done')).toBeTruthy());

    const posts = api.calls.filter((call) => call.path === `${ONE}/response`);
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toEqual({
      choice: 'DISAGREE',
      text: 'It was delivered on 4 Dec, see the carrier photo.',
      upload_ids: ['018f1a00-0000-7000-8000-000000000901'],
    });
    expect(posts[1]?.headers.get('Idempotency-Key')).toBe(posts[0]?.headers.get('Idempotency-Key'));
    expect(posts[0]?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(api.calls.find((call) => call.path === '/v1/uploads/intents')?.body.purpose).toBe(
      'dispute_evidence',
    );
    expect(screen.getByTestId('respond-done').textContent).toContain('We have your side');

    await click('respond-open-dispute');
    expect(onDone).toHaveBeenCalledWith(DISPUTE_ID);
  });

  it('asks for a named confirmation before agreeing to a refund, and sends nothing until confirmed', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () => json(dispute()),
      [RESPONSE]: () =>
        json(dispute({ state: 'CLOSED', seller_choice: 'AGREE_REFUND', can_respond: false })),
    });
    mountRespond(api);
    await waitFor(() => expect(screen.getByTestId('respond-choice')).toBeTruthy());

    await click('respond-choice-agree');
    expect(screen.getByTestId('respond-agree-note').textContent).toContain('full €80.00');
    await click('respond-send');
    expect(screen.getByText('Refund €80.00 to the buyer?')).toBeTruthy();
    expect(screen.getByTestId('respond-confirm').textContent).toContain('order WSL-7F2K9Q');
    expect(screen.getByTestId('respond-confirm').textContent).toContain('cannot be undone');
    expect(api.calls.some((call) => call.method === 'POST')).toBe(false);

    // Going back drops the confirmation.
    await click('respond-confirm-cancel');
    expect(screen.queryByTestId('respond-confirm')).toBeNull();
    await click('respond-send');
    await click('respond-confirm-refund');
    await waitFor(() => expect(screen.getByTestId('respond-done')).toBeTruthy());

    const post = api.calls.find((call) => call.path === `${ONE}/response`);
    expect(post?.body).toEqual({ choice: 'AGREE_REFUND' });
    expect(screen.getByTestId('respond-done').textContent).toContain('refunded in full');
  });

  it('explains the consequence when the reply time has passed and offers no form', async () => {
    const api = fakeApi({ [`GET ${ONE}`]: () => json(dispute({ can_respond: false })) });
    mountRespond(api, 'respond', 'en', new Date('2026-12-09T09:00:00Z').getTime());
    await waitFor(() => expect(screen.getByTestId('respond-blocked')).toBeTruthy());
    expect(screen.getByTestId('respond-blocked-text').textContent).toBe(
      'The reply time has passed. We will decide with what we have. You can still contact support.',
    );
    expect(screen.queryByTestId('respond-send')).toBeNull();
  });

  it('says so when the seller already replied', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () =>
        json(dispute({ state: 'UNDER_REVIEW', seller_choice: 'DISAGREE', can_respond: false })),
    });
    mountRespond(api);
    await waitFor(() => expect(screen.getByTestId('respond-blocked-text')).toBeTruthy());
    expect(screen.getByTestId('respond-blocked-text').textContent).toBe(
      'You already replied to this problem.',
    );
  });

  it('explains a conflict from the server without losing the text', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () => json(dispute()),
      [RESPONSE]: () => problem(409, 'state_conflict'),
    });
    mountRespond(api);
    await waitFor(() => expect(screen.getByTestId('respond-choice')).toBeTruthy());
    await click('respond-choice-disagree');
    fireEvent.change(screen.getByTestId('respond-text'), {
      target: { value: 'It was delivered on 4 Dec, see the carrier photo.' },
    });
    await click('respond-send');
    await waitFor(() =>
      expect(screen.getByTestId('respond-error').textContent).toContain('changed in the meantime'),
    );
    expect((screen.getByTestId('respond-text') as HTMLTextAreaElement).value).toContain('4 Dec');
  });

  it('says Needs internet when the reply cannot be sent', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () => json(dispute()),
      [RESPONSE]: () => {
        throw new TypeError('fetch failed');
      },
    });
    mountRespond(api);
    await waitFor(() => expect(screen.getByTestId('respond-choice')).toBeTruthy());
    await click('respond-choice-disagree');
    fireEvent.change(screen.getByTestId('respond-text'), {
      target: { value: 'It was delivered on 4 Dec, see the carrier photo.' },
    });
    await click('respond-send');
    await waitFor(() =>
      expect(screen.getByTestId('respond-send').textContent).toContain('Needs internet'),
    );
    expect(screen.getByTestId('respond-error').textContent).toContain('No internet');
  });

  it('appeals with a reason of at least 50 characters and new evidence', async () => {
    stubStoragePut();
    const api = fakeApi({
      [`GET ${ONE}`]: () =>
        json(dispute({ state: 'DECIDED', can_respond: false, can_appeal: true })),
      [APPEAL]: () => json(dispute({ state: 'APPEALED', can_appeal: false })),
    });
    const { onDone } = mountRespond(api, 'appeal');
    await waitFor(() => expect(screen.getByTestId('respond-text')).toBeTruthy());
    expect(screen.getByText('Appeal decision')).toBeTruthy();
    expect(screen.queryByTestId('respond-choice')).toBeNull();

    const field = screen.getByTestId('respond-text');
    fireEvent.change(field, { target: { value: 'The carrier note proves delivery.' } });
    fireEvent.blur(field);
    expect(screen.getByText(/Write at least 50 characters/)).toBeTruthy();

    const reason = 'The carrier note proves delivery, and it was not shown to the first reviewer.';
    fireEvent.change(field, { target: { value: reason } });
    expect(screen.queryByText(/Write at least 50 characters/)).toBeNull();
    await click('respond-photos-add');
    await waitFor(() =>
      expect(screen.getByTestId('respond-photos-photo-1-status').textContent).toContain(
        'Photo added',
      ),
    );
    await click('respond-send');
    await waitFor(() => expect(screen.getByTestId('respond-done')).toBeTruthy());

    const post = api.calls.find((call) => call.path === `${ONE}/appeal`);
    expect(post?.body).toEqual({
      text: reason,
      upload_ids: ['018f1a00-0000-7000-8000-000000000901'],
    });
    expect(post?.headers.get('Idempotency-Key')).toMatch(/^[\w-]{8,64}$/);
    expect(screen.getByText('Appeal sent')).toBeTruthy();
    await click('respond-open-dispute');
    expect(onDone).toHaveBeenCalledWith(DISPUTE_ID);
  });

  it('says the appeal time has passed when the server no longer allows an appeal', async () => {
    const api = fakeApi({
      [`GET ${ONE}`]: () =>
        json(dispute({ state: 'DECIDED', can_respond: false, can_appeal: false })),
    });
    mountRespond(api, 'appeal');
    await waitFor(() => expect(screen.getByTestId('respond-blocked-text')).toBeTruthy());
    expect(screen.getByTestId('respond-blocked-text').textContent).toBe(
      'The time to appeal has passed. You can contact support.',
    );
  });

  it('blocks sending while a photo is still uploading and keeps a failed one for another try', async () => {
    const put = stubStoragePut();
    put.mockResolvedValueOnce(new Response(null, { status: 500 }));
    const api = fakeApi({
      [`GET ${ONE}`]: () =>
        json(dispute({ state: 'DECIDED', can_respond: false, can_appeal: true })),
    });
    mountRespond(api, 'appeal');
    await waitFor(() => expect(screen.getByTestId('respond-photos-add')).toBeTruthy());
    await click('respond-photos-add');
    await waitFor(() => expect(screen.getByTestId('respond-photos-retry')).toBeTruthy());
    expect(screen.getByTestId('respond-send').getAttribute('aria-disabled')).toBe('true');
    await click('respond-photos-retry');
    await waitFor(() =>
      expect(screen.getByTestId('respond-send').getAttribute('aria-disabled')).not.toBe('true'),
    );
  });

  it('loads with retry on failure and signs out when the token is refused', async () => {
    let calls = 0;
    const api = fakeApi({
      [`GET ${ONE}`]: () => {
        calls += 1;
        return calls === 1 ? problem(500, 'internal_error') : json(dispute());
      },
    });
    mountRespond(api);
    await waitFor(() => expect(screen.getByTestId('respond-load-error')).toBeTruthy());
    await click('retry-respond-load');
    await waitFor(() => expect(screen.getByTestId('respond-choice')).toBeTruthy());
    cleanup();

    mountRespond(fakeApi({ [`GET ${ONE}`]: () => problem(401, 'unauthenticated') }));
    await waitFor(() => expect(screen.getByTestId('signed-in').textContent).toBe('no'));
  });

  it('renders in French and darija, with labelled radio choices', async () => {
    mountRespond(fakeApi({ [`GET ${ONE}`]: () => json(dispute()) }), 'respond', 'fr');
    await waitFor(() => expect(screen.getByText('J’accepte de rembourser')).toBeTruthy());
    cleanup();

    mountRespond(fakeApi({ [`GET ${ONE}`]: () => json(dispute()) }), 'respond', 'ar-TN');
    await waitFor(() => expect(screen.getByText('موافق نرجّع الفلوس')).toBeTruthy());
    expect(screen.getByTestId('respond-choice').getAttribute('role')).toBe('radiogroup');
    expect(screen.getByTestId('respond-choice-agree').getAttribute('role')).toBe('radio');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    await click('respond-choice-agree');
    expect(screen.getByTestId('respond-agree-note').textContent).toMatch(/80[.,]00/);
    expect(screen.getByTestId('respond-agree-note').textContent).not.toMatch(/[٠-٩]/);
  });
});
