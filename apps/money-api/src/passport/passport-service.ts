import { createHash, randomBytes, randomUUID } from 'node:crypto';
import {
  NotFoundError,
  PassportNotEligibleError,
  PLANNING_RATE_EUR_TND,
  eurToTnd,
  Money,
} from '@wassla/domain';
import { withTransaction, type Db } from '../db/database.js';
import { emitOutbox } from '../orders/events.js';
import { DURATION, type Clock } from '../platform/clock.js';

export type PassportStatus = 'VALID' | 'SUPERSEDED' | 'WITHDRAWN';
export type PassportLanguage = 'ar-TN' | 'fr' | 'en';

export interface PassportSnapshot {
  readonly name: string;
  readonly activityType: string;
  readonly governorate: string;
  readonly activityMonths: number;
  readonly transactions: number;
  readonly averageMonthlyIncomeMinor: number;
  readonly averageMonthlyExpensesMinor: number;
  readonly incomeByGrade: ReadonlyArray<{
    grade: number;
    sharePercent: number;
  }>;
  readonly topProducts: ReadonlyArray<{
    title: string;
    totalMinor: number;
  }>;
  readonly scores: null;
  readonly generatedAt: string;
  readonly fixedSentence: string;
}

export interface PassportRecord {
  readonly id: string;
  readonly sellerId: string;
  readonly versionNo: number;
  readonly documentNumber: string;
  readonly status: PassportStatus;
  readonly snapshot: PassportSnapshot;
  readonly includesScores: boolean;
  readonly contentSha256: string;
  readonly signature: string;
  readonly signingKeyId: string;
  readonly verificationCode: string;
  readonly language: PassportLanguage;
  readonly generatedAt: string;
  readonly supersededAt: string | null;
  readonly withdrawnAt: string | null;
}

interface PassportRow {
  id: string;
  seller_id: string;
  version_no: number;
  document_number: string;
  status: PassportStatus;
  snapshot_json: string;
  includes_scores: number;
  content_sha256: string;
  signature: string;
  signing_key_id: string;
  verification_code: string;
  language: PassportLanguage;
  generated_at: string;
  superseded_at: string | null;
  withdrawn_at: string | null;
}

export interface PassportEligibility {
  readonly eligible: boolean;
  readonly activityWeeks: number;
  readonly transactions: number;
  readonly missingWeeks: number;
  readonly missingTransactions: number;
}

export interface GeneratePassportOptions {
  readonly displayName?: string;
  readonly activityType?: string;
  readonly governorate?: string;
  readonly includeScores?: boolean;
  readonly language?: PassportLanguage;
  /** Sandbox/demo only: bypass BR-PAS-01. */
  readonly force?: boolean;
}

const FIXED_SENTENCE =
  "Document issued by Wassla from the seller's own data; not an official document.";
