import { deployDeadline, healthPayloadOk, shouldRollback } from './lib/deploy-gate.mjs';

const enabled = process.env.SANDBOX_DEPLOY_ENABLED === 'true';
if (!enabled) {
  console.log('Sandbox deploy is disabled (set repository variable SANDBOX_DEPLOY_ENABLED=true).');
  process.exit(0);
}

const deployHook = process.env.SANDBOX_DEPLOY_HOOK;
const rollbackHook = process.env.SANDBOX_ROLLBACK_HOOK;
const healthUrl = process.env.SANDBOX_HEALTH_URL;
const environmentUrl = new URL('/v1/meta/environment', healthUrl).toString();
const timeoutSeconds = Number(process.env.SANDBOX_HEALTH_TIMEOUT_SECONDS ?? '600');

if (!deployHook || !rollbackHook || !healthUrl) {
  console.error('SANDBOX_DEPLOY_HOOK, SANDBOX_ROLLBACK_HOOK and SANDBOX_HEALTH_URL are required.');
  process.exit(1);
}

const started = new Date();
const payload = {
  ref: process.env.GITHUB_REF ?? 'local',
  sha: process.env.GITHUB_SHA ?? 'local',
  artifact: process.env.SANDBOX_ARTIFACT ?? 'apps',
};

async function post(url, body) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Deploy hook failed with ${response.status}`);
  return response.json().catch(() => ({}));
}

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Health request failed with ${response.status}`);
  return response.json();
}

let deployed = false;
try {
  const result = await post(deployHook, payload);
  deployed = true;
  console.log(`Deployed ${payload.sha} to ${result.url ?? 'the sandbox'}.`);

  const deadline = deployDeadline(started, Math.max(1, Math.ceil(timeoutSeconds / 60)));
  let healthy = false;
  while (Date.now() < deadline.getTime()) {
    try {
      const [health, environment] = await Promise.all([
        getJson(healthUrl),
        getJson(environmentUrl),
      ]);
      if (healthPayloadOk(health, environment)) {
        healthy = true;
        break;
      }
    } catch (error) {
      console.log(`Waiting for health: ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 5_000));
  }

  if (shouldRollback({ deployed, healthOk: healthy })) {
    console.error('Health check did not pass; rolling back the image.');
    await post(rollbackHook, { ...payload, reason: 'health_check_failed' });
    process.exit(1);
  }

  console.log(`Sandbox healthy by ${deadline.toISOString()}; simulation flag verified.`);
} catch (error) {
  console.error(error.message);
  if (deployed) {
    await post(rollbackHook, { ...payload, reason: 'deploy_failed' }).catch(() => undefined);
  }
  process.exit(1);
}
