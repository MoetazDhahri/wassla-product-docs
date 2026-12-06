# Business acceptance evidence

| AT                     | Area                                               | Automated evidence                                                    | Status   |
| ---------------------- | -------------------------------------------------- | --------------------------------------------------------------------- | -------- |
| AT8                    | Evidence grades and released-order entries         | `test/books.test.ts`, `test/business.test.ts`                         | Pass     |
| AT9                    | "Not enough data" for Passport and scores          | `test/scores.test.ts`, `test/business.test.ts`                        | Pass     |
| AT10                   | Consent needs step-up and can be withdrawn         | `test/business.test.ts`                                               | Pass     |
| AT12                   | Totals in minor units and statement reconciliation | `test/books.test.ts`, `test/scores.test.ts`, `test/documents.test.ts` | Pass     |
| AT19                   | Card spend maps into Books at grade 3              | `test/books.test.ts`                                                  | Pass     |
| AT24/AT26              | Offline duplicate client IDs and preserved time    | `test/books.test.ts`                                                  | Pass     |
| AT28/AT30              | 200% font scale, RTL and screen reader             | UI-owned                                                              | External |
| AT1/AT7/AT11/AT20/AT21 | Real phone voice and AI runs                       | AI/UI-owned                                                           | External |

The business package covers the backend half and produces real Arabic/French/RTL
PDFs with a Passport QR code. Native Darija lessons, print QA and real-phone
acceptance runs remain external checks.
