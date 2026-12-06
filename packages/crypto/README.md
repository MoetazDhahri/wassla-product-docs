# @wassla/crypto

Field-level encryption for sensitive identifiers. **Owner:** P2 Trust & Platform
(`P2-026`).

## Use

```ts
import { AesGcmFieldCipher, keyRingFromBase64 } from "@wassla/crypto";

const cipher = new AesGcmFieldCipher(
  keyRingFromBase64({
    activeKeyId: "2026-12",
    activeKeyBase64: process.env.FIELD_KEY_2026_12!,
    previousKeysBase64: {
      "2026-11": process.env.FIELD_KEY_2026_11!,
    },
  }),
);

const stored = cipher.encrypt(rib, "kyc.payout_accounts.rib");
const rib = cipher.decrypt(stored, "kyc.payout_accounts.rib");
```

- AES-256-GCM, 12-byte random IV, 16-byte authentication tag.
- Token format: `v1.<keyId>.<iv>.<ciphertext>.<tag>`, base64url encoded.
- The context is authenticated AAD, so moving a ciphertext to another column
  fails to decrypt.
- Key rotation: add the old key under `previousKeysBase64`, make the new key
  active; old rows stay readable and new rows use the new key.
- The database never receives plaintext ID numbers or RIBs.

## Test

```bash
pnpm --filter @wassla/crypto test
```
