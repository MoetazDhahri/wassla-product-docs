import { renderOpsShell } from '../layout.js';
import type { OpsSession } from '../session.js';
import type { OpsEnvironment } from '../simulation.js';
import { renderAiHelperPanel } from '../ai/render.js';
import type { AiRecommendation } from '../ai/types.js';
import type { OpsKycService } from './service.js';
import {
  KYC_APPROVAL_REASONS,
  KYC_REJECTION_REASONS,
  KYC_REASON_LABELS,
  KycReviewError,
  isApprovalReason,
  isReasonForDecision,
  type KycCaseDetail,
  type KycDocumentView,
  type KycReasonCode,
} from './types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatAge(ageMs: number): string {
  const totalMinutes = Math.floor(ageMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function reasonOptions(codes: readonly KycReasonCode[]): string {
  return codes
    .map(
      (code) =>
        `<option value="${code}">${escapeHtml(`${code} — ${KYC_REASON_LABELS[code]}`)}</option>`,
    )
    .join('');
}

function documentCard(document: KycDocumentView): string {
  const link = document.signedUrl
    ? `<a href="${escapeHtml(document.signedUrl.url)}" target="_blank" rel="noopener noreferrer">Open signed link (expires ${escapeHtml(
        document.signedUrl.expiresAt.toISOString(),
      )})</a>`
    : `<span class="muted">Not available until the scan completes.</span>`;

  const review =
    document.reviewStatus === 'PENDING'
      ? `<form method="post" action="/ops/verification/${document.id}/review" class="review">
          <input type="hidden" name="document_id" value="${escapeHtml(document.id)}">
          <label for="decision-${escapeHtml(document.id)}">Decision</label>
          <select id="decision-${escapeHtml(document.id)}" name="decision">
            <option value="APPROVED">Approve</option>
            <option value="REJECTED">Reject</option>
          </select>
          <label for="reason-${escapeHtml(document.id)}">Reason code</label>
          <select id="reason-${escapeHtml(document.id)}" name="reason_code">
            ${reasonOptions(KYC_APPROVAL_REASONS)}
            ${reasonOptions(KYC_REJECTION_REASONS)}
          </select>
          <button type="submit">Record decision</button>
        </form>`
      : `<p class="muted">${escapeHtml(document.reviewStatus)}${
          document.reasonCode ? ` · ${escapeHtml(document.reasonCode)}` : ''
        }</p>`;

  return `<div class="card">
    <h3>${escapeHtml(document.kind)}</h3>
    <p class="muted">Review ${escapeHtml(document.reviewStatus)} · scan ${escapeHtml(
      document.scanStatus,
    )}</p>
    ${link}
    ${review}
  </div>`;
}

function caseHeader(detail: KycCaseDetail): string {
  const overdue = detail.overdue
    ? `<p class="error" role="alert">Overdue: older than the 24-hour Ops target (BR-KYC-01).</p>`
    : '';
  return `<div class="card ${detail.overdue ? 'overdue' : ''}">
    <p><strong>Case ${escapeHtml(detail.caseId)}</strong></p>
    <p class="muted">Seller ${escapeHtml(detail.sellerId)} · ${escapeHtml(detail.level)} · ${escapeHtml(
      detail.status,
    )} · age ${escapeHtml(formatAge(detail.ageMs))}</p>
    ${overdue}
  </div>`;
}

export async function renderKycQueuePage(input: {
  readonly session: OpsSession;
  readonly environment: OpsEnvironment;
  readonly simulationMode?: boolean;
  readonly query: Readonly<Record<string, string | undefined>>;
  readonly service: OpsKycService;
  readonly now?: Date;
}): Promise<string> {
  const status =
    input.query.status === 'SUBMITTED' || input.query.status === 'UNDER_REVIEW'
      ? input.query.status
      : undefined;
  const limit = Number(input.query.limit ?? 25);
  const offset = Number(input.query.offset ?? 0);
  const result = await input.service.list({
    ...(status ? { status } : {}),
    limit: Number.isFinite(limit) ? limit : 25,
    offset: Number.isFinite(offset) ? offset : 0,
    ...(input.now ? { now: input.now } : {}),
  });

  const rows = result.items
    .map(
      (item) => `<tr class="${item.overdue ? 'overdue' : ''}">
        <td><a href="/ops/verification/${escapeHtml(item.caseId)}">${escapeHtml(item.caseId)}</a></td>
        <td>${escapeHtml(item.sellerId)}</td>
        <td>${escapeHtml(item.level)}</td>
        <td>${escapeHtml(item.status)}</td>
        <td>${escapeHtml(formatAge(item.ageMs))}${item.overdue ? ' · <strong>Overdue</strong>' : ''}</td>
        <td>${item.documentCount} / missing ${item.missingCount}</td>
      </tr>`,
    )
    .join('');

  const content = `<h1>Verification queue</h1>
    <p class="muted">Oldest first. Cases older than 24 hours are highlighted (BR-KYC-01).</p>
    <form method="get" action="/ops/verification" class="filters">
      <label for="status">Status</label>
      <select id="status" name="status">
        <option value="">Any open</option>
        <option value="SUBMITTED"${status === 'SUBMITTED' ? ' selected' : ''}>SUBMITTED</option>
        <option value="UNDER_REVIEW"${status === 'UNDER_REVIEW' ? ' selected' : ''}>UNDER_REVIEW</option>
      </select>
      <button type="submit">Filter</button>
    </form>
    ${
      result.items.length === 0
        ? '<p class="muted">No cases in the queue.</p>'
        : `<table>
      <thead><tr><th>Case</th><th>Seller</th><th>Level</th><th>Status</th><th>Age</th><th>Documents</th></tr></thead>
      <tbody>${rows}</tbody></table>`
    }
    <p class="muted">Showing ${result.items.length} of ${result.total} cases.</p>`;

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'verification',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function renderKycCasePage(input: {
  readonly session: OpsSession;
  readonly environment: OpsEnvironment;
  readonly simulationMode?: boolean;
  readonly caseId: string;
  readonly service: OpsKycService;
  readonly aiRecommendation?: AiRecommendation | null;
  readonly traceId?: string | null;
  readonly now?: Date;
}): Promise<string> {
  const detail = await input.service.getDetail({
    caseId: input.caseId,
    staffId: input.session.staffId,
    role: input.session.role,
    ...(input.traceId !== undefined ? { traceId: input.traceId } : {}),
    ...(input.now ? { now: input.now } : {}),
  });

  const content = detail
    ? `<h1>KYC review</h1>
      ${caseHeader(detail)}
      ${
        input.aiRecommendation === undefined
          ? ''
          : renderAiHelperPanel({
              kind: 'kyc',
              caseId: input.caseId,
              recommendation: input.aiRecommendation,
            })
      }
      <h2>Documents</h2>
      ${detail.documents.length === 0 ? '<p class="muted">No documents uploaded.</p>' : detail.documents.map(documentCard).join('')}
      ${
        detail.missingDocuments.length > 0
          ? `<p class="warning">Missing: ${detail.missingDocuments.map(escapeHtml).join(', ')}</p>`
          : ''
      }
      ${
        detail.canApprove && detail.status !== 'APPROVED'
          ? `<div class="card">
              <h2>Grant L1</h2>
              <p class="muted">All required documents are approved. This raises the level and notifies the seller.</p>
              <form method="post" action="/ops/verification/${escapeHtml(detail.caseId)}/approve">
                <input type="hidden" name="case_id" value="${escapeHtml(detail.caseId)}">
                <label for="case-reason">Reason code</label>
                <select id="case-reason" name="reason_code">${reasonOptions(KYC_APPROVAL_REASONS)}</select>
                <button type="submit">Approve L1</button>
              </form>
            </div>`
          : ''
      }`
    : `<h1>Case not found</h1><p class="muted">The KYC case does not exist.</p>`;

  return renderOpsShell({
    session: input.session,
    environment: input.environment,
    ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
    activeSection: 'verification',
    content,
    ...(input.now ? { now: input.now } : {}),
  });
}

export async function handleKycReviewAction(input: {
  readonly service: OpsKycService;
  readonly session: OpsSession;
  readonly action: 'review_document' | 'approve_case';
  readonly form: Readonly<Record<string, string | undefined>>;
  readonly traceId?: string | null;
}): Promise<{ ok: boolean; message: string }> {
  const reasonCode = input.form.reason_code ?? '';
  try {
    if (input.action === 'review_document') {
      const documentId = input.form.document_id ?? '';
      const decision = input.form.decision;
      if (!documentId || (decision !== 'APPROVED' && decision !== 'REJECTED')) {
        return { ok: false, message: 'A document and a decision are required.' };
      }
      if (!isReasonForDecision(decision, reasonCode)) {
        return { ok: false, message: 'A reason code for this decision is required.' };
      }
      await input.service.reviewDocument({
        documentId,
        reviewerId: input.session.staffId,
        decision,
        reasonCode,
        traceId: input.traceId ?? null,
      });
      return { ok: true, message: `Document ${decision.toLowerCase()}.` };
    }

    const caseId = input.form.case_id ?? '';
    if (!caseId) return { ok: false, message: 'A case is required.' };
    if (!isApprovalReason(reasonCode)) {
      return { ok: false, message: 'An approval reason code is required.' };
    }
    await input.service.approveCase({
      caseId,
      reviewerId: input.session.staffId,
      reasonCode,
      traceId: input.traceId ?? null,
    });
    return { ok: true, message: 'L1 approved and the seller was notified.' };
  } catch (error) {
    if (error instanceof KycReviewError) {
      return { ok: false, message: error.message };
    }
    if (error instanceof Error) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}
