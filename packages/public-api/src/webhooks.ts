import { createHmac, timingSafeEqual } from 'node:crypto';

export interface SignWebhookInput {
  readonly secret: string;
  readonly eventId: string;
  readonly body: string;
  readonly timestamp: Date | number;
}

export interface VerifyWebhookInput {
  readonly secret: string;
  readonly eventId: string;
  readonly body: string;
  readonly header: string;
  readonly now?: Date;
  readonly toleranceSeconds?: number;
  readonly previousSecrets?: readonly string[];
}

export interface WebhookRetryPolicy {
  readonly maxAttempts: number;
  readonly baseSeconds: number;
  readonly maxSeconds: number;
  readonly jitterRatio: number;
}

export const DEFAULT_WEBHOOK_RETRY_POLICY: WebhookRetryPolicy = {
  maxAttempts: 5,
  baseSeconds: 30,
  maxSeconds: 3_600,
  jitterRatio: 0.2,
};

export interface WebhookRetryPlan {
  readonly retry: boolean;
  readonly nextAttempt: number;
  readonly delaySeconds: number;
  readonly nextAttemptAt: Date;
}

/** BR-SEC-09: sign `${timestamp}.${eventId}.${body}` with HMAC-SHA256. */
export function signWebhook(input: SignWebhookInput): string {
  const timestamp = unixSeconds(input.timestamp);
  return `t=${timestamp},v1=${hmac(input.secret, timestamp, input.eventId, input.body)}`;
}

export function verifyWebhook(input: VerifyWebhookInput): boolean {
  const tolerance = input.toleranceSeconds ?? 300;
  const now = input.now ?? new Date();
  const header = parseHeader(input.header);
  if (!header) return false;

  const age = Math.abs(Math.floor(now.getTime() / 1_000) - header.timestamp);
  if (age > tolerance) return false;

  const expected = hmac(input.secret, header.timestamp, input.eventId, input.body);
  if (safeEqual(expected, header.signature)) return true;

  return (input.previousSecrets ?? []).some((secret) =>
    safeEqual(hmac(secret, header.timestamp, input.eventId, input.body), header.signature),
  );
}

export function webhookRetryPlan(
  attempt: number,
  now: Date,
  policy: WebhookRetryPolicy = DEFAULT_WEBHOOK_RETRY_POLICY,
  random: () => number = Math.random,
): WebhookRetryPlan {
  const nextAttempt = attempt + 1;
  if (attempt < 1 || nextAttempt > policy.maxAttempts) {
    return {
      retry: false,
      nextAttempt,
      delaySeconds: 0,
      nextAttemptAt: now,
    };
  }
  const base = policy.baseSeconds * 2 ** (attempt - 1);
  const jitter = 1 + policy.jitterRatio * (2 * random() - 1);
  const delaySeconds = Math.min(policy.maxSeconds, Math.round(base * jitter));
  return {
    retry: true,
    nextAttempt,
    delaySeconds,
    nextAttemptAt: new Date(now.getTime() + delaySeconds * 1_000),
  };
}

function hmac(secret: string, timestamp: number, eventId: string, body: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${eventId}.${body}`).digest('base64url');
}

function parseHeader(header: string): { timestamp: number; signature: string } | null {
  const fields = new Map<string, string>();
  for (const part of header.split(',')) {
    const [key, value] = part.split('=', 2);
    if (key && value) fields.set(key.trim(), value.trim());
  }
  const timestamp = Number(fields.get('t'));
  const signature = fields.get('v1');
  if (!Number.isSafeInteger(timestamp) || !signature) return null;
  return { timestamp, signature };
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function unixSeconds(value: Date | number): number {
  return typeof value === 'number' ? Math.floor(value) : Math.floor(value.getTime() / 1_000);
}
