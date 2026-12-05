import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';

const specPath = resolve(process.cwd(), 'openapi/wassla-v1.yaml');
const spec = parse(readFileSync(specPath, 'utf8'));
const failures = [];
const stateChangingMethods = new Set(['post', 'put', 'patch', 'delete']);

function resolveRef(ref) {
  if (!ref.startsWith('#/')) return undefined;
  return ref
    .slice(2)
    .split('/')
    .reduce((node, key) => (node === undefined ? undefined : node[key]), spec);
}

function checkResponse(operationId, status, response) {
  const resolved = response?.$ref ? resolveRef(response.$ref) : response;
  if (!resolved) {
    failures.push(`${operationId} ${status}: unresolved or missing response`);
    return;
  }
  if (status === '204' || status === '304') return;

  const content = resolved.content;
  if (!content || Object.keys(content).length === 0) {
    failures.push(`${operationId} ${status}: response has no content example`);
    return;
  }

  for (const [mediaType, media] of Object.entries(content)) {
    const hasExample =
      media &&
      (media.example !== undefined || (media.examples && Object.keys(media.examples).length > 0));
    if (!hasExample) {
      failures.push(`${operationId} ${status}: ${mediaType} has no example`);
    }
  }
}

if (!spec || spec.openapi !== '3.1.0') {
  failures.push('openapi must be 3.1.0');
}

for (const [path, item] of Object.entries(spec.paths ?? {})) {
  for (const [method, operation] of Object.entries(item)) {
    if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(method)) continue;
    const operationId = operation.operationId ?? `${method.toUpperCase()} ${path}`;

    if (!operation.operationId)
      failures.push(`${method.toUpperCase()} ${path}: missing operationId`);
    if (!operation.summary) failures.push(`${method.toUpperCase()} ${path}: missing summary`);
    if (!operation.tags?.length) failures.push(`${method.toUpperCase()} ${path}: missing tags`);

    const hasProfileRef = operation.responses?.['401'];
    if (!hasProfileRef && operation.security?.length !== 0) {
      failures.push(
        `${method.toUpperCase()} ${path}: authenticated or unknown security with no 401`,
      );
    }

    if (stateChangingMethods.has(method)) {
      const params = operation.parameters ?? [];
      const hasIdempotency = params.some(
        (parameter) =>
          parameter.$ref === '#/components/parameters/IdempotencyKey' ||
          (parameter.in === 'header' && parameter.name === 'Idempotency-Key'),
      );
      if (!hasIdempotency) {
        failures.push(`${method.toUpperCase()} ${path}: missing required Idempotency-Key`);
      }
    }

    for (const [status, response] of Object.entries(operation.responses ?? {})) {
      checkResponse(operationId, status, response);
    }
  }
}

if (failures.length > 0) {
  console.error(`OpenAPI example check failed with ${failures.length} problem(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('OpenAPI example check passed: every documented response has an example.');
