import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import { ApiProvider } from '../src/api/ApiProvider';
import { SessionProvider, useSession } from '../src/auth/SessionProvider';
import { BusinessProfileScreen } from '../src/features/profile/BusinessProfileScreen';
import { ProfileBasicsScreen } from '../src/features/profile/ProfileBasicsScreen';
import { BankAccountScreen } from '../src/features/verification/BankAccountScreen';
import { IdCaptureScreen } from '../src/features/verification/IdCaptureScreen';
import { SelfieCaptureScreen } from '../src/features/verification/SelfieCaptureScreen';
import { UpgradeProofScreen } from '../src/features/verification/UpgradeProofScreen';
import { VerificationHubScreen } from '../src/features/verification/VerificationHubScreen';
import { holderLooksLikeProfile, isValidRib } from '../src/features/verification/rib';
import { I18nProvider } from '../src/i18n/I18nProvider';
import type { PickedPhoto } from '../src/lib/uploads';

afterEach(cleanup);

type Lang = 'en' | 'fr' | 'ar-TN';

const TOKENS = {
  access_token: 'a',
  refresh_token: 'r'.repeat(20),
  token_type: 'Bearer' as const,
  expires_in: 900,
  seller: {
    id: '018f0f47-6a1e-7c55-9f31-3f0a4f24a103',
    display_name: 'Hamdi',
    kyc_level: 'L1' as const,
    language: 'en' as const,
  },
};

const PROFILE = {
  id: TOKENS.seller.id,
  display_name: 'Hamdi',
  activity_type: 'clothing',
  governorate: 'Tunis',
  language: 'en',
  currency: 'EUR',
  kyc_level: 'L1',
  notification_preferences: { push: true, sms: true, email: false },
};

const LIMITS = {
  level: 'L1',
  per_order_minor: 30000,
  monthly_minor: 100000,
  used_this_month_minor: 8000,
  remaining_this_month_minor: 92000,
  currency: 'EUR',
  resets_at: '2027-01-01T00:00:00+01:00',
};

const item = (kind: string, state: string, reject: string | null = null) => ({
  kind,
  state,
  reject_reason_key: reject,
});

const STATUS_L1 = {
  level: 'L1',
  next_level: 'L2',
  review_status: 'DRAFT',
  submitted_at: null,
  checklist: [item('ACTIVITY_PROOF', 'MISSING')],
};

