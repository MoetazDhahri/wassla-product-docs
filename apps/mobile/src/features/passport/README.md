# Passport, scores and consents (SC-38 to SC-42)

Screens: `passport/PassportScreen` (SC-38), `scores/ScoresScreen` (SC-39), `scores/ScoreExplanationScreen`
(SC-40), `consents/ShareScreen` (SC-41), `consents/ConsentsScreen` (SC-42). The scores are readiness
indicators, never a credit decision (ADR-016): the fixed sentences are pinned by `test/passport-copy.test.ts`.

What the contract does not have, so the screens leave it out or derive it:

- No endpoint for the nine Passport field values or a verification QR: SC-38 lists the nine field names and
  shows a QR placeholder.
- No "Show scores on my Passport" setting, peer comparison, access log or Academy lesson: not shown.
- Scores have no `partial` flag and no "not enough data" state, and `level` has three values (LOW, MEDIUM, HIGH).
  The four level words are computed from the number (BR-SCR-04); not-enough-data is derived from `/v1/passport`
  (8 weeks and 30 transactions for Business Health, 12 weeks for Financing Readiness). The "Partial" tag is built
  into the gauge but never shown until the API sends the flag.
- Indicators have no per-seller reason text, only `tip_key`: the reason and actions come from app copy keyed by
  indicator `code`; unknown codes degrade to a neutral label.
- `StepUpPurpose` has no consent value: `CONSENT_STEP_UP_PURPOSE` in `consents/consents-api.ts` uses
  `assistant_confirm` until the contract adds one.
- No endpoint to re-download an earlier PDF: "Download PDF" works for the export made in this session.