const SIGNING_KEY_ID = 'sandbox-key-1';
const WINDOW_MS = DURATION.days(84);

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function map(row: PassportRow): PassportRecord {
  return {
    id: row.id,
    sellerId: row.seller_id,
    versionNo: row.version_no,
    documentNumber: row.document_number,
    status: row.status,
    snapshot: JSON.parse(row.snapshot_json) as PassportSnapshot,
    includesScores: row.includes_scores === 1,
    contentSha256: row.content_sha256,
    signature: row.signature,
    signingKeyId: row.signing_key_id,
    verificationCode: row.verification_code,
    language: row.language,
    generatedAt: row.generated_at,
    supersededAt: row.superseded_at,
    withdrawnAt: row.withdrawn_at,
  };
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((part) => part.length > 0)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/**
 * S-13 Passport backend: eligibility, a frozen 9-field snapshot, a hash,
 * versioning and public verification. PDF rendering is intentionally separate;
 * the snapshot and hash are what a renderer signs.
 */
export class PassportService {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
  ) {}

  eligibility(sellerId: string): PassportEligibility {
    const now = this.clock.now().getTime();
    const first = this.db
      .prepare(
        "SELECT MIN(created_at) AS first FROM orders WHERE seller_id = ? AND state = 'RELEASED'",
      )
      .get(sellerId) as { first: string | null };
    const firstAt = first.first === null ? null : Date.parse(first.first);
    const weeks =
      firstAt === null ? 0 : Math.floor((now - firstAt) / DURATION.days(7));
    const count = this.db
      .prepare(
        `SELECT COUNT(*) AS count FROM orders
          WHERE seller_id = ? AND state = 'RELEASED' AND created_at >= ?`,
      )
      .get(sellerId, new Date(now - WINDOW_MS).toISOString()) as {
      count: number;
    };
    const missingWeeks = Math.max(0, 8 - weeks);
    const missingTransactions = Math.max(0, 30 - count.count);
    return {
      eligible: missingWeeks === 0 && missingTransactions === 0,
      activityWeeks: weeks,
      transactions: count.count,
      missingWeeks,
      missingTransactions,
    };
  }

  generate(
    sellerId: string,
    options: GeneratePassportOptions = {},
  ): PassportRecord {
    const eligibility = this.eligibility(sellerId);
    if (options.force !== true && !eligibility.eligible) {
      throw new PassportNotEligibleError(
        eligibility.missingWeeks,
        eligibility.missingTransactions,
      );
    }

    return withTransaction(this.db, () => {
      const now = this.clock.now();
      const cutoff = new Date(now.getTime() - WINDOW_MS).toISOString();
      const rows = this.db
        .prepare(
          `SELECT item_title, total_minor, fee_minor
             FROM orders
            WHERE seller_id = ? AND state = 'RELEASED' AND created_at >= ?
            ORDER BY created_at`,
        )
        .all(sellerId, cutoff) as Array<{
        item_title: string;
        total_minor: number;
        fee_minor: number | null;
      }>;

      const first = this.db
        .prepare(
          "SELECT MIN(created_at) AS first FROM orders WHERE seller_id = ? AND state = 'RELEASED'",
        )
        .get(sellerId) as { first: string | null };
      const activityMonths =
        first.first === null
          ? 0
          : Math.floor(
              (now.getTime() - Date.parse(first.first)) / DURATION.days(30),
            );

      const incomeEurMinor = rows.reduce(
        (total, row) => total + row.total_minor,
        0,
      );
      const expensesEurMinor = rows.reduce(
        (total, row) => total + (row.fee_minor ?? 0),
        0,
      );
      const toTnd = (minor: number): number =>
        eurToTnd(Money.of(minor, 'EUR'), PLANNING_RATE_EUR_TND).minor;

      const productTotals = new Map<string, number>();
      for (const row of rows) {
        productTotals.set(
          row.item_title,
          (productTotals.get(row.item_title) ?? 0) + row.total_minor,
        );
      }
      const topProducts = [...productTotals.entries()]
        .sort(([titleA, totalA], [titleB, totalB]) =>
          totalB === totalA
            ? titleA.localeCompare(titleB)
            : totalB - totalA,
        )
        .slice(0, 3)
        .map(([title, total]) => ({ title, totalMinor: toTnd(total) }));

      const snapshot: PassportSnapshot = {
        name: options.displayName ?? sellerId,
        activityType: options.activityType ?? 'other',
        governorate: options.governorate ?? 'unknown',
        activityMonths,
        transactions: rows.length,
        averageMonthlyIncomeMinor: Math.round(toTnd(incomeEurMinor) / 3),
        averageMonthlyExpensesMinor: Math.round(toTnd(expensesEurMinor) / 3),
        incomeByGrade:
          incomeEurMinor > 0 ? [{ grade: 3, sharePercent: 100 }] : [],
        topProducts,
        scores: null,
        generatedAt: now.toISOString(),
        fixedSentence: FIXED_SENTENCE,
      };

      const canonical = JSON.stringify(snapshot);
      const contentSha256 = sha256(canonical);
      const versionNo =
        (this.db
          .prepare(
            'SELECT COALESCE(MAX(version_no), 0) AS version FROM passports WHERE seller_id = ?',
          )
          .get(sellerId) as { version: number }).version + 1;
      const documentNumber = `PAS-${String(versionNo).padStart(4, '0')}-${randomBytes(3).toString('hex').toUpperCase()}`;
      const id = `ppt_${randomUUID()}`;
      const verificationCode = randomBytes(9).toString('base64url');
      const signature = sha256(`${SIGNING_KEY_ID}:${contentSha256}`);

      const previous = this.db
        .prepare(
          "SELECT id FROM passports WHERE seller_id = ? AND status = 'VALID'",
        )
        .get(sellerId) as { id: string } | undefined;
      if (previous !== undefined) {
        this.db
          .prepare(
            "UPDATE passports SET status = 'SUPERSEDED', superseded_at = ? WHERE id = ?",
          )
          .run(now.toISOString(), previous.id);
      }

      this.db
        .prepare(
          `INSERT INTO passports
             (id, seller_id, version_no, document_number, status, snapshot_json,
              includes_scores, content_sha256, signature, signing_key_id,
              verification_code, language, generated_at)
           VALUES (?, ?, ?, ?, 'VALID', ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          sellerId,
          versionNo,
          documentNumber,
          JSON.stringify(snapshot),
          options.includeScores === true ? 1 : 0,
          contentSha256,
          signature,
          SIGNING_KEY_ID,
          verificationCode,
          options.language ?? 'en',
          now.toISOString(),
        );

      emitOutbox(this.db, {
        eventType: 'passport.generated',
        aggregateType: 'PASSPORT',
        aggregateId: id,
        aggregateVersion: versionNo,
        payload: {
          passportId: id,
          sellerId,
          versionNo,
          documentNumber,
          contentSha256,
        },
        occurredAt: now,
      });
      return this.get(id);
    });
  }

  get(passportId: string): PassportRecord {
    return map(this.requireRow(passportId));
  }

  listForSeller(sellerId: string): readonly PassportRecord[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM passports WHERE seller_id = ? ORDER BY version_no DESC',
      )
      .all(sellerId) as unknown as PassportRow[];
    return rows.map(map);
  }

  withdraw(passportId: string): PassportRecord {
    return withTransaction(this.db, () => {
      const row = this.requireRow(passportId);
      if (row.status === 'WITHDRAWN') return map(row);
      const now = this.clock.now();
      this.db
        .prepare(
          "UPDATE passports SET status = 'WITHDRAWN', withdrawn_at = ? WHERE id = ?",
        )
        .run(now.toISOString(), passportId);
      emitOutbox(this.db, {
        eventType: 'passport.withdrawn',
        aggregateType: 'PASSPORT',
        aggregateId: passportId,
        aggregateVersion: row.version_no,
        payload: { passportId, sellerId: row.seller_id },
        occurredAt: now,
      });
      return this.get(passportId);
    });
  }

  /** Public verification page data: no income, no scores, no document. */
  verify(code: string): {
    documentNumber: string;
    issuedAt: string;
    status: PassportStatus;
    sellerInitials: string;
    contentSha256: string;
    olderThan90Days: boolean;
  } {
    const row = this.db
      .prepare('SELECT * FROM passports WHERE verification_code = ?')
      .get(code) as unknown as PassportRow | undefined;
    if (row === undefined) {
      throw new NotFoundError(`Passport ${code}`);
    }
    return {
      documentNumber: row.document_number,
      issuedAt: row.generated_at,
      status: row.status,
      sellerInitials: initials(
        (JSON.parse(row.snapshot_json) as PassportSnapshot).name,
      ),
      contentSha256: row.content_sha256,
      olderThan90Days:
        this.clock.now().getTime() - Date.parse(row.generated_at) >
        DURATION.days(90),
    };
  }

  documentHtml(passportId: string): string {
    const passport = this.get(passportId);
    const s = passport.snapshot;
    return `<!doctype html>
<html lang="${passport.language}">
<head><meta charset="utf-8"><title>${escapeHtml(passport.documentNumber)}</title></head>
<body>
  <h1>Wassla Passport</h1>
  <p><strong>${escapeHtml(s.fixedSentence)}</strong></p>
  <p>Document ${escapeHtml(passport.documentNumber)} · version ${passport.versionNo} · ${passport.status}</p>
  <p>${escapeHtml(s.name)} · ${escapeHtml(s.activityType)} · ${escapeHtml(s.governorate)}</p>
  <p>Activity: ${s.activityMonths} months · transactions (12 weeks): ${s.transactions}</p>
  <p>Average monthly income: ${(s.averageMonthlyIncomeMinor / 1000).toFixed(3)} TND</p>
  <p>Average monthly expenses: ${(s.averageMonthlyExpensesMinor / 1000).toFixed(3)} TND</p>
  <p>Top products: ${s.topProducts.map((product) => escapeHtml(product.title)).join(', ') || '—'}</p>
  <p>Generated ${escapeHtml(s.generatedAt)}. Verification code: ${escapeHtml(passport.verificationCode)}</p>
</body>
</html>`;
  }

  private requireRow(passportId: string): PassportRow {
    const row = this.db
      .prepare('SELECT * FROM passports WHERE id = ?')
      .get(passportId) as unknown as PassportRow | undefined;
    if (row === undefined) {
      throw new NotFoundError(`Passport ${passportId}`);
    }
    return row;
  }
}
