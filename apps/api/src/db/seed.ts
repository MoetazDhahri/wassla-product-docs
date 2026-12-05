import type { Pool } from 'pg';
import { withTransaction } from './client.js';

export const DEMO_SEED = 'demo-v1';

const DEMO_SELLER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a103';
const DEMO_STAFF_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a104';
const DEMO_KYC_CASE_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a801';
const DEMO_DISPUTE_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a601';
const DEMO_ORDER_ID = '018f0f47-6a1e-7c55-9f31-3f0a4f24a502';

/**
 * Synthetic demo data only. Safe to run repeatedly; every write is an upsert or
 * guarded insert. Product secrets and real personal data never go here.
 */
export async function seedDemoData(pool: Pool): Promise<void> {
  await withTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO platform.app_metadata (key, value)
       VALUES
         ('simulation_mode', 'true'::jsonb),
         ('clock_mode', '"ACCELERATED"'::jsonb),
         ('demo_version', '1'::jsonb)
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value, updated_at = now()`,
    );

    await client.query(
      `INSERT INTO auth.users (id, phone_e164, display_name, language, kyc_level)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE
         SET display_name = EXCLUDED.display_name,
             language = EXCLUDED.language,
             kyc_level = EXCLUDED.kyc_level,
             updated_at = now()`,
      [DEMO_SELLER_ID, '+21620000000', 'Hamdi', 'ar-TN', 'L1'],
    );

    await client.query(
      `INSERT INTO ops.staff (id, phone_e164, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE
         SET role = EXCLUDED.role,
             status = 'active'`,
      [DEMO_STAFF_ID, '+21620000001', 'ops_reviewer'],
    );

    await client.query(
      `INSERT INTO kyc.cases (id, user_id, level, status, submitted_at)
       VALUES ($1, $2, 'L1', 'SUBMITTED', now() - interval '9 hours')
       ON CONFLICT (id) DO UPDATE
         SET status = EXCLUDED.status,
             submitted_at = EXCLUDED.submitted_at,
             updated_at = now()`,
      [DEMO_KYC_CASE_ID, DEMO_SELLER_ID],
    );

    await client.query(
      `INSERT INTO disputes.disputes
         (id, order_id, buyer_contact, reason, text, state, opened_at, response_due_at, decision_deadline)
       VALUES ($1, $2, $3, 'NOT_RECEIVED', $4, 'OPEN', now(), now() + interval '72 hours', now() + interval '5 days')
       ON CONFLICT (id) DO UPDATE
         SET state = EXCLUDED.state,
             response_due_at = EXCLUDED.response_due_at,
             decision_deadline = EXCLUDED.decision_deadline,
             updated_at = now()`,
      [
        DEMO_DISPUTE_ID,
        DEMO_ORDER_ID,
        'buyer@example.com',
        'Colis non reçu (données de démonstration).',
      ],
    );

    await client.query(
      `INSERT INTO audit.entries (actor_type, actor_id, action, subject_type, subject_id, outcome, summary)
       SELECT 'system', NULL, 'seed.demo', 'seller', $1, 'success', 'Synthetic demo seed'
       WHERE NOT EXISTS (
         SELECT 1 FROM audit.entries WHERE action = 'seed.demo' AND subject_id = $1
       )`,
      [DEMO_SELLER_ID],
    );

    await client.query(
      `INSERT INTO platform.seed_runs (seed_name)
       VALUES ($1)
       ON CONFLICT (seed_name) DO UPDATE SET applied_at = now()`,
      [DEMO_SEED],
    );
  });
}
