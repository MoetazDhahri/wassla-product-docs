import { describe, expect, it } from 'vitest';
import { canOpenSection, navigationFor } from '../../src/index.js';

function ids(role: Parameters<typeof navigationFor>[0]): string[] {
  return navigationFor(role).map((item) => item.id);
}

describe('role-based navigation', () => {
  it('gives every staff member the overview', () => {
    for (const role of [
      'support',
      'ops_agent',
      'ops_reviewer',
      'compliance',
      'admin',
      'sandbox_operator',
    ] as const) {
      expect(ids(role)).toContain('overview');
    }
  });

  it('limits the Ops agent to queues and seller lookup', () => {
    expect(ids('ops_agent')).toEqual([
      'overview',
      'orders',
      'disputes',
      'chargebacks',
      'verification',
      'sellers',
      'wallet',
      'support',
      'manual_review',
    ]);
    expect(canOpenSection('ops_agent', 'audit')).toBe(false);
    expect(canOpenSection('ops_agent', 'roles')).toBe(false);
  });

  it('shows compliance the KYC, risk, seller and audit sections', () => {
    expect(ids('compliance')).toEqual([
      'overview',
      'verification',
      'sellers',
      'wallet',
      'support',
      'manual_review',
      'audit',
    ]);
  });

  it('shows support only read queues', () => {
    expect(ids('support')).toEqual([
      'overview',
      'orders',
      'disputes',
      'chargebacks',
      'sellers',
      'wallet',
      'support',
    ]);
  });

  it('gives admin every section and sandbox the controls only', () => {
    expect(ids('admin')).toHaveLength(12);
    expect(ids('sandbox_operator')).toEqual(['overview', 'sandbox']);
  });
});
