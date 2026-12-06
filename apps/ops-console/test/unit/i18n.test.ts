import { describe, expect, it } from 'vitest';
import {
  OpsSessionManager,
  formatOpsDate,
  localizeDates,
  renderOpsShell,
  translateText,
} from '../../src/index.js';

const NOW = new Date('2026-12-06T10:00:00.000Z');
const session = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-1',
  role: 'ops_agent',
});

describe('ops i18n', () => {
  it('translates shell copy to French', () => {
    expect(translateText('Sign out', 'fr')).toBe('Déconnexion');
    expect(translateText('Sign out', 'en')).toBe('Sign out');
  });

  it('localizes dates to Africa/Tunis and keeps UTC on hover', () => {
    const html = localizeDates('2026-12-06T10:00:00.000Z', 'fr');
    expect(html).toContain('<time datetime="2026-12-06T10:00:00.000Z"');
    expect(html).toContain('title="UTC 2026-12-06T10:00:00.000Z"');
    expect(html).not.toContain('>2026-12-06T10:00:00.000Z<');
    expect(formatOpsDate(new Date('2026-12-06T10:00:00.000Z'), 'fr')).not.toContain('T10:');
  });

  it('renders the shell in French with the right lang and nav', () => {
    const html = renderOpsShell({
      session,
      environment: 'sandbox',
      activeSection: 'orders',
      locale: 'fr',
      now: NOW,
    });
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('Déconnexion');
    expect(html).toContain('Commandes');
    expect(html).toContain('Aller au contenu');
  });

  it('keeps English as the default', () => {
    const html = renderOpsShell({
      session,
      environment: 'sandbox',
      activeSection: 'orders',
      now: NOW,
    });
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('Sign out');
  });
});
