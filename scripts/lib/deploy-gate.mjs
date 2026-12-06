export const DEPLOY_WINDOW_MINUTES = 15;

export function healthPayloadOk(health, environment) {
  return (
    health?.status === 'ok' &&
    environment?.simulation === true &&
    typeof environment?.clock_mode === 'string'
  );
}

export function shouldRollback({ deployed, healthOk }) {
  return deployed === true && healthOk !== true;
}

export function deployDeadline(start, minutes = DEPLOY_WINDOW_MINUTES) {
  return new Date(start.getTime() + minutes * 60_000);
}

export function withinDeployWindow(start, now, minutes = DEPLOY_WINDOW_MINUTES) {
  return now.getTime() - start.getTime() <= minutes * 60_000;
}
