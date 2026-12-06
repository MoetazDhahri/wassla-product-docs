import { copyFileSync } from 'node:fs';

// tsc does not emit hand-off copies of .d.ts inputs, so the generated types are copied
// next to the compiled files. Without them every consumer sees `any` for the contract.
for (const file of ['schema.d.ts', 'schema-all.d.ts']) {
  copyFileSync(
    new URL(`../src/${file}`, import.meta.url),
    new URL(`../dist/${file}`, import.meta.url),
  );
}