const INTENT = {
  upload_id: '018f1a00-0000-7000-8000-000000000901',
  upload_url: 'https://uploads.wassla.example/u/1',
  method: 'PUT',
  headers: { 'Content-Type': 'image/jpeg' },
  expires_at: '2026-12-05T19:45:00Z',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const problem = (status: number, code: string) =>
  json({ type: 'x', code, status, message_key: `error.${code}`, trace_id: 't-1' }, status);

type Handler = (request: Request, body: unknown) => Response | Promise<Response>;
type Routes = Record<string, Handler>;

/** Answers by "METHOD /path". A route that is not listed answers 404. */
function api(routes: Routes) {
  return vi.fn(async (input: Request) => {
    const request = input;
    const path = new URL(request.url).pathname;
    const handler = routes[`${request.method} ${path}`];
    if (!handler) return problem(404, 'not_found');
    const text = request.method === 'GET' ? '' : await request.clone().text();
    return handler(request, text === '' ? null : JSON.parse(text));
  });
}

function Harness({ fetchMock, children }: { fetchMock: unknown; children: ReactNode }) {
  const { getAccessToken } = useSession();
  const client = createWasslaClient({
    baseUrl: 'http://api.test',
    accessToken: getAccessToken,
    fetch: fetchMock as typeof fetch,
  });
  return <ApiProvider client={client}>{children}</ApiProvider>;
}

function mount(fetchMock: ReturnType<typeof vi.fn>, ui: ReactNode, lang: Lang = 'en') {
  return render(
    <SessionProvider initial={TOKENS}>
      <Harness fetchMock={fetchMock}>
        <I18nProvider initialLang={lang}>{ui}</I18nProvider>
      </Harness>
    </SessionProvider>,
  );
}

function calls(fetchMock: ReturnType<typeof vi.fn>, method: string, path: string) {
  return (fetchMock.mock.calls as unknown[][])
    .map((call) => call[0] as Request)
    .filter((request) => request.method === method && new URL(request.url).pathname === path);
}

const photo = (extra: Partial<PickedPhoto> = {}): PickedPhoto => ({
  body: new Blob(['x']),
  contentType: 'image/jpeg',
  sizeBytes: 1000,
  ...extra,
});

const picker = (result: PickedPhoto | null = photo()) => vi.fn(async () => result);
const putOk = () => vi.fn(async () => ({ ok: true }));

const text = (testID: string) => screen.getByTestId(testID).textContent ?? '';

describe('VerificationHubScreen (SC-05)', () => {
  const hubRoutes = (status: unknown = STATUS_L1): Routes => ({
    'GET /v1/kyc/status': () => json(status),
    'GET /v1/limits': () => json(LIMITS),
    'GET /v1/meta/environment': () => json({ simulation: false }),
  });

  it('shows the level, the limits now and at the next level, the checklist and the review status', async () => {
    const fetchMock = api(hubRoutes());
    mount(fetchMock, <VerificationHubScreen />, 'fr');

    await waitFor(() => expect(screen.getByTestId('hub-level')).toBeTruthy());
    expect(calls(fetchMock, 'GET', '/v1/kyc/status')[0]?.headers.get('Accept-Language')).toBe('fr');
    cleanup();
    mount(api(hubRoutes()), <VerificationHubScreen />);
    await waitFor(() => expect(screen.getByTestId('hub-level')).toBeTruthy());
    expect(text('hub-level')).toBe('Level 1');
    await waitFor(() => expect(screen.getByTestId('limits-current')).toBeTruthy());
    expect(text('limits-current')).toContain('€300.00');
    expect(text('limits-current')).toContain('€1,000.00');
    expect(text('limits-next')).toContain('At level 2');
    expect(text('limits-next')).toContain('€1,000.00');
    expect(text('limits-next')).toContain('€5,000.00');
    expect(text('checklist-ACTIVITY_PROOF')).toContain('Proof of activity');
    expect(text('checklist-ACTIVITY_PROOF')).toContain('To do');
    expect(text('review-status')).toContain('Not sent yet');
  });

  it('opens the first missing item from "Continue verification"', async () => {
    const onOpenStep = vi.fn();
    const status = {
      level: 'L0',
      next_level: 'L1',
      review_status: 'NOT_STARTED',
      submitted_at: null,
      checklist: [
        item('ID_FRONT', 'ACCEPTED'),
        item('ID_BACK', 'MISSING'),
        item('SELFIE', 'MISSING'),
        item('RIB', 'MISSING'),
      ],
    };
    mount(
      api({
        ...hubRoutes(status),
        'GET /v1/limits': () =>
          json({ ...LIMITS, level: 'L0', per_order_minor: 0, monthly_minor: 0 }),
      }),
      <VerificationHubScreen onOpenStep={onOpenStep} />,
    );

    await waitFor(() => expect(screen.getByTestId('continue-verification')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('limits-none')).toBeTruthy());
    fireEvent.click(screen.getByTestId('continue-verification'));
    expect(onOpenStep).toHaveBeenCalledWith('id', 'ID_BACK');
    fireEvent.click(screen.getByTestId('open-RIB'));
    expect(onOpenStep).toHaveBeenLastCalledWith('bank', 'RIB');
  });

  it('shows a rejected item with a neutral reason and a one-tap retake', async () => {
    const onOpenStep = vi.fn();
    const status = {
      ...STATUS_L1,
      level: 'L0',
      next_level: 'L1',
      review_status: 'REJECTED',
      checklist: [item('SELFIE', 'REJECTED', 'error.kyc_selfie_mismatch'), item('RIB', 'UPLOADED')],
    };
    mount(api(hubRoutes(status)), <VerificationHubScreen onOpenStep={onOpenStep} />);

    await waitFor(() => expect(screen.getByTestId('reason-SELFIE')).toBeTruthy());
    expect(text('reason-SELFIE')).toBe(
      'We could not match your selfie. Try again facing the light.',
    );
    expect(text('checklist-SELFIE')).toContain('Needs a new photo');
    fireEvent.click(screen.getByTestId('open-SELFIE'));
    expect(onOpenStep).toHaveBeenCalledWith('selfie', 'SELFIE');
  });

  it('says nothing more is needed at the highest level', async () => {
    const status = {
      level: 'L3',
      next_level: null,
      review_status: 'APPROVED',
      submitted_at: null,
      checklist: [],
    };
    mount(
      api({ ...hubRoutes(status), 'GET /v1/limits': () => json({ ...LIMITS, level: 'L3' }) }),
      <VerificationHubScreen />,
    );
    await waitFor(() => expect(screen.getByTestId('checklist-empty')).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId('limits-top')).toBeTruthy());
    expect(text('review-status')).toContain('Approved');
  });

  it('shows pending review and the simulation note without changing anything else', async () => {
    const status = {
      ...STATUS_L1,
      review_status: 'SUBMITTED',
      submitted_at: '2026-12-05T19:40:00Z',
      checklist: [item('ACTIVITY_PROOF', 'UPLOADED')],
    };
    mount(
      api({ ...hubRoutes(status), 'GET /v1/meta/environment': () => json({ simulation: true }) }),
      <VerificationHubScreen />,
    );
    await waitFor(() => expect(screen.getByTestId('review-status')).toBeTruthy());
    expect(text('review-status')).toContain('We review within 24 hours');
    expect(screen.queryByTestId('submit-kyc')).toBeNull();
    expect(screen.queryByTestId('continue-verification')).toBeNull();
    await waitFor(() => expect(screen.getByTestId('hub-sandbox')).toBeTruthy());
  });

  it('keeps the limits when the status fails, and retries only the status', async () => {
    let status = 0;
    const fetchMock = api({
      ...hubRoutes(),
      'GET /v1/kyc/status': () =>
        ++status === 1 ? problem(500, 'internal_error') : json(STATUS_L1),
    });
    mount(fetchMock, <VerificationHubScreen />);

    await waitFor(() => expect(screen.getByTestId('status-error')).toBeTruthy());
    expect(text('status-error')).toBe('We could not load this. Nothing changed. Try again.');
    await waitFor(() => expect(screen.getByTestId('limits-current')).toBeTruthy());
    fireEvent.click(screen.getByTestId('status-retry'));
    await waitFor(() => expect(screen.getByTestId('hub-level')).toBeTruthy());
    expect(calls(fetchMock, 'GET', '/v1/limits')).toHaveLength(1);
  });

  it('says there is no internet when a request cannot be sent', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('network');
    });
    mount(fetchMock, <VerificationHubScreen />);
    await waitFor(() => expect(screen.getByTestId('status-error')).toBeTruthy());
    expect(text('status-error')).toContain('No internet');
    await waitFor(() => expect(screen.getByTestId('limits-error')).toBeTruthy());
  });

  it('sends the file for review with one idempotency key, reused on retry', async () => {
    const status = {
      ...STATUS_L1,
      checklist: [item('ACTIVITY_PROOF', 'UPLOADED')],
    };
    let submits = 0;
    const fetchMock = api({
      ...hubRoutes(status),
      'POST /v1/kyc/submit': () =>
        ++submits === 1
          ? problem(500, 'internal_error')
          : json(
              { ...status, review_status: 'SUBMITTED', submitted_at: '2026-12-05T19:40:00Z' },
              202,
            ),
    });
    mount(fetchMock, <VerificationHubScreen />);

    await waitFor(() => expect(screen.getByTestId('submit-kyc')).toBeTruthy());
    fireEvent.click(screen.getByTestId('submit-kyc'));
    await waitFor(() => expect(screen.getByTestId('submit-error')).toBeTruthy());
    expect(text('submit-error')).toBe('We could not send your file. Nothing was lost. Try again.');
    fireEvent.click(screen.getByTestId('submit-kyc'));
    await waitFor(() =>
      expect(text('review-status')).toContain('Sent. We review within 24 hours.'),
    );

    const [first, second] = calls(fetchMock, 'POST', '/v1/kyc/submit');
    expect(first?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
    expect(screen.queryByTestId('submit-kyc')).toBeNull();
  });

  it('shows a neutral label for values it does not know', async () => {
    const status = {
      level: 'L9',
      next_level: null,
      review_status: 'ODD',
      submitted_at: null,
      checklist: [item('NEW_KIND', 'WEIRD')],
    };
    mount(api(hubRoutes(status)), <VerificationHubScreen />);
    await waitFor(() => expect(screen.getByTestId('checklist-NEW_KIND')).toBeTruthy());
    expect(text('hub-level')).toBe('Level not available');
    expect(text('checklist-NEW_KIND')).toContain('Document');
    expect(text('checklist-NEW_KIND')).toContain('Update pending');
    expect(text('review-status')).toContain('not available right now');
  });

  it('renders in French and in darija with right-to-left layout', async () => {
    const view = mount(api(hubRoutes()), <VerificationHubScreen />, 'fr');
    await waitFor(() => expect(screen.getByTestId('hub-level')).toBeTruthy());
    expect(text('hub-level')).toBe('Niveau 1');
    expect(text('checklist-ACTIVITY_PROOF')).toContain('Preuve d’activité');
    view.unmount();

    mount(api(hubRoutes()), <VerificationHubScreen />, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('hub-level')).toBeTruthy());
    expect(text('hub-level')).toBe('المستوى 1');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('IdCaptureScreen (SC-06) and SelfieCaptureScreen (SC-07)', () => {
  const captureRoutes = (extra: Routes = {}): Routes => ({
    'POST /v1/uploads/intents': () => json(INTENT, 201),
    'POST /v1/kyc/documents': (_request, body) =>
      json(item((body as { kind: string }).kind, 'UPLOADED'), 201),
    ...extra,
  });

  it('takes the front, then the back, and registers each with the right kind', async () => {
    const fetchMock = api(captureRoutes());
    const pickPhoto = picker();
    const putFile = putOk();
    const onDone = vi.fn();
    mount(fetchMock, <IdCaptureScreen pickPhoto={pickPhoto} putFile={putFile} onDone={onDone} />);

    expect(text('id-step')).toBe('Step 1 of 2');
    fireEvent.click(screen.getByTestId('id-front-take'));
    await waitFor(() => expect(screen.getByTestId('id-front-use')).toBeTruthy());
    fireEvent.click(screen.getByTestId('id-front-use'));
    await waitFor(() => expect(screen.getByTestId('id-to-back')).toBeTruthy());

    fireEvent.click(screen.getByTestId('id-to-back'));
    expect(text('id-step')).toBe('Step 2 of 2');
    fireEvent.click(screen.getByTestId('id-back-gallery'));
    await waitFor(() => expect(screen.getByTestId('id-back-use')).toBeTruthy());
    fireEvent.click(screen.getByTestId('id-back-use'));
    await waitFor(() => expect(screen.getByTestId('id-done')).toBeTruthy());

    const intents = calls(fetchMock, 'POST', '/v1/uploads/intents');
    expect(intents).toHaveLength(2);
    expect(JSON.parse(await intents[0]!.clone().text())).toMatchObject({
      purpose: 'kyc_document',
      content_type: 'image/jpeg',
    });
    const documents = calls(fetchMock, 'POST', '/v1/kyc/documents');
    expect(JSON.parse(await documents[0]!.clone().text())).toEqual({
      kind: 'ID_FRONT',
      upload_id: INTENT.upload_id,
    });
    expect(JSON.parse(await documents[1]!.clone().text()).kind).toBe('ID_BACK');
    expect(documents[0]?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(putFile).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByTestId('id-next'));
    expect(onDone).toHaveBeenCalled();
  });

  it('starts at the back for a retake and does not offer the front', () => {
    mount(api(captureRoutes()), <IdCaptureScreen initialSide="back" pickPhoto={picker()} />);
    expect(screen.getByTestId('id-card').textContent).toContain('Back of your ID card');
    expect(screen.queryByTestId('id-step')).toBeNull();
  });

  it('keeps the photo and reuses the same keys and upload when the registration fails once', async () => {
    let registers = 0;
    const fetchMock = api(
      captureRoutes({
        'POST /v1/kyc/documents': () =>
          ++registers === 1
            ? problem(500, 'internal_error')
            : json(item('SELFIE', 'UPLOADED'), 201),
      }),
    );
    const putFile = putOk();
    mount(fetchMock, <SelfieCaptureScreen pickPhoto={picker()} putFile={putFile} />);

    fireEvent.click(screen.getByTestId('selfie-take'));
    await waitFor(() => expect(screen.getByTestId('selfie-use')).toBeTruthy());
    fireEvent.click(screen.getByTestId('selfie-use'));
    await waitFor(() => expect(screen.getByTestId('selfie-problem')).toBeTruthy());
    expect(text('selfie-problem')).toBe('We could not save. Nothing was changed. Try again.');

    fireEvent.click(screen.getByTestId('selfie-use'));
    await waitFor(() => expect(screen.getByTestId('selfie-done')).toBeTruthy());

    const documents = calls(fetchMock, 'POST', '/v1/kyc/documents');
    expect(documents).toHaveLength(2);
    expect(documents[1]?.headers.get('Idempotency-Key')).toBe(
      documents[0]?.headers.get('Idempotency-Key'),
    );
    // The photo was uploaded once; only the registration was repeated.
    expect(calls(fetchMock, 'POST', '/v1/uploads/intents')).toHaveLength(1);
    expect(putFile).toHaveBeenCalledTimes(1);
    expect(JSON.parse(await documents[0]!.clone().text()).kind).toBe('SELFIE');
  });

  it('has no gallery button for the selfie', () => {
    mount(api(captureRoutes()), <SelfieCaptureScreen pickPhoto={picker()} />);
    expect(screen.queryByTestId('selfie-gallery')).toBeNull();
    expect(screen.getByTestId('selfie-take')).toBeTruthy();
  });

  it('says the photo is kept on the phone when there is no internet, and sends it on retry', async () => {
    let online = false;
    const fetchMock = vi.fn(async (input: Request) => {
      if (!online) throw new TypeError('network');
      return api(captureRoutes())(input);
    });
    mount(fetchMock, <IdCaptureScreen pickPhoto={picker()} putFile={putOk()} />);

    fireEvent.click(screen.getByTestId('id-front-take'));
    await waitFor(() => expect(screen.getByTestId('id-front-use')).toBeTruthy());
    fireEvent.click(screen.getByTestId('id-front-use'));
    await waitFor(() => expect(screen.getByTestId('id-front-problem')).toBeTruthy());
    expect(text('id-front-problem')).toContain('kept on this phone');
    // The photo is still there to send.
    expect(screen.getByTestId('id-front-use')).toBeTruthy();

    online = true;
    fireEvent.click(screen.getByTestId('id-front-use'));
    await waitFor(() => expect(screen.getByTestId('id-to-back')).toBeTruthy());
  });

  it('refuses a file that is not a photo before sending anything', async () => {
    const fetchMock = api(captureRoutes());
    mount(
      fetchMock,
      <IdCaptureScreen pickPhoto={picker(photo({ contentType: 'application/pdf' }))} />,
    );
    fireEvent.click(screen.getByTestId('id-front-take'));
    await waitFor(() => expect(screen.getByTestId('id-front-problem')).toBeTruthy());
    expect(text('id-front-problem')).toContain('not a photo we can use');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('id-front-take')).toBeTruthy();
  });

  it('retake lets the seller choose another photo', async () => {
    const pickPhoto = vi
      .fn<() => Promise<PickedPhoto | null>>()
      .mockResolvedValueOnce(photo())
      .mockResolvedValueOnce(photo({ sizeBytes: 2000 }));
    const fetchMock = api(captureRoutes());
    mount(fetchMock, <IdCaptureScreen pickPhoto={pickPhoto} putFile={putOk()} />);
    fireEvent.click(screen.getByTestId('id-front-take'));
    await waitFor(() => expect(screen.getByTestId('id-front-retake')).toBeTruthy());
    fireEvent.click(screen.getByTestId('id-front-retake'));
    await waitFor(() => expect(pickPhoto).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId('id-front-use')).toBeTruthy());
    fireEvent.click(screen.getByTestId('id-front-use'));
    await waitFor(() => expect(screen.getByTestId('id-to-back')).toBeTruthy());
    const intents = calls(fetchMock, 'POST', '/v1/uploads/intents');
    expect(JSON.parse(await intents[0]!.clone().text()).size_bytes).toBe(2000);
  });

  it('renders the selfie screen in darija with the oval labelled and right-to-left', () => {
    mount(api(captureRoutes()), <SelfieCaptureScreen pickPhoto={picker()} />, 'ar-TN');
    expect(screen.getByText('سيلفي')).toBeTruthy();
    expect(screen.getByTestId('selfie-frame').getAttribute('aria-label')).toBe(
      'بيضاوي لتوجيه الوجه',
    );
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });

  it('renders the ID screen in French', () => {
    mount(api(captureRoutes()), <IdCaptureScreen pickPhoto={picker()} />, 'fr');
    expect(screen.getByText('Carte d’identité')).toBeTruthy();
    expect(text('id-step')).toBe('Étape 1 sur 2');
  });
});

