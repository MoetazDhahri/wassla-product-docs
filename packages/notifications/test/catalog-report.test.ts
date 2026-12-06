import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

function runReport(args: string[] = []): { status: number; output: string } {
  try {
    const output = execFileSync(process.execPath, ['scripts/catalog-report.mjs', ...args], {
      cwd: packageRoot,
      encoding: 'utf8',
    });
    return { status: 0, output };
  } catch (error) {
    const failed = error as { status?: number; stdout?: string };
    return { status: failed.status ?? 1, output: failed.stdout ?? '' };
  }
}

test('the catalog report counts the BL11 gap and exits zero', () => {
  const { status, output } = runReport();

  assert.equal(status, 0);
  assert.match(output, /BL11 events with an NT-\* id: \d+/);
  assert.match(output, /Templates in the catalog:\s+\d+/);
  assert.match(output, /Gaps:\s+\d+/);
});

test('strict mode fails while templates are missing', () => {
  const { status, output } = runReport(['--strict']);

  // The catalog is deliberately incomplete until P4-017; the report proves it.
  assert.equal(status, 1);
  assert.match(output, /Missing:/);
  assert.match(output, /NT-O0\d/);
});
