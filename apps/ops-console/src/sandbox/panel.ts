import type { AuditLog } from '@wassla/audit';
import { assertPermission, can, type StaffRole } from '@wassla/auth';

export type SandboxClockMode = 'REAL' | 'ACCELERATED' | 'MANUAL';

export interface SandboxControls {
  advanceClock(minutes: number): Promise<void>;
  forcePartnerOutcome(outcome: 'CAPTURED' | 'DECLINED' | 'FAILED'): Promise<void>;
  resetToSeed(): Promise<void>;
}

export interface SandboxPanelInput {
  readonly role: StaffRole;
  readonly simulationMode: boolean;
  readonly clockMode: SandboxClockMode;
  readonly simulatedDate: Date | null;
}

export function canSeeSandboxPanel(role: StaffRole, simulationMode: boolean): boolean {
  return simulationMode && can(role, 'sandbox:control');
}

/** P2-025: the panel exists only when simulation is on and the role allows it. */
export function renderSandboxPanel(input: SandboxPanelInput): string {
  if (!canSeeSandboxPanel(input.role, input.simulationMode)) return '';
  const date = input.simulatedDate?.toISOString() ?? 'real clock';
  return `<div class="card sandbox-panel">
    <h2>Sandbox controls</h2>
    <p class="muted">Clock ${input.clockMode} · simulated date ${date}</p>
    <form method="post" action="/ops/sandbox/advance">
      <label for="minutes">Advance clock (minutes)</label>
      <input id="minutes" name="minutes" inputmode="numeric" value="60">
      <button type="submit">Advance</button>
    </form>
    <form method="post" action="/ops/sandbox/outcome">
      <label for="outcome">Force partner outcome</label>
      <select id="outcome" name="outcome">
        <option value="CAPTURED">CAPTURED</option>
        <option value="DECLINED">DECLINED</option>
        <option value="FAILED">FAILED</option>
      </select>
      <button type="submit">Force</button>
    </form>
    <form method="post" action="/ops/sandbox/reset"><button type="submit">Reset to seed</button></form>
  </div>`;
}

export async function handleSandboxAction(input: {
  readonly role: StaffRole;
  readonly controls: SandboxControls;
  readonly audit: Pick<AuditLog, 'record'>;
  readonly staffId: string;
  readonly action: 'advance' | 'outcome' | 'reset';
  readonly form: Readonly<Record<string, string | undefined>>;
  readonly traceId?: string | null;
}): Promise<{ ok: boolean; message: string }> {
  assertPermission(input.role, 'sandbox:control');

  if (input.action === 'advance') {
    const minutes = Number(input.form.minutes ?? '');
    if (!Number.isSafeInteger(minutes) || minutes <= 0 || minutes > 60 * 24 * 30) {
      return { ok: false, message: 'Enter a positive number of minutes.' };
    }
    await input.controls.advanceClock(minutes);
  } else if (input.action === 'outcome') {
    const outcome = input.form.outcome;
    if (outcome !== 'CAPTURED' && outcome !== 'DECLINED' && outcome !== 'FAILED') {
      return { ok: false, message: 'Choose a partner outcome.' };
    }
    await input.controls.forcePartnerOutcome(outcome);
  } else {
    await input.controls.resetToSeed();
  }

  await input.audit.record({
    actor: { type: 'staff', id: input.staffId },
    action: 'sandbox.control',
    subject: { type: 'sandbox', id: input.action },
    outcome: 'success',
    summary: `Sandbox control: ${input.action}`,
    traceId: input.traceId ?? null,
  });
  return { ok: true, message: 'Sandbox control applied.' };
}
