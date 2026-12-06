import { describe, expect, it } from 'vitest';
import {
  canSeeSandboxPanel,
  handleSandboxAction,
  renderSandboxPanel,
  type SandboxControls,
} from '../../src/index.js';

const date = new Date('2026-12-06T10:00:00.000Z');

describe('sandbox panel visibility', () => {
  it('is visible only with simulation on and the sandbox permission', () => {
    expect(canSeeSandboxPanel('sandbox_operator', true)).toBe(true);
    expect(canSeeSandboxPanel('admin', true)).toBe(true);
    expect(canSeeSandboxPanel('sandbox_operator', false)).toBe(false);
    expect(canSeeSandboxPanel('ops_agent', true)).toBe(false);
  });

  it('shows the clock mode and simulated date', () => {
    const html = renderSandboxPanel({
      role: 'sandbox_operator',
      simulationMode: true,
      clockMode: 'ACCELERATED',
      simulatedDate: date,
    });
    expect(html).toContain('Sandbox controls');
    expect(html).toContain('ACCELERATED');
    expect(html).toContain(date.toISOString());
  });

  it('renders nothing when hidden', () => {
    expect(
      renderSandboxPanel({
        role: 'ops_agent',
        simulationMode: true,
        clockMode: 'REAL',
        simulatedDate: null,
      }),
    ).toBe('');
  });
});

describe('sandbox actions', () => {
  it('advances the clock and writes an audit entry', async () => {
    const calls: number[] = [];
    const audit: string[] = [];
    const controls: SandboxControls = {
      advanceClock: async (minutes) => {
        calls.push(minutes);
      },
      forcePartnerOutcome: async () => undefined,
      resetToSeed: async () => undefined,
    };

    const result = await handleSandboxAction({
      role: 'sandbox_operator',
      controls,
      audit: {
        record: async (entry) => {
          audit.push(entry.action);
          return { id: 'audit-1' };
        },
      },
      staffId: 'staff-1',
      action: 'advance',
      form: { minutes: '60' },
    });
    expect(result.ok).toBe(true);
    expect(calls).toEqual([60]);
    expect(audit).toEqual(['sandbox.control']);
  });

  it('refuses a role without the sandbox permission', async () => {
    const controls: SandboxControls = {
      advanceClock: async () => undefined,
      forcePartnerOutcome: async () => undefined,
      resetToSeed: async () => undefined,
    };
    await expect(
      handleSandboxAction({
        role: 'ops_agent',
        controls,
        audit: { record: async () => ({ id: 'x' }) },
        staffId: 'staff-1',
        action: 'reset',
        form: {},
      }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('rejects an invalid advance value', async () => {
    const result = await handleSandboxAction({
      role: 'sandbox_operator',
      controls: {
        advanceClock: async () => undefined,
        forcePartnerOutcome: async () => undefined,
        resetToSeed: async () => undefined,
      },
      audit: { record: async () => ({ id: 'x' }) },
      staffId: 'staff-1',
      action: 'advance',
      form: { minutes: '-5' },
    });
    expect(result.ok).toBe(false);
  });
});
