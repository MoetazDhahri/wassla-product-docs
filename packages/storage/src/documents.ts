import { randomUUID } from 'node:crypto';
import { AuditLog } from '@wassla/audit';
import { assertOwnership, assertPermission, type StaffRole } from '@wassla/auth';
import type { DocumentKind } from '@wassla/kyc';
import type { StorageDatabase, StorageQueryable } from './database.js';
import type { ObjectStore, SignedReadUrl } from './object-store.js';
import {
  DOCUMENT_LINK_TTL_SECONDS,
  StorageError,
  assertLinkTtl,
  validateDocumentUpload,
  type DocumentContentType,
} from './types.js';
import type { ScanVerdict, VirusScanner } from './virus-scan.js';

export type DocumentActor =
  | { readonly type: 'seller'; readonly id: string }
  | { readonly type: 'staff'; readonly id: string; readonly role: StaffRole };

export type StoredScanStatus = 'QUARANTINED' | 'CLEAN' | 'REJECTED';

export interface UploadDocumentInput {
  readonly sellerId: string;
  readonly caseId: string;
  readonly kind: DocumentKind;
  readonly contentType: string;
  readonly bytes: Uint8Array;
  readonly traceId?: string | null;
}

export interface UploadDocumentResult {
  readonly documentId: string;
  readonly scanStatus: StoredScanStatus;
  readonly contentType: DocumentContentType;
  readonly byteSize: number;
  readonly checksumSha256: string;
  readonly scannedAt: Date | null;
}

export interface RecordScanInput {
  readonly documentId: string;
  readonly verdict: ScanVerdict;
  readonly engine?: string;
  readonly traceId?: string | null;
}

export interface ReadDocumentLinkInput {
  readonly documentId: string;
  readonly actor: DocumentActor;
  readonly traceId?: string | null;
}

export interface DocumentServiceOptions {
  readonly scanner?: VirusScanner;
  readonly linkTtlSeconds?: number;
  readonly clock?: () => Date;
}

interface CaseRow {
  readonly id: string;
  readonly status: string;
}

interface DocumentRow {
  readonly id: string;
  readonly storage_key: string;
  readonly kind: DocumentKind;
  readonly scan_status: StoredScanStatus;
  readonly user_id: string;
}

const UPLOADABLE_CASE_STATUSES = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'];

/**
 * P2-014: KYC files live in a private bucket. Uploads are type/size checked and
 * sniffed, quarantined until a scanner runs, and served only through a signed
 * link that never exceeds 10 minutes. Every Ops read is audited.
 */
export class DocumentService {
  private readonly scanner: VirusScanner | undefined;
  private readonly linkTtlSeconds: number;
  private readonly clock: () => Date;

  constructor(
    private readonly database: StorageDatabase,
    private readonly store: ObjectStore,
    options: DocumentServiceOptions = {},
  ) {
    this.scanner = options.scanner;
    this.linkTtlSeconds = options.linkTtlSeconds ?? DOCUMENT_LINK_TTL_SECONDS;
    assertLinkTtl(this.linkTtlSeconds);
    this.clock = options.clock ?? (() => new Date());
  }

