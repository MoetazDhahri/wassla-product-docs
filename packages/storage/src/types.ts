import { createHash } from 'node:crypto';
import type { DocumentKind } from '@wassla/kyc';

/** BR-SEC-04 / BR-SEC-24: KYC files are readable only through a 10-minute link. */
export const DOCUMENT_LINK_TTL_SECONDS = 600;

export const DOCUMENT_CONTENT_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;

export type DocumentContentType = (typeof DOCUMENT_CONTENT_TYPES)[number];

export interface DocumentTypePolicy {
  readonly contentTypes: readonly DocumentContentType[];
  readonly maxBytes: number;
}

const FIVE_MB = 5 * 1024 * 1024;
const TEN_MB = 10 * 1024 * 1024;
const IMAGES: readonly DocumentContentType[] = ['image/jpeg', 'image/png'];
const IMAGES_OR_PDF: readonly DocumentContentType[] = [
  'image/jpeg',
  'image/png',
  'application/pdf',
];

/**
 * Upload policy per document kind. Identity pictures are kept small; a RIB or a
 * proof of activity may legitimately arrive as a PDF.
 */
export const DOCUMENT_TYPE_POLICIES: Record<DocumentKind, DocumentTypePolicy> = {
  ID_FRONT: { contentTypes: IMAGES, maxBytes: FIVE_MB },
  ID_BACK: { contentTypes: IMAGES, maxBytes: FIVE_MB },
  SELFIE: { contentTypes: IMAGES, maxBytes: FIVE_MB },
  RIB: { contentTypes: IMAGES_OR_PDF, maxBytes: TEN_MB },
  COMPANY_DOCUMENT: { contentTypes: IMAGES_OR_PDF, maxBytes: TEN_MB },
  ACTIVITY_PROOF: { contentTypes: IMAGES_OR_PDF, maxBytes: TEN_MB },
};

const EXTENSIONS: Record<DocumentContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

export type StorageErrorCode =
  | 'validation_failed'
  | 'unsupported_type'
  | 'file_too_large'
  | 'empty_file'
  | 'type_mismatch'
  | 'not_found'
  | 'document_not_clean'
  | 'invalid_state'
  | 'invalid_link';

export class StorageError extends Error {
  constructor(
    readonly code: StorageErrorCode,
    message: string,
    readonly status: 400 | 403 | 404 | 409 | 422,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

export interface ValidatedUpload {
  readonly contentType: DocumentContentType;
  readonly byteSize: number;
  readonly checksumSha256: string;
  readonly extension: string;
}

function normalizeContentType(contentType: string): string {
  return contentType.split(';', 1)[0]?.trim().toLowerCase() ?? '';
}

/** Reads the leading bytes instead of trusting the browser-supplied type. */
export function detectContentType(bytes: Uint8Array): DocumentContentType | null {
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

/**
 * Enforces the extension, size and content-sniffing rules before anything is
 * written to object storage. A mismatch between the declared and detected type
 * is rejected: SVG and HTML must never be accepted under an image type.
 */
export function validateDocumentUpload(input: {
  kind: DocumentKind;
  contentType: string;
  bytes: Uint8Array;
}): ValidatedUpload {
  const policy = DOCUMENT_TYPE_POLICIES[input.kind];
  if (!policy) {
    throw new StorageError('validation_failed', 'Unknown document kind.', 400);
  }

  const declared = normalizeContentType(input.contentType);
  if (!(policy.contentTypes as readonly string[]).includes(declared)) {
    throw new StorageError(
      'unsupported_type',
      'This file type is not accepted for the document.',
      422,
      { accepted: policy.contentTypes },
    );
  }

  if (input.bytes.byteLength === 0) {
    throw new StorageError('empty_file', 'The file is empty.', 422);
  }
  if (input.bytes.byteLength > policy.maxBytes) {
    throw new StorageError('file_too_large', 'The file is larger than the limit.', 422, {
      maxBytes: policy.maxBytes,
    });
  }

  const detected = detectContentType(input.bytes);
  if (detected !== declared) {
    throw new StorageError(
      'type_mismatch',
      'The file content does not match its declared type.',
      422,
    );
  }

  return {
    contentType: detected,
    byteSize: input.bytes.byteLength,
    checksumSha256: createHash('sha256').update(input.bytes).digest('hex'),
    extension: EXTENSIONS[detected],
  };
}

export function extensionFor(contentType: DocumentContentType): string {
  return EXTENSIONS[contentType];
}

/** BR-SEC-04: callers can shorten a link but never exceed the 10-minute cap. */
export function assertLinkTtl(expiresInSeconds: number): void {
  if (
    !Number.isInteger(expiresInSeconds) ||
    expiresInSeconds < 1 ||
    expiresInSeconds > DOCUMENT_LINK_TTL_SECONDS
  ) {
    throw new StorageError(
      'validation_failed',
      `A signed link must live between 1 and ${DOCUMENT_LINK_TTL_SECONDS} seconds.`,
      400,
    );
  }
}
