# P4 implementation status

**Purpose:** record what the build now contains, where it deviates from the catalog, and what is still external. This is the `P4-067` upkeep note.
**Owner:** P4 (Moetaz, Hajer, Hadyl)
**Date:** 2026-12-06
**Main:** `2aabbe4`

## 1. Ticket status

| Tickets | Status | Where |
|---|---|---|
| `P4-001`–`P4-026` | Done | `packages/domain`, `links`, `notifications`, `read-model`, `ai`, `voice` |
| `P4-027` | Done | Invoice data + Arabic/French/RTL PDF in `@wassla/business/documents` |
| `P4-028`, `P4-030`, `P4-047` | Done | Books, order-release and card-spend entries in `@wassla/business` |
| `P4-029`, `P4-032`, `P4-035`, `P4-038`, `P4-040`, `P4-042`, `P4-049`, `P4-051`, `P4-053`, `P4-060` | UI | Claude/UI track |
| `P4-031`, `P4-033`, `P4-034`, `P4-036` | Done | `@wassla/voice`, `@wassla/agents`, `@wassla/ai` |
| `P4-037` | Done | Inventory and customer ledger in `@wassla/business` |
| `P4-039` | Done | Passport fields, hash, PDF and QR in `@wassla/business` |
| `P4-041`, `P4-043`, `P4-044` | Done | `@wassla/agents` |
| `P4-045` | Done | Offline sync in `@wassla/business` |
| `P4-046` | Done | Should templates/triggers in `@wassla/notifications` |
| `P4-048` | Done | Consent service in `@wassla/business` |
| `P4-050`, `P4-052` | Done | BHS/FRS in `@wassla/business` |
| `P4-054`, `P4-055`, `P4-058` | Done | Academy, Growth, financing simulator in `@wassla/business` |
| `P4-056`, `P4-057` | Done | `@wassla/agents` |
| `P4-059` | Done | CSV, statement, private export and PDF in `@wassla/business` |
| `P4-061` | Partial | Live D4–D6 subset 30/30; 100-voice run needs human recordings |
| `P4-062` | Partial | Code checklist and zero-violation subset; provider terms/native QA external |
| `P4-063` | Done | Hamdi/new-seller seed in `@wassla/business` |
| `P4-064` | Partial | Arabic-script demo round trip passes; human fallback audio/native review external |
| `P4-065` | Done | Prompt freeze, release notes, audit/rollback |
| `P4-066` | External | Real-phone dry runs |
| `P4-067` | Done | This note plus package README/ACCEPTANCE |

## 2. Measured figures

| Item | Value |
|---|---|
| BHS worked example | **80.87 → 81 Excellent** |
| FRS worked example | **69.31 → 69 Strong** |
| AI assistant D4–D6 live subset | **30/30, 0 safety violations** |
| ElevenLabs Scribe on 20 public TunSwitch clips | **65.43% WER / 26.38% CER**, ~991 ms |
| Local TuniSpeech on the same 20 clips | **71.75% WER / 34.87% CER**, 12–20 s CPU |
| Arabic-script free TTS → Scribe → parser | Demo link draft matches exactly |

## 3. Deviations and proposed additions

1. **PDF.** Invoices, statements and the Passport are real PDFs, not HTML previews. The Passport uses Noto Naskh Arabic, bidi reordering and a QR payload; it remains a **simulation** artefact in sandbox.
2. **Books HTTP mounting.** The business logic lives in `@wassla/business`; the `apps/api` route layer still needs to mount it for the live server. The contract is in OpenAPI and the generated client.
3. **Academy audio.** Lessons are text/quiz data with audio flags; native Darija audio and review are pending.
4. **Scores.** The catalog worked example is reproduced exactly. Seasonal profiles remain `[PROPOSED]`.
5. **AI voice.** Free ElevenLabs works for public/synthetic audio with logging; zero-retention seller audio needs Enterprise.
6. **No legal e-invoice claim.** The fixed legal note stays on every invoice.

## 4. External before demo sign-off

- 100 consenting human recordings and annotation.
- Native Darija review for voice and Academy.
- Enterprise zero-retention or a private provider for seller audio.
- Provider data terms and legal/privacy sign-off.
- Real-phone AT runs (`P4-066`) and visual print QA.
- UI screens owned by Claude.

## 5. Commands

```bash
pnpm --filter @wassla/business test
pnpm --filter @wassla/notifications test
pnpm --filter @wassla/voice test
pnpm --filter @wassla/ai test
pnpm openapi:lint
pnpm openapi:examples
```