  async upload(input: UploadDocumentInput): Promise<UploadDocumentResult> {
    const validated = validateDocumentUpload({
      kind: input.kind,
      contentType: input.contentType,
      bytes: input.bytes,
    });

    const caseResult = await this.database.query(
      `SELECT id, status
       FROM kyc.cases
       WHERE id = $1 AND user_id = $2`,
      [input.caseId, input.sellerId],
    );
    const kycCase = caseResult.rows[0] as CaseRow | undefined;
    if (!kycCase) {
      throw new StorageError('not_found', 'The KYC case was not found.', 404);
    }
    if (!UPLOADABLE_CASE_STATUSES.includes(kycCase.status)) {
      throw new StorageError('invalid_state', 'This KYC case no longer accepts documents.', 409, {
        status: kycCase.status,
      });
    }

    const documentId = randomUUID();
    const storageKey = `kyc/${input.caseId}/${documentId}.${validated.extension}`;

    let scanStatus: StoredScanStatus = 'QUARANTINED';
    let scannedAt: Date | null = null;
    let scanEngine: string | null = null;
    if (this.scanner) {
      const verdict = await this.scanner.scan({
        bytes: input.bytes,
        contentType: validated.contentType,
      });
      scanStatus = verdict === 'CLEAN' ? 'CLEAN' : 'REJECTED';
      scannedAt = this.clock();
      scanEngine = 'signature-v1';
    }

    await this.store.putObject({
      key: storageKey,
      body: input.bytes,
      contentType: validated.contentType,
    });

    try {
      await this.database.transaction(async (tx: StorageQueryable) => {
        await tx.query(
          `INSERT INTO kyc.documents
             (id, case_id, kind, storage_key, content_type, byte_size,
              scan_status, checksum_sha256, scanned_at, scan_engine)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [
            documentId,
            input.caseId,
            input.kind,
            storageKey,
            validated.contentType,
            validated.byteSize,
            scanStatus,
            validated.checksumSha256,
            scannedAt?.toISOString() ?? null,
            scanEngine,
          ],
        );

        const audit = new AuditLog(tx, { clock: this.clock });
        await audit.record({
          actor: { type: 'seller', id: input.sellerId },
          action: 'kyc.document.uploaded',
          subject: { type: 'kyc_document', id: documentId },
          outcome: 'success',
          summary: `Uploaded ${input.kind}`,
          traceId: input.traceId ?? null,
        });
        if (scanStatus !== 'QUARANTINED') {
          await audit.record({
            actor: { type: 'system' },
            action: 'kyc.document.scanned',
            subject: { type: 'kyc_document', id: documentId },
            outcome: scanStatus === 'CLEAN' ? 'success' : 'failure',
            summary: `Scan result: ${scanStatus}`,
            traceId: input.traceId ?? null,
          });
        }
      });
    } catch (error) {
      // Never leave an orphaned object behind when the row cannot be written.
      await this.store.deleteObject(storageKey).catch(() => undefined);
      throw error;
    }

    return {
      documentId,
      scanStatus,
      contentType: validated.contentType,
      byteSize: validated.byteSize,
      checksumSha256: validated.checksumSha256,
      scannedAt,
    };
  }

  async recordScan(input: RecordScanInput): Promise<void> {
    const scannedAt = this.clock();
    await this.database.transaction(async (tx: StorageQueryable) => {
      const result = await tx.query(
        `SELECT id, scan_status
         FROM kyc.documents
         WHERE id = $1
         FOR UPDATE`,
        [input.documentId],
      );
      const document = result.rows[0] as { id: string; scan_status: StoredScanStatus } | undefined;
      if (!document) {
        throw new StorageError('not_found', 'The document was not found.', 404);
      }
      if (document.scan_status !== 'QUARANTINED') {
        throw new StorageError('invalid_state', 'The document has already been scanned.', 409, {
          scanStatus: document.scan_status,
        });
      }

      const scanStatus: StoredScanStatus = input.verdict === 'CLEAN' ? 'CLEAN' : 'REJECTED';
      await tx.query(
        `UPDATE kyc.documents
         SET scan_status = $2, scanned_at = $3, scan_engine = $4
         WHERE id = $1`,
        [input.documentId, scanStatus, scannedAt.toISOString(), input.engine ?? 'manual'],
      );

      await new AuditLog(tx, { clock: this.clock }).record({
        actor: { type: 'system' },
        action: 'kyc.document.scanned',
        subject: { type: 'kyc_document', id: input.documentId },
        outcome: scanStatus === 'CLEAN' ? 'success' : 'failure',
        summary: `Scan result: ${scanStatus}`,
        traceId: input.traceId ?? null,
      });
    });
  }

  async createReadLink(input: ReadDocumentLinkInput): Promise<SignedReadUrl> {
    const result = await this.database.query(
      `SELECT d.id, d.storage_key, d.kind, d.scan_status, c.user_id
       FROM kyc.documents d
       JOIN kyc.cases c ON c.id = d.case_id
       WHERE d.id = $1`,
      [input.documentId],
    );
    const document = result.rows[0] as DocumentRow | undefined;
    if (!document) {
      throw new StorageError('not_found', 'The document was not found.', 404);
    }

    if (input.actor.type === 'seller') {
      assertOwnership(input.actor.id, document.user_id);
    } else {
      assertPermission(input.actor.role, 'kyc:read');
    }

    if (document.scan_status !== 'CLEAN') {
      throw new StorageError(
        'document_not_clean',
        'The document is not available until the scan completes.',
        409,
        { scanStatus: document.scan_status },
      );
    }

    const signed = await this.store.createSignedReadUrl({
      key: document.storage_key,
      expiresInSeconds: this.linkTtlSeconds,
      now: this.clock(),
    });

    if (input.actor.type === 'staff') {
      // Audit before returning the link: an unaudited Ops read must not happen.
      await new AuditLog(this.database, { clock: this.clock }).record({
        actor: { type: 'staff', id: input.actor.id },
        action: 'kyc.document.viewed',
        subject: { type: 'kyc_document', id: input.documentId },
        outcome: 'success',
        summary: `Viewed ${document.kind} through a signed link`,
        traceId: input.traceId ?? null,
      });
    }

    return signed;
  }
}
