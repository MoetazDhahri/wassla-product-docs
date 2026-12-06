import { describe, expect, it } from 'vitest';
import {
  OpsCaseContext,
  OpsSessionManager,
  renderLoginPage,
  renderOpsSectionPage,
  renderOpsShell,
  simulationBanner,
} from '../../src/index.js';

const NOW = new Date('2026-12-05T10:00:00.000Z');

function session(role: 'ops_agent' | 'admin' = 'ops_agent') {
  const manager = new OpsSessionManager(() => NOW);
  return manager.start({ staffId: 'staff-1', role });
}

describe('simulation banner', () => {
  it('is visible and non-dismissible outside production', () => {
    for (const environment of ['local', 'sandbox', 'staging', 'test'] as const) {
      expect(simulationBanner(environment)).toMatchObject({
        visible: true,
        dismissible: false,
      });
    }
  });

  it('is hidden in production unless simulation is on', () => {
    expect(simulationBanner('production').visible).toBe(false);
    expect(simulationBanner('production', true).visible).toBe(true);
  });
});

describe('Ops shell', () => {
  it('shows only the login page and the banner without a session', () => {
    const html = renderOpsShell({ session: null, environment: 'sandbox', now: NOW });
    expect(html).toContain('Simulation — No real money moves');
    expect(html).toContain('Sign in');
    expect(html).toContain('Send code');
    expect(html).not.toContain('aria-label="Ops sections"');
  });

  it('renders the role-filtered sidebar and the active section', () => {
    const html = renderOpsShell({
      session: session('ops_agent'),
      environment: 'sandbox',
      activeSection: 'orders',
      content: '<h1>Orders</h1>',
      now: NOW,
    });

    expect(html).toContain('Simulation');
    expect(html).toContain('href="/ops/orders" aria-current="page"');
    expect(html).toContain('Verification');
    expect(html).not.toContain('Audit log');
    expect(html).toContain('<h1>Orders</h1>');
  });

  it('returns a 403 layout without seller data for a forbidden section', () => {
    const html = renderOpsShell({
      session: session('ops_agent'),
      environment: 'sandbox',
      activeSection: 'audit',
      content: '<p>secret seller data</p>',
      now: NOW,
    });

    expect(html).toContain('Not authorised');
    expect(html).not.toContain('secret seller data');
  });

  it('returns to sign-in when the idle session expires', () => {
    const html = renderOpsShell({
      session: session('ops_agent'),
      environment: 'sandbox',
      now: new Date(NOW.getTime() + 15 * 60_000),
    });
    expect(html).toContain('Your session expired after 15 idle minutes');
    expect(html).not.toContain('aria-label="Ops sections"');
  });

  it('warns one minute before the idle lock', () => {
    const html = renderOpsShell({
      session: session('ops_agent'),
      environment: 'sandbox',
      now: new Date(NOW.getTime() + 14 * 60_000),
    });
    expect(html).toContain('Your session locks in one minute');
  });

  it('shows no seller data until a case is opened, then clears it on close', () => {
    const caseContext = new OpsCaseContext();
    const base = {
      session: session('ops_agent'),
      environment: 'sandbox' as const,
      activeSection: 'verification' as const,
      caseContext,
      now: NOW,
    };

    const empty = renderOpsSectionPage(base);
    expect(empty).toContain('No seller data is shown until a case is opened.');

    caseContext.open('case-1', {
      sellerId: 'seller-1',
      displayName: 'Amel <script>',
      level: 'L1',
      phoneMasked: '+21••••01',
    });
    const open = renderOpsSectionPage(base);
    expect(open).toContain('Amel &lt;script&gt;');
    expect(open).toContain('seller-1');

    caseContext.close();
    expect(renderOpsSectionPage(base)).not.toContain('seller-1');
  });

  it('renders the login steps with no seller fields', () => {
    const otp = renderLoginPage({
      environment: 'sandbox',
      state: {
        step: 'otp',
        phone: '+21650000001',
        challengeId: 'challenge-1',
        challengeExpiresAt: NOW,
        secondFactorToken: null,
        session: null,
        error: null,
      },
    });
    expect(otp).toContain('Step 2 of 3');
    expect(otp).toContain('+21••••01');
    expect(otp).not.toContain('seller');
  });
});
