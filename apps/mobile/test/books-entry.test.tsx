import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EntryScreen } from '../src/features/books/EntryScreen';
import { createEntryQueue } from '../src/features/books/entry-queue';
import type { PickedPhoto } from '../src/lib/uploads';
import { NOW, bodyOf, callsTo, entry, fakeApi, json, mount, problem } from './books-harness';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ID = entry().id;

function type(testID: string, value: string) {
  fireEvent.change(screen.getByTestId(testID), { target: { value } });
}

function blur(testID: string) {
  fireEvent.blur(screen.getByTestId(testID));
}

function show(
  fetchMock: ReturnType<typeof vi.fn>,
  entryId: string,
  options: {
    lang?: 'en' | 'fr' | 'ar-TN';
    pickPhoto?: () => Promise<PickedPhoto | null>;
  } = {},
) {
  const onBack = vi.fn();
  const queue = createEntryQueue();
  mount(
    fetchMock,
    <EntryScreen
      entryId={entryId}
      onBack={onBack}
      now={NOW}
      queue={queue}
      {...(options.pickPhoto ? { pickPhoto: options.pickPhoto } : {})}
    />,
    options.lang ?? 'en',
  );
  return { onBack, queue };
}

async function fillExpense() {
  fireEvent.click(screen.getByTestId('entry-kind-expense'));
  type('entry-amount', '45');
  fireEvent.click(screen.getByTestId('entry-category-EXP-PACK'));
  type('entry-title', 'Cartons');
}

