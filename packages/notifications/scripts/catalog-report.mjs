/**
 * Reports which `NT-*` notifications of `BL11` still have no template.
 *
 * `P4-017` asks for a template per event in three languages. Writing them is
 * copy work that needs a native reviewer; this script makes the remaining gap
 * exact and machine-readable instead of a vibe.
 *
 * Usage:
 *   node scripts/catalog-report.mjs           # report, exit 0
 *   node scripts/catalog-report.mjs --strict  # exit 1 when anything is missing
 */

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..', '..');
const catalogPath = join(root, '01-business-logic', '11-notifications-catalog.md');
const templatesPath = join(here, '..', 'data', 'templates.json');
const locales = ['ar-TN', 'fr', 'en'];

const markdown = readFileSync(catalogPath, 'utf8');
const catalog = JSON.parse(readFileSync(templatesPath, 'utf8'));

const idsInDoc = [...new Set(markdown.match(/\bNT-[A-Z]{1,2}\d{2}\b/g) ?? [])].sort();

const byId = new Map();
for (const template of catalog.templates) {
  byId.set(template.notificationId, template);
}

const missing = [];
for (const id of idsInDoc) {
  const template = byId.get(id);
  if (!template) {
    missing.push({ id, kind: 'no template' });
    continue;
  }
  for (const locale of locales) {
    if (!template.locales[locale]) {
      missing.push({ id, kind: `missing ${locale}` });
    }
  }
}

const covered = idsInDoc.length - new Set(missing.map((entry) => entry.id)).size;

console.log(`BL11 events with an NT-* id: ${idsInDoc.length}`);
console.log(`Templates in the catalog:    ${catalog.templates.length}`);
console.log(`Covered events:              ${covered}`);
console.log(`Gaps:                        ${missing.length}`);
console.log('');

if (missing.length > 0) {
  console.log('Missing:');
  for (const entry of missing) {
    console.log(`  ${entry.id}  ${entry.kind}`);
  }
}

process.exit(process.argv.includes('--strict') && missing.length > 0 ? 1 : 0);
