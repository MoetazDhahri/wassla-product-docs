export const BLOCKING_SEVERITIES = new Set(['high', 'critical']);

/**
 * Pure policy for the dependency audit. `pnpm audit --json` returns an
 * `advisories` map; an exception must name the advisory id, an owner, a reason
 * and an expiry date. Expired exceptions fail even if the advisory is gone.
 */
export function evaluateAudit(report, exceptions, now = new Date()) {
  const advisories = Object.values(report?.advisories ?? {});
  const byId = new Map(exceptions.map((entry) => [entry.id, entry]));
  const failures = [];
  const accepted = [];

  for (const advisory of advisories) {
    if (!BLOCKING_SEVERITIES.has(advisory.severity)) continue;
    const id = advisory.github_advisory_id;
    const exception = byId.get(id);
    if (exception) {
      if (new Date(exception.expires_at) >= now) {
        accepted.push({ id, module: advisory.module_name, owner: exception.owner });
        continue;
      }
      failures.push({
        id,
        module: advisory.module_name,
        reason: `exception expired on ${exception.expires_at}`,
      });
      continue;
    }
    failures.push({
      id,
      module: advisory.module_name,
      reason: `${advisory.severity} severity without an exception`,
    });
  }

  for (const exception of exceptions) {
    if (new Date(exception.expires_at) < now) {
      failures.push({
        id: exception.id,
        module: exception.module ?? 'unknown',
        reason: `exception expired on ${exception.expires_at}`,
      });
    }
  }

  return { failures, accepted, blocking: failures.length > 0 };
}
