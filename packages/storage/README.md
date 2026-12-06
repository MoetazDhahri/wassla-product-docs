# @wassla/storage

Private document storage for KYC and dispute evidence. **Owner:** P2 Trust &
Platform (`P2-014`).

## Guarantees

| Threat | Control |
|---|---|
| Publicly reachable file | Bucket is private; `ObjectStore` exposes only `putObject`, `deleteObject` and `createSignedReadUrl`. The raw `storage_key` never leaves the service. |
| Link sharing | Signed links expire in **600 seconds** (`BR-SEC-04` / `BR-SEC-24`); callers may shorten but never extend the cap. |
| Malicious upload | Per-kind MIME allow-list, per-kind size cap, magic-byte sniffing, SHA-256 checksum. |
| Malware | Every upload starts `QUARANTINED` until a scanner clears it; an infected file becomes `REJECTED` and is never served. |
| Unaudited Ops read | `createReadLink()` writes `kyc.document.viewed` **before** returning a staff link. |

## Use

```ts
import { DocumentService, PgStorageDatabase, S3ObjectStore } from "@wassla/storage";
import { Pool } from "pg";

const store = new S3ObjectStore({
  endpoint: env.DOCUMENT_STORAGE_ENDPOINT,
  bucket: env.DOCUMENT_STORAGE_BUCKET,
  region: env.DOCUMENT_STORAGE_REGION,
  accessKeyId: env.DOCUMENT_STORAGE_ACCESS_KEY,
  secretAccessKey: env.DOCUMENT_STORAGE_SECRET_KEY,
});

const documents = new DocumentService(new PgStorageDatabase(pool), store);

const { documentId, scanStatus } = await documents.upload({
  sellerId,
  caseId,
  kind: "ID_FRONT",
  contentType: file.type,
  bytes: new Uint8Array(await file.arrayBuffer()),
});

const { url, expiresAt } = await documents.createReadLink({
  documentId,
  actor: { type: "staff", id: reviewerId, role: "ops_reviewer" },
});
```

`S3ObjectStore` signs AWS SigV4 URLs without an SDK, so it works with MinIO
locally and Cloudflare R2 or Amazon S3 in the cloud. `InMemoryObjectStore` is the
test adapter; it signs and verifies the same 10-minute links in process.

## Upload policy

| Kind | Types | Max |
|---|---|---|
| `ID_FRONT`, `ID_BACK`, `SELFIE` | JPEG, PNG | 5 MiB |
| `RIB`, `COMPANY_DOCUMENT`, `ACTIVITY_PROOF` | JPEG, PNG, PDF | 10 MiB |

## Test

```bash
pnpm --filter @wassla/storage test
pnpm --filter @wassla/storage test:integration
```

The integration suite covers private storage, the expiring signed link, Ops
audit, quarantined uploads, infected files and ownership/role checks.
