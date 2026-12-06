import type { AiHelperKind, AiRecommendation } from './types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function actionBase(kind: AiHelperKind): string {
  return kind === 'kyc' ? 'kyc' : 'disputes';
}

/**
 * P2-042: the panel is clearly AI-generated, is rendered as read-only data and
 * never pre-fills the decision form. Buyer/document text is escaped, so it
 * cannot inject markup or trigger an action (`BR-AI-04`/`BR-AI-05`).
 */
export function renderAiHelperPanel(input: {
  kind: AiHelperKind;
  caseId: string;
  recommendation: AiRecommendation | null;
}): string {
  const title = input.kind === 'kyc' ? 'KYC pre-check' : 'Dispute helper';
  if (!input.recommendation) {
    return `<section class="card" aria-labelledby="ai-${escapeHtml(input.kind)}-title">
      <h2 id="ai-${escapeHtml(input.kind)}-title">${escapeHtml(title)}</h2>
      <p class="muted">The AI helper is unavailable. The case is unchanged and can be reviewed normally.</p>
    </section>`;
  }
  const recommendation = input.recommendation;
  const base = actionBase(recommendation.kind);
  const caseId = escapeHtml(input.caseId);
  return `<section class="card" aria-labelledby="ai-${escapeHtml(recommendation.kind)}-title" data-ai-output="read-only">
    <h2 id="ai-${escapeHtml(recommendation.kind)}-title">${escapeHtml(title)}</h2>
    <p class="warning"><strong>AI-generated recommendation</strong> - not a decision. Review the evidence yourself.</p>
    <p class="muted">${escapeHtml(recommendation.model)} - ${escapeHtml(recommendation.generatedAt.toISOString())} - confidence ${Math.round(recommendation.confidence * 100)}%</p>
    <div class="card" aria-readonly="true">
      <h3>Summary</h3>
      <p>${escapeHtml(recommendation.summary)}</p>
      <h3>Recommendation</h3>
      <p>${escapeHtml(recommendation.recommendation)}</p>
      <h3>Evidence considered</h3>
      ${
        recommendation.evidence.length === 0
          ? '<p class="muted">No evidence attached.</p>'
          : `<ul>${recommendation.evidence.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`
      }
    </div>
    <h3>What do you want to do?</h3>
    <form method="post" action="/ops/ai/${escapeHtml(base)}/${caseId}/choice">
      <input type="hidden" name="choice" value="ACCEPTED">
      <button type="submit">Accept as a note</button>
    </form>
    <form method="post" action="/ops/ai/${escapeHtml(base)}/${caseId}/choice">
      <input type="hidden" name="choice" value="EDITED">
      <label for="ai-edit-${caseId}">Edit the note</label>
      <textarea id="ai-edit-${caseId}" name="edited_text" rows="3"></textarea>
      <button type="submit">Save edited note</button>
    </form>
    <form method="post" action="/ops/ai/${escapeHtml(base)}/${caseId}/choice">
      <input type="hidden" name="choice" value="IGNORED">
      <button type="submit">Ignore</button>
    </form>
    <p class="muted">Accepting only saves a note; it never changes the case decision.</p>
  </section>`;
}