describe('EntryScreen: add an entry (SC-29)', () => {
  it('saves a new expense with its own id, the Tunis date and an Idempotency-Key', async () => {
    const fetchMock = fakeApi({
      'POST /v1/books/entries': (_request, body) =>
        json(entry({ ...body, id: ID, status: 'SAVED' }), 201),
    });
    const { onBack } = show(fetchMock, 'new');
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    await fillExpense();
    fireEvent.click(screen.getByTestId('entry-save'));

    await waitFor(() => expect(onBack).toHaveBeenCalled());
    const request = callsTo(fetchMock, 'POST', '/v1/books/entries')[0]!;
    expect(request.headers.get('Idempotency-Key')).toMatch(/.{8,}/);
    const body = await bodyOf(request);
    expect(body).toMatchObject({
      kind: 'expense',
      amount_minor: 4500,
      currency: 'EUR',
      category_code: 'EXP-PACK',
      occurred_on: '2026-12-05',
      title: 'Cartons',
    });
    expect(body['client_entry_id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(body).not.toHaveProperty('note');
  });

  it('records dinars in millimes', async () => {
    const fetchMock = fakeApi({
      'POST /v1/books/entries': (_request, body) => json(entry({ ...body }), 201),
    });
    show(fetchMock, 'new');
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    fireEvent.click(screen.getByTestId('entry-currency-TND'));
    type('entry-amount', '12.345');
    fireEvent.click(screen.getByTestId('entry-save'));
    await waitFor(() => expect(callsTo(fetchMock, 'POST', '/v1/books/entries')).toHaveLength(1));
    expect(await bodyOf(callsTo(fetchMock, 'POST', '/v1/books/entries')[0]!)).toMatchObject({
      kind: 'income',
      amount_minor: 12345,
      currency: 'TND',
      category_code: 'INC-PROD',
    });
  });

  it('reuses the same key and entry id when the seller retries the same entry', async () => {
    let attempts = 0;
    const fetchMock = fakeApi({
      'POST /v1/books/entries': (_request, body) => {
        attempts += 1;
        return attempts === 1 ? problem(500, 'internal') : json(entry({ ...body }), 201);
      },
    });
    const { onBack } = show(fetchMock, 'new');
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    await fillExpense();
    fireEvent.click(screen.getByTestId('entry-save'));
    await waitFor(() => expect(screen.getByTestId('entry-save-error')).toBeTruthy());
    expect(screen.getByTestId('entry-save-error').textContent).toContain('Nothing was changed');
    // The seller's input is still there.
    expect((screen.getByTestId('entry-amount') as HTMLInputElement).value).toBe('45');

    fireEvent.click(screen.getByTestId('entry-save'));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
    const [first, second] = callsTo(fetchMock, 'POST', '/v1/books/entries');
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
    expect((await bodyOf(second!))['client_entry_id']).toBe(
      (await bodyOf(first!))['client_entry_id'],
    );
  });

  it('validates on blur, clears as soon as the value is valid and blocks a bad save', async () => {
    const fetchMock = fakeApi({});
    show(fetchMock, 'new');
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());

    blur('entry-amount');
    expect(screen.getByText('Enter an amount.')).toBeTruthy();
    type('entry-amount', '45');
    expect(screen.queryByText('Enter an amount.')).toBeNull();

    type('entry-date', '2026-12-06');
    blur('entry-date');
    expect(screen.getByText('The date cannot be after today.')).toBeTruthy();
    type('entry-date', '2026-12-04');
    expect(screen.queryByText('The date cannot be after today.')).toBeNull();

    type('entry-amount', '1.234');
    blur('entry-amount');
    expect(screen.getByText(/Enter an amount like 45/)).toBeTruthy();

    fireEvent.click(screen.getByTestId('entry-kind-expense'));
    type('entry-amount', '10');
    fireEvent.click(screen.getByTestId('entry-save'));
    expect(screen.getByTestId('entry-category-error').textContent).toBe('Choose a category.');
    expect(callsTo(fetchMock, 'POST', '/v1/books/entries')).toHaveLength(0);
  });

  it('keeps an entry on the phone when there is no internet and shows Waiting to send', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const { onBack, queue } = show(fetchMock, 'new');
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    await fillExpense();
    fireEvent.click(screen.getByTestId('entry-save'));

    await waitFor(() => expect(screen.getByTestId('entry-queued')).toBeTruthy());
    expect(screen.getByTestId('entry-queued').textContent).toContain('Waiting to send');
    expect(onBack).not.toHaveBeenCalled();
    expect(queue.list()).toHaveLength(1);
    expect(queue.list()[0]!.body).toMatchObject({ amount_minor: 4500, category_code: 'EXP-PACK' });
    expect(queue.list()[0]!.clientEntryId).toBe(queue.list()[0]!.body.client_entry_id);
  });

  it('adds a photo as evidence after saving and raises the grade to Document', async () => {
    const UPLOAD_ID = '018f1a00-0000-7000-8000-000000000002';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 200 })),
    );
    const withEvidence = fakeApi({
      'POST /v1/uploads/intents': () =>
        json(
          {
            upload_id: UPLOAD_ID,
            upload_url: 'https://files.test/u',
            method: 'PUT',
            headers: { 'content-type': 'image/jpeg' },
            expires_at: '2026-12-05T20:00:00Z',
          },
          201,
        ),
      'POST /v1/books/entries': (_request, body) => json(entry({ ...body, id: ID }), 201),
      [`POST /v1/books/entries/${ID}/evidence`]: () =>
        json(entry({ id: ID, evidence_grade: 2, evidence_count: 1, version: 2 })),
    });
    const { onBack } = show(withEvidence, 'new', {
      pickPhoto: async () => ({
        body: new Blob(['x']),
        contentType: 'image/jpeg',
        sizeBytes: 1000,
      }),
    });
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    expect(screen.getByTestId('entry-grade').textContent).toContain('Grade 1: Declared');
    await fillExpense();
    fireEvent.click(screen.getByTestId('entry-add-photo'));
    await waitFor(() => expect(screen.getByTestId('entry-photo-done')).toBeTruthy());
    expect(screen.getByTestId('entry-grade').textContent).toContain('Grade 2: Document');
    expect(callsTo(withEvidence, 'POST', '/v1/uploads/intents')).toHaveLength(1);
    expect(await bodyOf(callsTo(withEvidence, 'POST', '/v1/uploads/intents')[0]!)).toMatchObject({
      purpose: 'books_evidence',
    });

    fireEvent.click(screen.getByTestId('entry-save'));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
    const attach = callsTo(withEvidence, 'POST', `/v1/books/entries/${ID}/evidence`)[0]!;
    expect(attach.headers.get('Idempotency-Key')).toMatch(/.{8,}/);
    expect(await bodyOf(attach)).toEqual({ upload_ids: [UPLOAD_ID] });
  });
});

