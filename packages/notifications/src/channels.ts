/**
 * Notification channels on sandbox rails, `P4-010`.
 *
 * Each sender turns one notification record into one delivery attempt and
 * reports `delivered`, `failed` or `unknown` (`BL11` §5, ADR-012). There is no
 * real provider here: the sandbox rails are deterministic, and the behaviour is
 * injectable so the failure paths can be tested the same way as the happy path.
 *
 * Credentials never live in this package. A sender asks an injected
 * `SecretStore` for its key at send time, which is how `P2-005`'s secret store
 * plugs in. A missing credential is a `failed` attempt, not a crash.
 */

import type { Channel, Locale } from './types.ts';

/** The three outcomes a rail can report (`P4-010` acceptance). */
export type DeliveryStatus = 'delivered' | 'failed' | 'unknown';

/**
 * What a sender is asked to deliver. `recipientRef` is an opaque handle
 * (a seller id, a hashed address) — never an email address or a phone number,
 * so an attempt can be logged without personal data (`BR-SEC-06`).
 */
export interface OutboundMessage {
  notificationId: string;
  templateKey: string;
  eventId: string;
  channel: Channel;
  locale: Locale;
  title: string;
  body: string;
  dedupeKey: string;
  recipientRef: string;
}

export interface DeliveryResult {
  status: DeliveryStatus;
  /** Provider id, when the rail returns one. */
  providerMessageId?: string;
  /** Short machine reason for a failed or unknown attempt; never message text. */
  reason?: string;
}

/** One attempt, as Ops sees it in the delivery log (`P4-018`). */
export interface DeliveryAttempt extends DeliveryResult {
  notificationId: string;
  templateKey: string;
  eventId: string;
  channel: Channel;
  dedupeKey: string;
  recipientRef: string;
  attemptedAt: Date;
}

/** `P2-005`'s secret store, viewed from a sender. */
export interface SecretStore {
  get(name: string): Promise<string | undefined>;
}

/** A fixed map of secrets, for local runs and tests. */
export function staticSecretStore(values: Readonly<Record<string, string>>): SecretStore {
  return {
    async get(name) {
      return values[name];
    },
  };
}

export interface ChannelSender {
  readonly channel: Channel;
  send(message: OutboundMessage): Promise<DeliveryResult>;
}

/** How a sandbox rail behaves on the next send. */
export type SandboxBehaviour = 'delivered' | 'failed' | 'unknown' | 'throw';

export interface SandboxSenderOptions {
  channel: Channel;
  /** Secret name the sender reads from the store, for example `sms.apiKey`. */
  secretName: string;
  secrets: SecretStore;
  /** Defaults to `delivered`. */
  behaviour?: SandboxBehaviour;
  /** Deterministic provider id prefix; defaults to the channel name. */
  providerPrefix?: string;
  /** Override the behaviour per send, for a failure-injection test. */
  nextBehaviour?: () => SandboxBehaviour;
}

/**
 * A deterministic channel sender. It reads its credential from the store on
 * every send, so rotating a secret needs no restart.
 */
export function createSandboxSender(options: SandboxSenderOptions): ChannelSender {
  return {
    channel: options.channel,
    async send(message) {
      const credential = await options.secrets.get(options.secretName);
      if (credential === undefined || credential.length === 0) {
        return { status: 'failed', reason: 'missing_credential' };
      }

      const behaviour = options.nextBehaviour?.() ?? options.behaviour ?? 'delivered';

      switch (behaviour) {
        case 'throw':
          throw new Error('sandbox provider threw');
        case 'failed':
          return { status: 'failed', reason: 'provider_rejected' };
        case 'unknown':
          return { status: 'unknown', reason: 'provider_timeout' };
        case 'delivered':
          return {
            status: 'delivered',
            providerMessageId: `${options.providerPrefix ?? options.channel}-${message.notificationId}`,
          };
      }
    },
  };
}

/** The credential names the sandbox rails expect, so a config file can mirror them. */
export const SANDBOX_SECRET_NAMES = {
  push: 'push.apiKey',
  sms: 'sms.apiKey',
  whatsapp: 'whatsapp.apiKey',
  email: 'email.apiKey',
} as const;

export type CredentialChannel = keyof typeof SANDBOX_SECRET_NAMES;

export interface SandboxSendersOptions {
  secrets: SecretStore;
  behaviour?: SandboxBehaviour;
  /** Per-channel override, so one rail can fail while the others deliver. */
  behaviours?: Partial<Record<CredentialChannel, SandboxBehaviour>>;
}

/**
 * Builds the four external rails. `in-app` is not here: it is stored by the
 * in-app centre, not delivered by a provider.
 */
export function createSandboxSenders(
  options: SandboxSendersOptions,
): Partial<Record<Channel, ChannelSender>> {
  const senders: Partial<Record<Channel, ChannelSender>> = {};

  for (const channel of Object.keys(SANDBOX_SECRET_NAMES) as CredentialChannel[]) {
    const behaviour: SandboxBehaviour =
      options.behaviours?.[channel] ?? options.behaviour ?? 'delivered';

    senders[channel] = createSandboxSender({
      channel,
      secretName: SANDBOX_SECRET_NAMES[channel],
      secrets: options.secrets,
      behaviour,
    });
  }

  return senders;
}
