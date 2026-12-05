import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const appPackageNames = new Map([
  ['@wassla/api', 'api'],
  ['@wassla/mobile', 'mobile'],
  ['@wassla/checkout-web', 'checkout-web'],
  ['@wassla/ops-console', 'ops-console'],
]);
const importPattern =
  /(?:import\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?|export\s+(?:type\s+)?[^'"]*?\s+from\s+|import\s*\()\s*['"]([^'"]+)['"]/g;

function walk(directory) {
  const entries = [];
  for (const name of readdirSync(directory)) {
    if (['node_modules', 'dist', '.turbo', 'coverage'].includes(name)) continue;
    const path = join(directory, name);
    const stats = statSync(path);
    if (stats.isDirectory()) entries.push(...walk(path));
    else if (sourceExtensions.has(name.slice(name.lastIndexOf('.')))) entries.push(path);
  }
  return entries;
}

function workspaceArea(path) {
  const parts = relative(root, path).split(sep);
  if (parts[0] === 'apps' && parts[1]) return { kind: 'app', name: parts[1] };
  if (parts[0] === 'packages' && parts[1]) return { kind: 'package', name: parts[1] };
  return { kind: 'root', name: '' };
}

const failures = [];
const sourceRoots = [join(root, 'apps'), join(root, 'packages')];

for (const sourceRoot of sourceRoots) {
  for (const file of walk(sourceRoot)) {
    const source = workspaceArea(file);
    const content = readFileSync(file, 'utf8');

    for (const match of content.matchAll(importPattern)) {
      const specifier = match[1];
      if (!specifier) continue;

      let targetArea;
      if (specifier.startsWith('.')) {
        targetArea = workspaceArea(resolve(dirname(file), specifier));
      } else if (appPackageNames.has(specifier)) {
        targetArea = { kind: 'app', name: appPackageNames.get(specifier) };
      }

      if (!targetArea) continue;

      if (source.kind === 'app' && targetArea.kind === 'app' && targetArea.name !== source.name) {
        failures.push(
          `${relative(root, file)}: ${source.name} imports ${targetArea.name} (${specifier})`,
        );
      }

      if (source.kind === 'package' && targetArea.kind === 'app') {
        failures.push(`${relative(root, file)}: package imports app ${targetArea.name}`);
      }
    }
  }
}

if (failures.length > 0) {
  console.error(`Import boundary check failed with ${failures.length} violation(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Import boundary check passed: apps do not import apps; packages do not import apps.');