describe('EntryScreen: view, edit and delete an entry', () => {
  let current = entry();
  beforeEach(() => {
    current = entry();
  });

  function api(extra: Parameters<typeof fakeApi>[0] = {}) {
    return fakeApi({
      [`GET /v1/books/entries/${ID}`]: () => json(current),
      ...extra,
    });
  }

  it('sends only what changed together with the version being edited', async () => {
    const fetchMock = api({
      [`PATCH /v1/books/entries/${ID}`]: (_request, body) => json(entry({ ...body, version: 2 })),
    });
    const { onBack } = show(fetchMock, ID);
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    expect((screen.getByTestId('entry-amount') as HTMLInputElement).value).toBe('45.00');
    type('entry-amount', '48');
    fireEvent.click(screen.getByTestId('entry-save'));

    await waitFor(() => expect(onBack).toHaveBeenCalled());
    const request = callsTo(fetchMock, 'PATCH', `/v1/books/entries/${ID}`)[0]!;
    expect(request.headers.get('Idempotency-Key')).toMatch(/.{8,}/);
    expect(await bodyOf(request)).toEqual({ version: 1, amount_minor: 4800 });
  });

  it('shows a version conflict in words and reloads on request', async () => {
    const fetchMock = api({
      [`PATCH /v1/books/entries/${ID}`]: () => problem(409, 'version_conflict'),
    });
    show(fetchMock, ID);
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    type('entry-amount', '48');
    fireEvent.click(screen.getByTestId('entry-save'));
    await waitFor(() => expect(screen.getByTestId('entry-save-error')).toBeTruthy());
    expect(screen.getByTestId('entry-save-error').textContent).toContain('changed somewhere else');
    current = entry({ amount_minor: 5000, version: 2 });
    fireEvent.click(screen.getByTestId('entry-reload'));
    await waitFor(() =>
      expect((screen.getByTestId('entry-amount') as HTMLInputElement).value).toBe('50.00'),
    );
  });

  it('asks for a named confirmation, keeps on request and voids with a reason and a key', async () => {
    let attempts = 0;
    const fetchMock = api({
      [`POST /v1/books/entries/${ID}/void`]: () => {
        attempts += 1;
        return attempts === 1 ? problem(500, 'internal') : json(entry({ status: 'VOIDED' }));
      },
    });
    const { onBack } = show(fetchMock, ID);
    await waitFor(() => expect(screen.getByTestId('entry-delete-open')).toBeTruthy());
    fireEvent.click(screen.getByTestId('entry-delete-open'));
    expect(screen.getByTestId('entry-delete').textContent).toContain(
      'Delete the entry of €45.00 on 4 Dec 2026?',
    );
    expect(screen.getByTestId('entry-delete').textContent).toContain(
      'It will be removed from your Books and scores.',
    );

    fireEvent.click(screen.getByTestId('entry-delete-keep'));
    expect(screen.queryByTestId('entry-delete')).toBeNull();
    expect(callsTo(fetchMock, 'POST', `/v1/books/entries/${ID}/void`)).toHaveLength(0);

    fireEvent.click(screen.getByTestId('entry-delete-open'));
    fireEvent.click(screen.getByTestId('entry-delete-confirm'));
    await waitFor(() => expect(screen.getByTestId('entry-save-error')).toBeTruthy());
    expect(screen.getByTestId('entry-save-error').textContent).toContain('still in your Books');

    fireEvent.click(screen.getByTestId('entry-delete-open'));
    fireEvent.click(screen.getByTestId('entry-delete-confirm'));
    await waitFor(() => expect(onBack).toHaveBeenCalled());
    const [first, second] = callsTo(fetchMock, 'POST', `/v1/books/entries/${ID}/void`);
    expect(await bodyOf(second!)).toEqual({ reason: 'Entered by mistake' });
    expect(second!.headers.get('Idempotency-Key')).toBe(first!.headers.get('Idempotency-Key'));
  });

  it('shows an order entry as read-only with its third-party grade', async () => {
    current = entry({
      kind: 'income',
      category_code: 'INC-PROD',
      source: 'order',
      read_only: true,
      evidence_grade: 3,
    });
    show(api(), ID);
    await waitFor(() => expect(screen.getByTestId('entry-readonly')).toBeTruthy());
    expect(screen.getByTestId('entry-grade').textContent).toContain('Third-party verified');
    expect(screen.queryByTestId('entry-save')).toBeNull();
    expect(screen.queryByTestId('entry-delete-open')).toBeNull();
  });

  it('adds a photo to an existing entry straight away', async () => {
    const UPLOAD_ID = '018f1a00-0000-7000-8000-000000000003';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 200 })),
    );
    const fetchMock = api({
      'POST /v1/uploads/intents': () =>
        json(
          {
            upload_id: UPLOAD_ID,
            upload_url: 'https://files.test/u',
            method: 'PUT',
            headers: {},
            expires_at: '2026-12-05T20:00:00Z',
          },
          201,
        ),
      [`POST /v1/books/entries/${ID}/evidence`]: () =>
        json(entry({ evidence_grade: 2, evidence_count: 1, version: 2 })),
    });
    show(fetchMock, ID, {
      pickPhoto: async () => ({ body: new Blob(['x']), contentType: 'image/png', sizeBytes: 500 }),
    });
    await waitFor(() => expect(screen.getByTestId('entry-add-photo')).toBeTruthy());
    fireEvent.click(screen.getByTestId('entry-add-photo'));
    await waitFor(() =>
      expect(screen.getByTestId('entry-grade').textContent).toContain('Grade 2: Document'),
    );
    expect(screen.getByTestId('entry-evidence-count').textContent).toContain('1 of 3');
    expect(
      await bodyOf(callsTo(fetchMock, 'POST', `/v1/books/entries/${ID}/evidence`)[0]!),
    ).toEqual({
      upload_ids: [UPLOAD_ID],
    });
  });

  it('explains a photo that is too big without blaming the seller', async () => {
    const fetchMock = api();
    show(fetchMock, ID, {
      pickPhoto: async () => ({
        body: new Blob(['x']),
        contentType: 'image/png',
        sizeBytes: 9 * 1024 * 1024,
      }),
    });
    await waitFor(() => expect(screen.getByTestId('entry-add-photo')).toBeTruthy());
    fireEvent.click(screen.getByTestId('entry-add-photo'));
    await waitFor(() => expect(screen.getByTestId('entry-photo-error')).toBeTruthy());
    expect(screen.getByTestId('entry-photo-error').textContent).toContain('under 5 MB');
  });

  it('shows a load error with a retry, and the offline words when the request never left', async () => {
    let fail = true;
    const flaky = api({
      [`GET /v1/books/entries/${ID}`]: () => (fail ? problem(500, 'internal') : json(current)),
    });
    show(flaky, ID);
    await waitFor(() => expect(screen.getByTestId('entry-error')).toBeTruthy());
    fail = false;
    fireEvent.click(screen.getByTestId('retry-entry'));
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    cleanup();

    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    show(offline, ID);
    await waitFor(() => expect(screen.getByTestId('entry-error')).toBeTruthy());
    expect(screen.getByTestId('entry-error').textContent).toContain('No internet');
    expect(screen.queryByTestId('entry-loading')).toBeNull();
  });

  it('says when the entry is not available', async () => {
    const missing = api({ [`GET /v1/books/entries/${ID}`]: () => problem(404, 'not_found') });
    show(missing, ID);
    await waitFor(() => expect(screen.getByTestId('entry-error')).toBeTruthy());
    expect(screen.getByTestId('entry-error').textContent).toBe('This entry is not available.');
  });

  it('renders the form in French and in darija, right-to-left for darija', async () => {
    show(api(), ID, { lang: 'fr' });
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    expect(screen.getByText('Enregistrer l’écriture')).toBeTruthy();
    expect(screen.getByText('Supprimer l’écriture')).toBeTruthy();
    cleanup();

    show(api(), ID, { lang: 'ar-TN' });
    await waitFor(() => expect(screen.getByTestId('entry-save')).toBeTruthy());
    expect(screen.getByText('احفظ العملية')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
    // Every input has a visible label and an accessible name.
    expect(screen.getByTestId('entry-amount').getAttribute('aria-label')).toBe('المبلغ');
  });
});
