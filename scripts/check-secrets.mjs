import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { extname } from 'node:path';

const MAX_FILE_BYTES = 1_000_000;
const textExtensions = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.yaml',
  '.yml',
  '.md',
  '.txt',
  '.env',
  '.example',
  '.toml',
  '.sql',
  '.sh',
  '.ps1',
]);

const patterns = [
  {
    name: 'private key',
    regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  },
  { name: 'AWS access key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'GitHub token', regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: 'Anthropic key', regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/ },
  { name: 'Stripe live key', regex: /\bsk_live_[A-Za-z0-9]{20,}\b/ },
  { name: 'Slack token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  {
    name: 'long generic secret assignment',
    regex: /\b(?:api[_-]?key|secret|password|token)\b\s*[:=]\s*['"][A-Za-z0-9_./+=-]{32,}['"]/i,
  },
];

function trackedFiles() {
  const output = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' });
  return output.split('\0').filter(Boolean);
}

const failures = [];

for (const file of trackedFiles()) {
  const base = file.split('/').pop() ?? file;
  if (base === '.env' || (base.startsWith('.env.') && !base.endsWith('.example'))) {
    failures.push(`${file}: environment file must never be committed`);
    continue;
  }

  if (!textExtensions.has(extname(file))) continue;

  let size;
  try {
    size = statSync(file).size;
  } catch {
    continue;
  }
  if (size > MAX_FILE_BYTES) continue;

  const content = readFileSync(file, 'utf8');
  for (const pattern of patterns) {
    if (pattern.regex.test(content)) {
      failures.push(`${file}: possible ${pattern.name}`);
    }
  }
}

if (failures.length > 0) {
  console.error(`Secret scan failed with ${failures.length} finding(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Secret scan passed: no tracked .env files or known secret patterns.');
