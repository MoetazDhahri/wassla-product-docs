import type { StaffRole } from '@wassla/auth';
import { localizeHtml, type OpsLocale } from './i18n.js';
import type { OpsCaseContext, SellerSummary } from './case-context.js';
import type { OpsLoginError, OpsLoginState } from './login.js';
import { maskPhone } from './login.js';
import { canOpenSection, findSection, navigationFor, type OpsSectionId } from './navigation.js';
import {
  OPS_IDLE_TIMEOUT_MS,
  OPS_IDLE_WARNING_MS,
  sessionStatusAt,
  type OpsSession,
} from './session.js';
import { simulationBanner, type OpsEnvironment, type SimulationBanner } from './simulation.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const STYLES = `
  :root { color-scheme: light; --ink:#14211a; --muted:#5b6b62; --line:#d8e0db; --surface:#f6f8f7; --accent:#176b4d; --danger:#8a1f1f; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.45 system-ui, -apple-system, Segoe UI, sans-serif; color:var(--ink); background:var(--surface); }
  a { color:var(--accent); }
  a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible { outline:3px solid #0b5c43; outline-offset:2px; }
  .skip { position:absolute; left:-9999px; top:0; background:#fff; padding:8px 12px; z-index:10; }
  .skip:focus { left:8px; }
  .simulation { background:#fff3cd; color:#5a4500; padding:10px 24px; font-weight:600; border-bottom:1px solid #e5d48a; }
  header.top { display:flex; align-items:center; gap:16px; padding:12px 24px; background:#fff; border-bottom:1px solid var(--line); }
  .brand { font-weight:700; letter-spacing:.02em; }
  .env { font-size:12px; text-transform:uppercase; border:1px solid var(--line); border-radius:999px; padding:2px 8px; color:var(--muted); }
  .spacer { flex:1; }
  main.shell { display:grid; grid-template-columns:230px 1fr; min-height:calc(100vh - 120px); }
  nav.side { background:#fff; border-right:1px solid var(--line); padding:16px 12px; }
  nav.side a { display:block; padding:8px 12px; border-radius:8px; text-decoration:none; color:var(--ink); }
  nav.side a[aria-current='page'] { background:#e8f2ed; color:var(--accent); font-weight:650; }
  section.content { padding:24px; }
  h1 { font-size:24px; margin:0 0 8px; }
  .muted { color:var(--muted); }
  .card { background:#fff; border:1px solid var(--line); border-radius:12px; padding:20px; max-width:760px; }
  .login { max-width:420px; margin:64px auto; }
  label { display:block; font-weight:600; margin:14px 0 6px; }
  input { width:100%; padding:10px 12px; border:1px solid var(--line); border-radius:8px; font:inherit; }
  button { margin-top:16px; padding:10px 16px; border:0; border-radius:8px; background:var(--accent); color:#fff; font:inherit; font-weight:650; cursor:pointer; }
  .error { margin-top:14px; padding:10px 12px; border-radius:8px; background:#fbe9e9; color:var(--danger); }
  .warning { margin-top:14px; padding:10px 12px; border-radius:8px; background:#fff3cd; color:#5a4500; }
  tr.overdue { background:#fbe9e9; }
  .card.overdue { border-color:#d58b8b; }
  .filters { display:flex; gap:10px; flex-wrap:wrap; align-items:end; margin:16px 0; background:#fff; border:1px solid var(--line); border-radius:12px; padding:14px; }
  .filters label { margin:0; font-size:13px; }
  .filters input, .filters select { width:auto; min-width:120px; }
  table { border-collapse:collapse; width:100%; background:#fff; border:1px solid var(--line); border-radius:10px; }
  th, td { text-align:start; padding:8px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
  .timeline { list-style:none; padding:0; }
  .timeline li { background:#fff; border:1px solid var(--line); border-radius:10px; padding:10px 12px; margin-bottom:8px; }
  .chips { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
  .chip { border:1px solid var(--line); border-radius:999px; padding:2px 10px; font-size:13px; color:var(--muted); }
  .step { font-size:13px; color:var(--muted); text-transform:uppercase; letter-spacing:.04em; }
`;

function document(title: string, body: string, locale: OpsLocale = 'en'): string {
  return `<!doctype html>
<html lang="${locale}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)} — Wassla Ops</title><style>${STYLES}</style></head>
<body><a class="skip" href="#main">Skip to content</a>${body}</body>
</html>`;
}

function bannerHtml(banner: SimulationBanner): string {
  if (!banner.visible) return '';
  return `<div class="simulation" role="status">${escapeHtml(banner.label)} — ${escapeHtml(banner.detail)}</div>`;
}

const LOGIN_ERRORS: Record<OpsLoginError, string> = {
  invalid_phone: 'Enter a phone number in international format, for example +21650000001.',
  invalid_code: 'That code is not valid. Check the message and try again.',
  challenge_expired: 'The code expired. Start again with your phone number.',
  invalid_second_factor: 'That second-factor code is not valid.',
  unexpected_step: 'Start the sign-in flow again.',
};

export interface OpsLoginPageInput {
  readonly environment: OpsEnvironment;
  readonly simulationMode?: boolean;
  readonly state?: OpsLoginState | null;
  readonly notice?: string | null;
  readonly locale?: OpsLocale;
}

export function renderLoginPage(input: OpsLoginPageInput): string {
  const banner = simulationBanner(input.environment, input.simulationMode);
  const state = input.state ?? null;
  const step = state?.step ?? 'phone';
  const error = state?.error ? LOGIN_ERRORS[state.error] : null;
  const notice = input.notice ? `<p class="warning">${escapeHtml(input.notice)}</p>` : '';

  let fields: string;
  if (step === 'otp') {
    fields = `<p class="step">Step 2 of 3</p>
      <p>We sent a code to <strong>${escapeHtml(state?.phone ? maskPhone(state.phone) : '')}</strong>.</p>
      <label for="otp">SMS code</label>
      <input id="otp" name="code" inputmode="numeric" autocomplete="one-time-code" required>
      <button type="submit">Verify code</button>`;
  } else if (step === 'second_factor') {
    fields = `<p class="step">Step 3 of 3</p>
      <label for="second-factor">Authenticator code</label>
      <input id="second-factor" name="code" inputmode="numeric" autocomplete="one-time-code" required>
      <button type="submit">Open the console</button>`;
  } else {
    fields = `<p class="step">Step 1 of 3</p>
      <label for="phone">Work phone number</label>
      <input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="+21650000001" required>
      <button type="submit">Send code</button>`;
  }

  return localizeHtml(
    document(
      'Sign in',
      `${bannerHtml(banner)}
    <header class="top"><span class="brand">Wassla Ops</span><span class="env">${escapeHtml(input.environment)}</span><span class="spacer"></span></header>
    <main class="login card" id="main" aria-labelledby="login-title">
      <h1 id="login-title">Sign in</h1>
      <p class="muted">Staff access uses a phone code and an authenticator code. Every action is audited.</p>
      ${notice}
      ${fields}
      ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
      <p class="muted" style="margin-top:20px;font-size:13px">Idle sessions lock after 15 minutes.</p>
    </main>`,
      input.locale ?? 'en',
    ),
    input.locale ?? 'en',
  );
}

export interface OpsShellInput {
  readonly session: OpsSession | null;
  readonly environment: OpsEnvironment;
  readonly simulationMode?: boolean;
  readonly activeSection?: OpsSectionId;
  readonly content?: string;
  readonly now?: Date;
  readonly notice?: string | null;
  readonly locale?: OpsLocale;
}

function shellHeader(
  environment: OpsEnvironment,
  banner: SimulationBanner,
  session: OpsSession,
): string {
  return `${bannerHtml(banner)}
    <header class="top">
      <span class="brand">Wassla Ops</span>
      <span class="env">${escapeHtml(environment)}</span>
      <span class="spacer"></span>
      <span class="muted">${escapeHtml(session.staffId)} · ${escapeHtml(session.role)}</span>
      <form method="post" action="/ops/logout"><button type="submit">Sign out</button></form>
    </header>`;
}

function sidebar(role: StaffRole, active: OpsSectionId): string {
  const links = navigationFor(role)
    .map((item) => {
      const current = item.id === active ? ' aria-current="page"' : '';
      return `<a href="${escapeHtml(item.path)}"${current}>${escapeHtml(item.label)}</a>`;
    })
    .join('');
  return `<nav class="side" aria-label="Ops sections">${links}</nav>`;
}

/**
 * P2-016 shell. The simulation banner is rendered on every page, navigation is
 * filtered by the authoritative role matrix, and the shell itself never holds
 * seller data — callers supply content after a case context is opened.
 */
export function renderOpsShell(input: OpsShellInput): string {
  const now = input.now ?? new Date();
  const locale = input.locale ?? 'en';
  const banner = simulationBanner(input.environment, input.simulationMode);

  if (!input.session) {
    return renderLoginPage({
      environment: input.environment,
      ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
      notice: input.notice ?? null,
      locale,
    });
  }

  const status = sessionStatusAt(input.session, now);
  if (status === 'expired') {
    return renderLoginPage({
      environment: input.environment,
      ...(input.simulationMode === undefined ? {} : { simulationMode: input.simulationMode }),
      notice: input.notice ?? 'Your session expired after 15 idle minutes. Sign in again.',
      locale,
    });
  }

  const active = input.activeSection ?? 'overview';
  const allowed = canOpenSection(input.session.role, active);
  const section = findSection(active);
  const warning =
    status === 'warning'
      ? `<p class="warning" role="status">Your session locks in one minute. Save any draft and continue.</p>`
      : '';

  const body = allowed
    ? `${warning}${input.content ?? ''}`
    : `${warning}<h1>Not authorised</h1><p class="muted">Your role cannot open ${escapeHtml(section?.label ?? active)}.</p>`;

  return localizeHtml(
    document(
      section?.label ?? 'Ops',
      `${shellHeader(input.environment, banner, input.session)}
    <main class="shell" id="main">
      ${sidebar(input.session.role, active)}
      <section class="content" aria-live="polite">
        ${body}
      </section>
    </main>`,
      locale,
    ),
    locale,
  );
}

export interface OpsSectionPageInput extends OpsShellInput {
  readonly session: OpsSession;
  readonly activeSection: OpsSectionId;
  readonly caseContext: OpsCaseContext;
}

function sellerCard(seller: SellerSummary): string {
  return `<div class="card">
    <h2>${escapeHtml(seller.displayName)}</h2>
    <p class="muted">Seller ${escapeHtml(seller.sellerId)} · level ${escapeHtml(seller.level)} · ${escapeHtml(seller.phoneMasked)}</p>
  </div>`;
}

/** Placeholder for the OP-xx screens owned by P2-017/P2-019 and later tickets. */
export function renderOpsSectionPage(input: OpsSectionPageInput): string {
  const item = findSection(input.activeSection);
  const seller = input.caseContext.visibleSeller;
  const screens = item?.screenIds.length
    ? `<div class="chips">${item.screenIds.map((screen) => `<span class="chip">${escapeHtml(screen)}</span>`).join('')}</div>`
    : '';

  let content: string;
  if (input.activeSection === 'overview') {
    content = `<h1>Overview</h1>
      <p class="muted">Queues show counts and the age of the oldest item. No seller data is loaded on the overview.</p>
      ${screens}`;
  } else if (seller) {
    content = `<h1>${escapeHtml(item?.label ?? input.activeSection)}</h1>${sellerCard(seller)}${screens}`;
  } else {
    content = `<h1>${escapeHtml(item?.label ?? input.activeSection)}</h1>
      <p class="muted">No seller data is shown until a case is opened.</p>
      ${screens}`;
  }

  return renderOpsShell({ ...input, content });
}

export function idleTimeSummary(): string {
  return `Idle lock: ${OPS_IDLE_TIMEOUT_MS / 60_000} minutes; warning at ${(OPS_IDLE_TIMEOUT_MS - OPS_IDLE_WARNING_MS) / 60_000} minutes.`;
}
