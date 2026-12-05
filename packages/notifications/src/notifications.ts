/**
 * Notification building, `P4-005`.
 *
 * Given a template key, the event that caused it and the recipient's
 * preferences, this produces one queued notification record per allowed
 * channel (`BL11` §5). Nothing is sent here: the channel senders arrive in
 * `P4-010` and the retry and fallback logic in `P4-018`.
 */

import {
  allowedChannels,
  renderLocalized,
  resolveLocale
} from "./registry.ts";
import type { TemplateRegistry } from "./registry.ts";

import type {
  Audience,
  Channel,
  Locale,
  Logger,
  NotificationPreferences,
  NotificationRecord
} from "./types.ts";

/** `event_id + audience + template_key` (`BL11` §5). */
export function dedupeKey(eventId: string, audience: Audience, templateKey: string): string {
  return `${eventId}:${audience}:${templateKey}`;
}

function assertValidDate(value: Date, label: string): Date {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new TypeError(`${label} must be a valid Date`);
  }
  return value;
}

export interface BuildNotificationsInput {
  registry: TemplateRegistry;
  templateKey: string;
  eventId: string;
  /** Values for the template's named parameters. */
  data?: Readonly<Record<string, string | number>>;
  preferences: NotificationPreferences;
  /** The caller's clock; nothing here reads the system time. */
  now: Date;
  logger?: Logger;
}

/**
 * Builds the notification records for one event.
 *
 * ```ts
 * const records = buildNotifications({
 *   registry, templateKey: "order.held.seller", eventId: "evt-1",
 *   data: { buyerFirstName: "Sami", product: "Huile 5L", amount: "€80.00", shipByDate: "15/01" },
 *   preferences: { locale: "ar-TN" }, now: new Date()
 * });
 * records.length; // 3: push, whatsapp, sms
 * ```
 */
export function buildNotifications(input: BuildNotificationsInput): NotificationRecord[] {
  const now = assertValidDate(input.now, "now");
  const template = input.registry.get(input.templateKey);
  const resolved = resolveLocale(template, input.preferences.locale, input.logger);
  const rendered = renderLocalized(template, resolved.localized, input.data ?? {});
  const channels = allowedChannels(template, input.preferences);
  const key = dedupeKey(input.eventId, template.audience, template.key);

  if (channels.length === 0) {
    // A critical or action message must never disappear without a trace.
    // `BL11` §3 asks for a channel fallback; until `P4-018` lands, at least
    // say so, so the gap is visible instead of silent.
    if (template.mandatory || template.priority === "critical") {
      input.logger?.warn("notification has no allowed channel", {
        templateKey: template.key,
        eventId: input.eventId,
        priority: template.priority,
        mandatory: template.mandatory,
        declaredChannels: template.channels
      });
    }
    return [];
  }

  return channels.map((channel: Channel) => ({
    notificationId: template.notificationId,
    templateKey: template.key,
    templateVersion: input.registry.version,
    eventId: input.eventId,
    audience: template.audience,
    priority: template.priority,
    channel,
    locale: resolved.locale satisfies Locale,
    title: rendered.title,
    body: rendered.body,
    status: "queued" as const,
    scheduledAt: new Date(now.getTime()),
    dedupeKey: key
  }));
}
