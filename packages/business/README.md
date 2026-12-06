# @wassla/business

**Purpose:** the non-UI backend for Books, inventory, customers, Passport, Business Health and Financing Readiness scores, consent sharing, Academy, Growth, exports and the financing simulator.
**Owner:** P4 (Hadyl backend, Hajer behavior, Moetaz integration)
**Tickets:** `P4-027`, `P4-028`, `P4-030`, `P4-037`, `P4-039`, `P4-045`, `P4-047`, `P4-048`, `P4-050`, `P4-052`, `P4-054`, `P4-055`, `P4-058`, `P4-059`, `P4-063`

## What is implemented

| Area | File | Behaviour |
|---|---|---|
| Fixed categories | `src/categories.ts` | Frozen income/expense list and merchant-category mapping; blocked merchant groups are refused |
| Books | `src/books.ts` | Manual/voice entries, evidence grades, order release/refund, card spend/reversal, summaries, top products |
| Inventory | `src/inventory.ts` | Products, stock movements, negative-stock warnings, customers, credit ledger, aging, stock planning |
| Offline sync | `src/offline.ts` | Client-ID idempotency, preserved creation time, rejects money movement |
| Exports and invoice | `src/exports.ts` | CSV, monthly statement, 10-minute private export, invoice totals and legal/simulation notes |
| PDF and QR | `src/documents.ts`, `assets/NotoNaskhArabic-Regular.ttf` | Arabic/French/RTL invoice, statement and Passport PDFs; QR code on the Passport |
| Scores | `src/scores.ts` | BHS and FRS, partial rescaling, 59 cap, levels, improvement plan |
| Passport | `src/passport.ts` | Eligibility, nine fields, 40/35/25 largest-remainder shares, hash verification, versions, withdraw |
| Consent | `src/consent.ts` | OTP step-up requirement, 30-day expiry, immediate withdrawal, access audit |
| Academy | `src/academy.ts` | Lesson catalog under 3 minutes, weakest-indicator recommendation, progress; native review pending |
| Growth | `src/growth.ts` | Month comparison, goal progress, peer comparison only with 10+ peers, stock suggestions |
| Financing | `src/financing.ts` | Informational cards hidden without FRS, integer monthly-payment simulator, "not an offer" |
| Demo seed | `src/seed.ts` | Hamdi with 30 income + 10 expense entries, exact 40/35/25 grade shares, worked-example scores, new seller |

## Key invariants

1. No free-text category; unknown categories are refused.
2. A seller cannot raise an evidence grade by editing; grade 3 only comes from a system event.
3. Order release creates gross income + fee expense once, idempotent by order ID.
4. A refunded/reversed order produces reversing entries once.
5. Scores never use gender, age, region or religion.
6. BHS/FRS are readiness indicators, not financing decisions.
7. Missing indicators are removed, weights rescaled, result labelled partial and capped at 59.
8. Consent needs a step-up proof and can be withdrawn immediately.
9. The Passport is not an official document, credit score or certificate.
10. Financing cards and the simulator never create an application or credit decision.

## Commands

```bash
pnpm --filter @wassla/business test
pnpm --filter @wassla/business typecheck
```

## Still external

- Real screens and native-phone acceptance runs.
- Visual print QA of the generated PDFs on real devices.
- Native Darija review for Academy lessons.
- Legal review of the Passport and consent wording.
