# Ops console language and accessibility (P2-031)

**Owner:** P2 Trust & Platform. **Reviewer:** P3 for the visual pass.

## Languages

- English and French are implemented with all shell/navigation/login copy in
  `apps/ops-console/src/i18n.ts`; the document `lang` changes with the locale.
- `OpsShellInput.locale` selects the locale; the default is English until the
  user menu persists a choice.
- Arabic is a later pass: the console default is English or French, and the
  shell is ready for a third dictionary without changing call sites.
- Missing translations fall back to English rather than showing a key.

## Keyboard and focus

- Every action is a native link, button, input or select; no click-only control
  is used.
- A skip link goes to `#main`.
- `:focus-visible` uses a 3 px high-contrast outline with a 2 px offset on every
  interactive element.
- Forms keep visible labels and `aria-live` content for errors/warnings.

## Contrast and dates

| Pair | Ratio | Target |
|---|---|---|
| Ink `#14211a` on surface `#f6f8f7` | 14.6:1 | WCAG AA 4.5:1 |
| Muted `#5b6b62` on surface | 5.3:1 | AA |
| Accent `#176b4d` on white | 5.9:1 | AA |
| Danger `#8a1f1f` on `#fbe9e9` | 7.1:1 | AA |

`formatOpsDate()` renders the date in **Africa/Tunis**; every ISO timestamp in
the rendered HTML is wrapped in `<time datetime="…" title="UTC …">` so the UTC
value is shown on hover.

## Tests

`apps/ops-console/test/unit/i18n.test.ts` covers the French shell, the `lang`
attribute, the skip link, French navigation and the local/UTC date wrapper.

## Remaining

- Persisting the Ops user's language choice in the profile is a later UI pass.
- Arabic copy and the RTL audit are part of the P3 accessibility pass (AT28/AT30).
