import { describe, expect, it } from 'vitest';
import {
  OpsAiHelperService,
  OpsSessionManager,
  renderAiHelperPanel,
  type AiHelperSource,
  type AiRecommendation,
} from '../../src/index.js';

const NOW = new Date('2026-12-06T10:00:00.000Z');
const reviewer = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-1',
  role: 'ops_reviewer',
});
const support = new OpsSessionManager(() => NOW).start({
  staffId: 'staff-2',
  role: 'support',
});

const recommendation: AiRecommendation = {
  kind: 'dispute',
  caseId: 'dsp-1',
  model: 'helper-v0',
  generatedAt: NOW,
  summary: 'Buyer says the parcel arrived empty.',
  recommendation: 'Ask the seller for the packing photo before deciding.',
  evidence: ['Order WSL-7F2K9Q', 'Courier photo <script>alert(1)</script>'],
  confidence: 0.72,
};

function source(overrides: Partial<AiHelperSource> = {}): AiHelperSource {
  return {
    disputeHelper: async () => recommendation,
    kycPrecheck: async () => null,
    ...overrides,
  };
}

function service(overrides: Partial<AiHelperSource> = {}): {
  ai: OpsAiHelperService;
  actions: string[];
} {
  const actions: string[] = [];
  return {
    actions,
    ai: new OpsAiHelperService(source(overrides), {
      record: async (entry) => {
        actions.push(entry.action);
        return { id: `audit-${actions.length}` };
      },
    }),
  };
}

describe('ops AI helper panels', () => {
  it('labels the recommendation as AI-generated and escapes document text', () => {
    const html = renderAiHelperPanel({
      kind: 'dispute',
      caseId: 'dsp-1',
      recommendation,
    });
    expect(html).toContain('AI-generated recommendation');
    expect(html).toContain('not a decision');
    expect(html).toContain('Ask the seller for the packing photo');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('data-ai-output="read-only"');
  });

  it('keeps the case usable when the helper is unavailable', async () => {
    const { ai } = service({
      disputeHelper: async () => {
        throw new Error('model offline');
      },
    });
    await expect(
      ai.disputeRecommendation({ caseId: 'dsp-1', staffId: reviewer.staffId, role: reviewer.role }),
    ).resolves.toBeNull();
    const html = renderAiHelperPanel({ kind: 'dispute', caseId: 'dsp-1', recommendation: null });
    expect(html).toContain('The AI helper is unavailable');
    expect(html).toContain('The case is unchanged');
  });

  it('audits accept, edit and ignore without changing the decision', async () => {
    const { ai, actions } = service();
    await ai.recordChoice({
      kind: 'dispute',
      caseId: 'dsp-1',
      staffId: reviewer.staffId,
      role: reviewer.role,
      choice: 'ACCEPTED',
    });
    await ai.recordChoice({
      kind: 'dispute',
      caseId: 'dsp-1',
      staffId: reviewer.staffId,
      role: reviewer.role,
      choice: 'EDITED',
      editedText: 'Check the packing photo first.',
    });
    await ai.recordChoice({
      kind: 'dispute',
      caseId: 'dsp-1',
      staffId: reviewer.staffId,
      role: reviewer.role,
      choice: 'IGNORED',
    });
    expect(actions).toEqual(['ai.helper.accepted', 'ai.helper.edited', 'ai.helper.ignored']);
  });

  it('refuses an edit without text and a role without case access', async () => {
    const { ai } = service();
    await expect(
      ai.recordChoice({
        kind: 'dispute',
        caseId: 'dsp-1',
        staffId: reviewer.staffId,
        role: reviewer.role,
        choice: 'EDITED',
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });

    await expect(
      ai.kycPrecheck({ caseId: 'kyc-1', staffId: support.staffId, role: support.role }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
});
