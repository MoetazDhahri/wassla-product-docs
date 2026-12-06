import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { evaluateAudit } from './lib/audit-policy.mjs';

const policyFile = process.env.AUDIT_EXCEPTIONS_FILE ?? 'security/audit-exceptions.json';
const policy = JSON.parse(readFileSync(policyFile, 'utf8'));
const result = spawnSync('pnpm audit --json', {
  encoding: 'utf8',
  shell: true,
});
const raw = result.stdout?.trim();
if (!raw) {
  console.error('Dependency audit produced no JSON output.');
  process.exit(1);
}

const report = JSON.parse(raw);
const { failures, accepted } = evaluateAudit(report, policy.exceptions ?? []);

if (accepted.length > 0) {
  console.log('Accepted advisories:');
  for (const entry of accepted) {
    console.log(`- ${entry.id} ${entry.module} (owner ${entry.owner})`);
  }
}

if (failures.length > 0) {
  console.error(`Dependency audit failed with ${failures.length} finding(s):`);
  for (const failure of failures) {
    console.error(`- ${failure.id} ${failure.module}: ${failure.reason}`);
  }
  process.exit(1);
}

console.log('Dependency audit passed: no unexcepted high or critical advisories.');
