import { describe, expect, it } from 'vitest';
import { createWasslaClient } from '@wassla/api-client';
import {
  addShipment,
  appealDispute,
  declareDelivery,
  fetchDispute,
  fetchDisputes,
  respondToDispute,
} from '../src/features/fulfilment/fulfilment-api';

/**
 * Smoke run against the Prism mock of the whole contract. Skipped unless PRISM_PORT is set:
 *   PRISM_PORT=4023 vitest run test/fulfilment-smoke
 */
const port = process.env['PRISM_PORT'];
const ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a502';
const KEY = '018f0f47-6a1e-7c55-9f31-3f0a4f24a901';

describe.skipIf(!port)('fulfilment operations against the mock', () => {
  const client = () =>
    createWasslaClient({ baseUrl: `http://127.0.0.1:${port}`, accessToken: 'x' });

  it('lists and reads disputes in the shape the screens expect', async () => {
    const list = await fetchDisputes(client(), 'en');
    expect(list).toMatchObject({ ok: true });
    const detail = await fetchDispute(client(), ID, 'en');
    expect(detail.ok).toBe(true);
    if (detail.ok) {
      expect(typeof detail.value.response_due_at).toBe('string');
      expect(Array.isArray(detail.value.timeline)).toBe(true);
      expect(typeof detail.value.can_respond).toBe('boolean');
    }
  });

  it('accepts a shipment and a delivery declaration', async () => {
    const shipped = await addShipment(
      client(),
      ID,
      { carrier: 'ARAMEX', tracking_number: '1234567890' },
      KEY,
      'en',
    );
    expect(shipped.ok).toBe(true);
    const declared = await declareDelivery(client(), ID, { proof_upload_ids: [] }, KEY, 'en');
    expect(declared.ok).toBe(true);
  });

  it('accepts a reply and an appeal', async () => {
    const reply = await respondToDispute(
      client(),
      ID,
      { choice: 'DISAGREE', text: 'x' },
      KEY,
      'en',
    );
    expect(reply.ok).toBe(true);
    const appeal = await appealDispute(client(), ID, { text: 'y'.repeat(60) }, KEY, 'en');
    expect(appeal.ok).toBe(true);
  });
});
