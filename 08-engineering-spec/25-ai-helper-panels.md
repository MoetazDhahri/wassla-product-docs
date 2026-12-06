# AI helper panels (P2-042)

**Owner:** P2 Trust & Platform. **Dependencies:** P4-043 (dispute helper) and
P4-044 (KYC pre-check) supply recommendations through `AiHelperSource`.

## Behaviour

- The dispute detail and KYC case pages accept an optional `aiRecommendation`;
  when present `renderAiHelperPanel()` renders it beside the case.
- The panel is labelled **AI-generated recommendation — not a decision**, shows
  the model, time and confidence, and never pre-fills the decision form.
- Buyer/document text is escaped and marked `data-ai-output="read-only"` /
  `aria-readonly`, so it is displayed as data and cannot trigger an action
  (`BR-AI-05`).
- Ops can **accept as a note**, **edit** (text required) or **ignore**. Each
  choice is audited as `ai.helper.accepted/edited/ignored`; accepting only saves
  a note and never changes the case decision (`BR-AI-04`).
- If the model is unavailable or throws, the service returns `null` and the
  panel says the helper is unavailable; the case still opens normally
  (`BR-AI-12`).

## Tests

`apps/ops-console/test/unit/ai-helper.test.ts` covers the label, escaping, the
unavailable fallback, all three audited choices, the edit validation and the
role check.