describe('BankAccountScreen (SC-08)', () => {
  const ACCOUNT = {
    id: '018f1a00-0000-7000-8000-0000000000a1',
    bank_name: 'Banque Exemple',
    holder_name: 'Hamdi Ben Salah',
    iban_masked: 'TN59 **** **** 1234',
    status: 'VERIFIED',
    usable_from: null,
  };
  const bankRoutes = (extra: Routes = {}): Routes => ({
    'GET /v1/kyc/payout-accounts': () => json({ items: [ACCOUNT] }),
    'GET /v1/me': () => json(PROFILE),
    'GET /v1/kyc/status': () => json({ ...STATUS_L1, checklist: [item('RIB', 'MISSING')] }),
    'POST /v1/uploads/intents': () => json(INTENT, 201),
    'POST /v1/kyc/documents': () => json(item('RIB', 'UPLOADED'), 201),
    ...extra,
  });

  it('shows the accounts already on file, masked, with their status', async () => {
    mount(api(bankRoutes()), <BankAccountScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId(`account-${ACCOUNT.id}`)).toBeTruthy());
    expect(text(`account-${ACCOUNT.id}`)).toContain('TN59 **** **** 1234');
    expect(text(`account-${ACCOUNT.id}`)).toContain('Verified');
  });

  it('shows the empty state, and the wait before a new account can be paid', async () => {
    mount(
      api(bankRoutes({ 'GET /v1/kyc/payout-accounts': () => json({ items: [] }) })),
      <BankAccountScreen pickPhoto={picker()} />,
    );
    await waitFor(() => expect(screen.getByTestId('accounts-empty')).toBeTruthy());
    expect(text('accounts-card')).toContain('24 hours');
  });

  it('shows the usable-from date of a new account', async () => {
    mount(
      api(
        bankRoutes({
          'GET /v1/kyc/payout-accounts': () =>
            json({
              items: [{ ...ACCOUNT, status: 'PENDING', usable_from: '2026-12-06T10:00:00Z' }],
            }),
        }),
      ),
      <BankAccountScreen pickPhoto={picker()} />,
    );
    await waitFor(() => expect(text('accounts-card')).toContain('6 Dec 2026'));
    expect(text('accounts-card')).toContain('Being checked');
  });

  it('keeps the form when the accounts fail, and retries only the accounts', async () => {
    let n = 0;
    const fetchMock = api(
      bankRoutes({
        'GET /v1/kyc/payout-accounts': () => (++n === 1 ? problem(500, 'x') : json({ items: [] })),
      }),
    );
    mount(fetchMock, <BankAccountScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('accounts-error')).toBeTruthy());
    expect(screen.getByTestId('field-rib')).toBeTruthy();
    fireEvent.click(screen.getByTestId('accounts-retry'));
    await waitFor(() => expect(screen.getByTestId('accounts-empty')).toBeTruthy());
    expect(calls(fetchMock, 'GET', '/v1/me')).toHaveLength(1);
  });

  it('says there is no internet for the accounts', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('network');
    });
    mount(fetchMock, <BankAccountScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('accounts-error')).toBeTruthy());
    expect(text('accounts-error')).toContain('No internet');
  });

  it('checks the RIB format on blur, groups a good one, and clears the error as soon as it is valid', async () => {
    mount(api(bankRoutes()), <BankAccountScreen pickPhoto={picker()} />);
    const field = screen.getByTestId('field-rib') as HTMLInputElement;
    fireEvent.change(field, { target: { value: '1234' } });
    fireEvent.blur(field);
    expect(screen.getByText(/A RIB has 20 digits/)).toBeTruthy();

    fireEvent.change(field, { target: { value: '08006012345678901234' } });
    expect(screen.queryByText(/A RIB has 20 digits/)).toBeNull();
    fireEvent.blur(field);
    expect(field.value).toBe('08 006 0123456789012 34');
  });

  it('shows a non-blaming note with a way forward when the holder name looks different', async () => {
    mount(api(bankRoutes()), <BankAccountScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId(`account-${ACCOUNT.id}`)).toBeTruthy());
    const holder = screen.getByTestId('field-holder');
    fireEvent.change(holder, { target: { value: 'Sami Trabelsi' } });
    fireEvent.blur(holder);
    expect(text('name-mismatch')).toContain('must be in your own name');
    expect(text('name-mismatch')).toContain('add a bank letter');
    expect(text('name-mismatch')).not.toMatch(/wrong|invalid|error/i);

    fireEvent.change(holder, { target: { value: 'Hamdi Ben Salah' } });
    fireEvent.blur(holder);
    expect(screen.queryByTestId('name-mismatch')).toBeNull();
  });

  it('needs the number, the name and a photo before it saves', async () => {
    const fetchMock = api(bankRoutes());
    mount(fetchMock, <BankAccountScreen pickPhoto={picker()} putFile={putOk()} />);
    fireEvent.click(screen.getByTestId('save-bank'));
    expect(screen.getByText('Enter your RIB.')).toBeTruthy();
    expect(screen.getByText('Enter the account holder name.')).toBeTruthy();
    expect(screen.getByText('Add a photo of your RIB slip or bank letter.')).toBeTruthy();
    expect(calls(fetchMock, 'POST', '/v1/kyc/documents')).toHaveLength(0);
  });

  it('saves by sending the RIB photo with kind RIB and an idempotency key', async () => {
    const fetchMock = api(bankRoutes());
    mount(fetchMock, <BankAccountScreen pickPhoto={picker()} putFile={putOk()} />);
    fireEvent.change(screen.getByTestId('field-rib'), {
      target: { value: '08 006 0123456789012 34' },
    });
    fireEvent.change(screen.getByTestId('field-holder'), { target: { value: 'Hamdi Ben Salah' } });
    fireEvent.click(screen.getByTestId('rib-take'));
    await waitFor(() => expect(screen.getByTestId('rib-retake')).toBeTruthy());
    fireEvent.click(screen.getByTestId('save-bank'));
    await waitFor(() => expect(screen.getByTestId('bank-saved')).toBeTruthy());

    const [request] = calls(fetchMock, 'POST', '/v1/kyc/documents');
    expect(JSON.parse(await request!.clone().text())).toEqual({
      kind: 'RIB',
      upload_id: INTENT.upload_id,
    });
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
  });

  it('shows the server reason when the bank account was refused, in neutral words', async () => {
    mount(
      api(
        bankRoutes({
          'GET /v1/kyc/status': () =>
            json({
              ...STATUS_L1,
              checklist: [item('RIB', 'REJECTED', 'error.kyc_rib_name_mismatch')],
            }),
        }),
      ),
      <BankAccountScreen pickPhoto={picker()} />,
    );
    await waitFor(() => expect(screen.getByTestId('rib-rejected')).toBeTruthy());
    expect(text('rib-rejected')).toBe(
      'The bank account must be in your own name. Add a document in your name.',
    );
  });

  it('renders in French and darija', async () => {
    const view = mount(api(bankRoutes()), <BankAccountScreen pickPhoto={picker()} />, 'fr');
    expect(screen.getByText('Compte bancaire (RIB)')).toBeTruthy();
    view.unmount();
    mount(api(bankRoutes()), <BankAccountScreen pickPhoto={picker()} />, 'ar-TN');
    expect(screen.getByText('الحساب البنكي (RIB)')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('rib helpers', () => {
  it('accepts a 20-digit RIB and a TN IBAN and refuses the rest', () => {
    expect(isValidRib('08 006 0123456789012 34')).toBe(true);
    expect(isValidRib('TN59 0800 6012 3456 7890 1234')).toBe(true);
    expect(isValidRib('0800601234')).toBe(false);
    expect(isValidRib('FR7630006000011234567890189')).toBe(false);
  });

  it('compares names ignoring accents, order and particles', () => {
    expect(holderLooksLikeProfile('Ben Salah Hamdi', 'Hamdi')).toBe(true);
    expect(holderLooksLikeProfile('Hédi Trabelsi', 'Hedi')).toBe(true);
    expect(holderLooksLikeProfile('Sami Trabelsi', 'Hamdi')).toBe(false);
  });
});

describe('UpgradeProofScreen (SC-09)', () => {
  const proofRoutes = (status: unknown = STATUS_L1, extra: Routes = {}): Routes => ({
    'GET /v1/kyc/status': () => json(status),
    'GET /v1/orders': () => json({ items: [{ id: 'o1' }, { id: 'o2' }], next_cursor: null }),
    'POST /v1/uploads/intents': () => json(INTENT, 201),
    'POST /v1/kyc/documents': () => json(item('ACTIVITY_PROOF', 'UPLOADED'), 201),
    'POST /v1/kyc/submit': () =>
      json(
        {
          ...STATUS_L1,
          review_status: 'SUBMITTED',
          checklist: [item('ACTIVITY_PROOF', 'UPLOADED')],
        },
        202,
      ),
    ...extra,
  });

  it('shows "2 of 3 orders released with no dispute" and what is missing', async () => {
    const fetchMock = api(proofRoutes());
    mount(fetchMock, <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('progress-text')).toBeTruthy());
    expect(text('progress-text')).toBe('2 of 3 orders released with no dispute');
    expect(text('progress-missing')).toContain('1 more released orders');
    expect(screen.getByTestId('progress-bar').getAttribute('aria-valuenow')).toBe('2');
    const [orders] = calls(fetchMock, 'GET', '/v1/orders');
    expect(new URL(orders!.url).searchParams.get('state')).toBe('RELEASED');
  });

  it('uploads the proof as ACTIVITY_PROOF and then sends the file for review', async () => {
    const fetchMock = api(proofRoutes());
    mount(fetchMock, <UpgradeProofScreen pickPhoto={picker()} putFile={putOk()} />);
    await waitFor(() => expect(screen.getByTestId('proof-take')).toBeTruthy());
    fireEvent.click(screen.getByTestId('proof-take'));
    await waitFor(() => expect(screen.getByTestId('proof-upload-button')).toBeTruthy());
    fireEvent.click(screen.getByTestId('proof-upload-button'));
    await waitFor(() => expect(screen.getByTestId('proof-sent')).toBeTruthy());
    expect(text('proof-sent')).toBe('Your proof was sent for review.');

    const [doc] = calls(fetchMock, 'POST', '/v1/kyc/documents');
    expect(JSON.parse(await doc!.clone().text())).toEqual({
      kind: 'ACTIVITY_PROOF',
      upload_id: INTENT.upload_id,
    });
    expect(doc?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(calls(fetchMock, 'POST', '/v1/kyc/submit')).toHaveLength(1);
  });

  it('keeps the added proof and retries only the sending, with the same key', async () => {
    let n = 0;
    const fetchMock = api(
      proofRoutes(STATUS_L1, {
        'POST /v1/kyc/submit': () =>
          ++n === 1
            ? problem(500, 'internal_error')
            : json({ ...STATUS_L1, level: 'L2', next_level: 'L3', checklist: [] }, 202),
      }),
    );
    mount(fetchMock, <UpgradeProofScreen pickPhoto={picker()} putFile={putOk()} />);
    await waitFor(() => expect(screen.getByTestId('proof-take')).toBeTruthy());
    fireEvent.click(screen.getByTestId('proof-take'));
    await waitFor(() => expect(screen.getByTestId('proof-upload-button')).toBeTruthy());
    fireEvent.click(screen.getByTestId('proof-upload-button'));
    await waitFor(() => expect(screen.getByTestId('proof-not-sent')).toBeTruthy());
    expect(screen.getByTestId('proof-submit-error')).toBeTruthy();

    fireEvent.click(screen.getByTestId('proof-send'));
    await waitFor(() => expect(screen.getByTestId('proof-sent')).toBeTruthy());
    expect(text('proof-sent')).toBe('You are now at level 2. Your limits are higher.');
    const [first, second] = calls(fetchMock, 'POST', '/v1/kyc/submit');
    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
    expect(calls(fetchMock, 'POST', '/v1/kyc/documents')).toHaveLength(1);
  });

  it('shows that the proof is waiting for the team when it is already uploaded', async () => {
    const status = {
      ...STATUS_L1,
      review_status: 'SUBMITTED',
      checklist: [item('ACTIVITY_PROOF', 'UPLOADED')],
    };
    mount(api(proofRoutes(status)), <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('proof-waiting')).toBeTruthy());
    expect(screen.queryByTestId('proof-take')).toBeNull();
  });

  it('shows the company document step at level 3 without the orders progress', async () => {
    const status = {
      level: 'L2',
      next_level: 'L3',
      review_status: 'DRAFT',
      submitted_at: null,
      checklist: [item('COMPANY_DOCUMENT', 'MISSING')],
    };
    const fetchMock = api(proofRoutes(status));
    mount(fetchMock, <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('proof-card')).toBeTruthy());
    expect(text('proof-card')).toContain('Company or tax document');
    expect(screen.queryByTestId('progress-card')).toBeNull();
    expect(calls(fetchMock, 'GET', '/v1/orders')).toHaveLength(0);
  });

  it('asks to finish identity first when identity items are still needed', async () => {
    const status = {
      level: 'L0',
      next_level: 'L1',
      review_status: 'NOT_STARTED',
      submitted_at: null,
      checklist: [item('ID_FRONT', 'MISSING')],
    };
    mount(api(proofRoutes(status)), <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('proof-identity-first')).toBeTruthy());
  });

  it('says nothing more is needed at the highest level', async () => {
    const status = {
      level: 'L3',
      next_level: null,
      review_status: 'APPROVED',
      submitted_at: null,
      checklist: [],
    };
    mount(api(proofRoutes(status)), <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('proof-top')).toBeTruthy());
  });

  it('shows the rejected reason and allows a new upload', async () => {
    const status = {
      ...STATUS_L1,
      review_status: 'REJECTED',
      checklist: [item('ACTIVITY_PROOF', 'REJECTED', 'error.kyc_unreadable')],
    };
    mount(api(proofRoutes(status)), <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('proof-rejected')).toBeTruthy());
    expect(text('proof-rejected')).toContain('Retake the photo in good light');
    expect(screen.getByTestId('proof-take')).toBeTruthy();
  });

  it('keeps the upload usable when the order count fails, and retries only the count', async () => {
    let n = 0;
    const fetchMock = api(
      proofRoutes(STATUS_L1, {
        'GET /v1/orders': () =>
          ++n === 1 ? problem(500, 'x') : json({ items: [{}, {}, {}], next_cursor: null }),
      }),
    );
    mount(fetchMock, <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('progress-error')).toBeTruthy());
    expect(screen.getByTestId('proof-take')).toBeTruthy();
    fireEvent.click(screen.getByTestId('progress-retry'));
    await waitFor(() =>
      expect(text('progress-text')).toBe('3 of 3 orders released with no dispute'),
    );
    expect(screen.queryByTestId('progress-missing')).toBeNull();
    expect(calls(fetchMock, 'GET', '/v1/kyc/status')).toHaveLength(1);
  });

  it('says there is no internet when the status cannot load, and retries', async () => {
    let online = false;
    const fetchMock = vi.fn(async (input: Request) => {
      if (!online) throw new TypeError('network');
      return api(proofRoutes())(input);
    });
    mount(fetchMock, <UpgradeProofScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('proof-error')).toBeTruthy());
    expect(text('proof-error')).toContain('No internet');
    online = true;
    fireEvent.click(screen.getByTestId('proof-retry'));
    await waitFor(() => expect(screen.getByTestId('proof-card')).toBeTruthy());
  });

  it('renders in French and darija', async () => {
    const view = mount(api(proofRoutes()), <UpgradeProofScreen pickPhoto={picker()} />, 'fr');
    await waitFor(() => expect(screen.getByTestId('progress-text')).toBeTruthy());
    expect(text('progress-text')).toBe('2 commandes sur 3 versées sans litige');
    view.unmount();
    mount(api(proofRoutes()), <UpgradeProofScreen pickPhoto={picker()} />, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('progress-text')).toBeTruthy());
    expect(text('progress-text')).toBe('2 من 3 طلبات تخلّصت من غير نزاع');
  });
});

describe('ProfileBasicsScreen (SC-04)', () => {
  const basicsRoutes = (extra: Routes = {}): Routes => ({
    'GET /v1/me': () => json(PROFILE),
    'PATCH /v1/me': () => json(PROFILE),
    ...extra,
  });

  it('prefills the name, lists the allowed groups and explains a prohibited choice with a way out', async () => {
    mount(api(basicsRoutes()), <ProfileBasicsScreen />);
    await waitFor(() => expect(screen.getByTestId('field-first-name')).toBeTruthy());
    expect((screen.getByTestId('field-first-name') as HTMLInputElement).value).toBe('Hamdi');
    expect(screen.getByTestId('activity-textiles')).toBeTruthy();

    fireEvent.click(screen.getByTestId('activity-no-alcohol_tobacco'));
    expect(text('activity-prohibited')).toContain(
      'Alcohol or tobacco cannot be sold with Wassla Pay',
    );
    fireEvent.click(screen.getByTestId('activity-choose-other'));
    expect(screen.queryByTestId('activity-prohibited')).toBeNull();
    expect(screen.getByTestId('activity-textiles').getAttribute('aria-checked')).toBe('false');
  });

  it('refuses to continue with a prohibited activity, a missing activity or wilaya, and a blank name', async () => {
    const fetchMock = api(
      basicsRoutes({ 'GET /v1/me': () => json({ ...PROFILE, governorate: '' }) }),
    );
    mount(fetchMock, <ProfileBasicsScreen />);
    await waitFor(() => expect(screen.getByTestId('field-first-name')).toBeTruthy());

    fireEvent.change(screen.getByTestId('field-first-name'), { target: { value: ' ' } });
    fireEvent.blur(screen.getByTestId('field-first-name'));
    expect(screen.getByText('Enter your first name.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('field-first-name'), { target: { value: 'Hamdi' } });
    expect(screen.queryByText('Enter your first name.')).toBeNull();

    fireEvent.click(screen.getByTestId('basics-continue'));
    expect(screen.getByText('Choose what you sell.')).toBeTruthy();
    expect(screen.getByText('Choose your wilaya.')).toBeTruthy();

    fireEvent.click(screen.getByTestId('activity-no-weapons'));
    fireEvent.click(screen.getByTestId('basics-continue'));
    expect(screen.getByText(/Choose another activity to continue/)).toBeTruthy();
    expect(calls(fetchMock, 'PATCH', '/v1/me')).toHaveLength(0);
  });

  it('saves name, activity and wilaya in one PATCH with an idempotency key, reused on retry', async () => {
    let n = 0;
    const onDone = vi.fn();
    const fetchMock = api(
      basicsRoutes({
        'PATCH /v1/me': () => (++n === 1 ? problem(500, 'internal_error') : json(PROFILE)),
      }),
    );
    mount(fetchMock, <ProfileBasicsScreen onDone={onDone} />);
    await waitFor(() => expect(screen.getByTestId('field-first-name')).toBeTruthy());
    fireEvent.click(screen.getByTestId('activity-ceramics'));
    fireEvent.click(screen.getByTestId('wilaya-toggle'));
    fireEvent.click(screen.getByTestId('wilaya-Sfax'));
    fireEvent.click(screen.getByTestId('basics-continue'));
    await waitFor(() => expect(screen.getByTestId('basics-save-error')).toBeTruthy());
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('basics-continue'));
    await waitFor(() => expect(onDone).toHaveBeenCalled());

    const [first, second] = calls(fetchMock, 'PATCH', '/v1/me');
    expect(JSON.parse(await first!.clone().text())).toEqual({
      display_name: 'Hamdi',
      activity_type: 'ceramics',
      governorate: 'Sfax',
    });
    expect(first?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });

  it('shows a skeleton, then an error with retry, and an offline message', async () => {
    let n = 0;
    mount(
      api(basicsRoutes({ 'GET /v1/me': () => (++n === 1 ? problem(500, 'x') : json(PROFILE)) })),
      <ProfileBasicsScreen />,
    );
    expect(screen.getByTestId('basics-loading')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('basics-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('basics-retry'));
    await waitFor(() => expect(screen.getByTestId('field-first-name')).toBeTruthy());
    cleanup();

    const offline = vi.fn(async () => {
      throw new TypeError('network');
    });
    mount(offline, <ProfileBasicsScreen />);
    await waitFor(() => expect(screen.getByTestId('basics-error')).toBeTruthy());
    expect(text('basics-error')).toContain('No internet');
  });

  it('renders in French and darija with radio roles and right-to-left layout', async () => {
    const view = mount(api(basicsRoutes()), <ProfileBasicsScreen />, 'fr');
    await waitFor(() => expect(screen.getByTestId('field-first-name')).toBeTruthy());
    expect(screen.getByText('Parlez-nous de vous')).toBeTruthy();
    expect(screen.getByTestId('activity-textiles').textContent).toContain('Textiles');
    view.unmount();

    mount(api(basicsRoutes()), <ProfileBasicsScreen />, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('field-first-name')).toBeTruthy());
    expect(screen.getByTestId('activity-textiles').getAttribute('role')).toBe('radio');
    expect(screen.getByTestId('activity-textiles').textContent).toContain('نسيج');
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});

describe('BusinessProfileScreen (SC-45)', () => {
  const BUSINESS = {
    display_name: 'Hamdi',
    activity: 'Clothing',
    wilaya: 'Tunis',
    business_name: null,
    photo_url: null,
  };
  const businessRoutes = (extra: Routes = {}): Routes => ({
    'GET /v1/me/business': () => json(BUSINESS),
    'PATCH /v1/me/business': (_request, body) => json({ ...BUSINESS, ...(body as object) }),
    'POST /v1/uploads/intents': () => json(INTENT, 201),
    ...extra,
  });

  it('shows the details, keeps save off until something changes, and shows an unknown stored activity as is', async () => {
    mount(api(businessRoutes()), <BusinessProfileScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('field-display-name')).toBeTruthy());
    expect((screen.getByTestId('field-display-name') as HTMLInputElement).value).toBe('Hamdi');
    expect(text('activity-current')).toBe('Current: Clothing');
    expect(text('wilaya-toggle')).toContain('Tunis');
    expect(screen.getByTestId('save-business').getAttribute('aria-disabled')).toBe('true');
  });

  it('saves only the changed fields with an idempotency key and shows the saved profile', async () => {
    const fetchMock = api(businessRoutes());
    mount(fetchMock, <BusinessProfileScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('field-business-name')).toBeTruthy());
    fireEvent.change(screen.getByTestId('field-business-name'), {
      target: { value: 'Atelier Hamdi' },
    });
    fireEvent.click(screen.getByTestId('save-business'));
    await waitFor(() => expect(screen.getByTestId('business-saved')).toBeTruthy());

    const [request] = calls(fetchMock, 'PATCH', '/v1/me/business');
    expect(JSON.parse(await request!.clone().text())).toEqual({ business_name: 'Atelier Hamdi' });
    expect(request?.headers.get('Idempotency-Key')?.length).toBeGreaterThanOrEqual(8);
    expect((screen.getByTestId('field-business-name') as HTMLInputElement).value).toBe(
      'Atelier Hamdi',
    );
  });

  it('sends null to clear the business name', async () => {
    const fetchMock = api(
      businessRoutes({ 'GET /v1/me/business': () => json({ ...BUSINESS, business_name: 'Old' }) }),
    );
    mount(fetchMock, <BusinessProfileScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('field-business-name')).toBeTruthy());
    fireEvent.change(screen.getByTestId('field-business-name'), { target: { value: '' } });
    fireEvent.click(screen.getByTestId('save-business'));
    await waitFor(() => expect(calls(fetchMock, 'PATCH', '/v1/me/business')).toHaveLength(1));
    expect(
      JSON.parse(await calls(fetchMock, 'PATCH', '/v1/me/business')[0]!.clone().text()),
    ).toEqual({
      business_name: null,
    });
  });

  it('refuses a blank name and a prohibited activity without calling the server', async () => {
    const fetchMock = api(businessRoutes());
    mount(fetchMock, <BusinessProfileScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('field-display-name')).toBeTruthy());
    fireEvent.change(screen.getByTestId('field-display-name'), { target: { value: '' } });
    fireEvent.blur(screen.getByTestId('field-display-name'));
    expect(screen.getByText('Enter your first name.')).toBeTruthy();
    fireEvent.change(screen.getByTestId('field-display-name'), { target: { value: 'Hamdi B' } });
    fireEvent.click(screen.getByTestId('activity-no-live_animals'));
    fireEvent.click(screen.getByTestId('save-business'));
    expect(screen.getByText(/Choose another activity to continue/)).toBeTruthy();
    expect(calls(fetchMock, 'PATCH', '/v1/me/business')).toHaveLength(0);
  });

  it('uploads a new business photo and sends its upload id', async () => {
    const fetchMock = api(businessRoutes());
    mount(fetchMock, <BusinessProfileScreen pickPhoto={picker()} putFile={putOk()} />);
    await waitFor(() => expect(screen.getByTestId('business-photo-pick')).toBeTruthy());
    fireEvent.click(screen.getByTestId('business-photo-pick'));
    await waitFor(() => expect(screen.getByTestId('business-photo-added')).toBeTruthy());
    fireEvent.click(screen.getByTestId('save-business'));
    await waitFor(() => expect(screen.getByTestId('business-saved')).toBeTruthy());

    const [intent] = calls(fetchMock, 'POST', '/v1/uploads/intents');
    expect(JSON.parse(await intent!.clone().text()).purpose).toBe('business_photo');
    const [patch] = calls(fetchMock, 'PATCH', '/v1/me/business');
    expect(JSON.parse(await patch!.clone().text())).toEqual({ photo_upload_id: INTENT.upload_id });
  });

  it('keeps the changes and says nothing was changed when saving fails, then retries with the same key', async () => {
    let n = 0;
    const fetchMock = api(
      businessRoutes({
        'PATCH /v1/me/business': (_r, body) =>
          ++n === 1 ? problem(500, 'internal_error') : json({ ...BUSINESS, ...(body as object) }),
      }),
    );
    mount(fetchMock, <BusinessProfileScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('field-business-name')).toBeTruthy());
    fireEvent.change(screen.getByTestId('field-business-name'), { target: { value: 'Atelier' } });
    fireEvent.click(screen.getByTestId('save-business'));
    await waitFor(() => expect(screen.getByTestId('business-save-error')).toBeTruthy());
    expect(text('business-save-error')).toBe('We could not save. Nothing was changed. Try again.');
    expect((screen.getByTestId('field-business-name') as HTMLInputElement).value).toBe('Atelier');
    fireEvent.click(screen.getByTestId('save-business'));
    await waitFor(() => expect(screen.getByTestId('business-saved')).toBeTruthy());
    const [first, second] = calls(fetchMock, 'PATCH', '/v1/me/business');
    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });

  it('shows a loading state, an error with retry, and an offline message', async () => {
    let n = 0;
    mount(
      api(
        businessRoutes({
          'GET /v1/me/business': () => (++n === 1 ? problem(500, 'x') : json(BUSINESS)),
        }),
      ),
      <BusinessProfileScreen pickPhoto={picker()} />,
    );
    expect(screen.getByTestId('business-loading')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('business-error')).toBeTruthy());
    fireEvent.click(screen.getByTestId('business-retry'));
    await waitFor(() => expect(screen.getByTestId('field-display-name')).toBeTruthy());
    cleanup();

    const offline = vi.fn(async () => {
      throw new TypeError('network');
    });
    mount(offline, <BusinessProfileScreen pickPhoto={picker()} />);
    await waitFor(() => expect(screen.getByTestId('business-error')).toBeTruthy());
    expect(text('business-error')).toContain('No internet');
  });

  it('renders in French and darija', async () => {
    const view = mount(api(businessRoutes()), <BusinessProfileScreen pickPhoto={picker()} />, 'fr');
    await waitFor(() => expect(screen.getByTestId('field-display-name')).toBeTruthy());
    expect(screen.getByText('Profil et activité')).toBeTruthy();
    expect(text('wilaya-toggle')).toContain('Tunis');
    view.unmount();
    mount(api(businessRoutes()), <BusinessProfileScreen pickPhoto={picker()} />, 'ar-TN');
    await waitFor(() => expect(screen.getByTestId('field-display-name')).toBeTruthy());
    expect(screen.getByText('البروفيل و المشروع')).toBeTruthy();
    expect(document.querySelector('[style*="direction: rtl"]')).not.toBeNull();
  });
});
