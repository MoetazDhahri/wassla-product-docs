/**
 * Notification types, `P4-005`.
 *
 * The shape follows the anatomy table of `BL11` §5: a stable `NT-*` id, the
 * domain event that caused the message, a versioned template key, the
 * audience, the priority, the attempted channel chain, the locale, the
 * scheduled time and the dedupe key.
 */

/** The three launch languages (`BR-NTF-07`). */
export type Locale = "ar-TN" | "fr" | "en";

export const LOCALES: readonly Locale[] = ["ar-TN", "fr", "en"];

/** Fallback language when a translation is missing (`P4-005` acceptance). */
export const FALLBACK_LOCALE: Locale = "fr";

export type Channel = "push" | "sms" | "whatsapp" | "email" | "in-app";

export type Audience = "seller" | "buyer" | "ops" | "partner";

export type Priority = "critical" | "action" | "informational" | "marketing";

/** `BL11` §5 status column. This package only ever produces `queued`. */
export type NotificationStatus =
  | "queued"
  | "sent"
  | "delivered"
  | "opened"
  | "failed"
  | "suppressed";

export interface LocalizedTemplate {
  title: string;
  body: string;
}

export interface TemplateDefinition {
  /** Stable key, for example `order.held.seller` (`BL11` §5). */
  key: string;
  /** The `NT-*` id of `BL11`. */
  notificationId: string;
  audience: Audience;
  priority: Priority;
  /** A mandatory message ignores the user's channel off switch (`BR-NTF-02`). */
  mandatory: boolean;
  /** Ordered channel chain attempted (`BL11` §5). */
  channels: readonly Channel[];
  /** Named parameters the templates may interpolate. */
  params: readonly string[];
  locales: Record<Locale, LocalizedTemplate>;
}

export interface TemplateCatalog {
  version: number;
  templates: readonly TemplateDefinition[];
}

/** The user's settings from `BL11` §4. */
export interface NotificationPreferences {
  locale: Locale;
  /** A channel set to false is off. A missing key means the default, on. */
  channels?: Partial<Record<Channel, boolean>>;
  /** Push and in-app are only possible when the app is installed. */
  installed?: boolean;
}

export interface Logger {
  warn(message: string, meta?: Record<string, unknown>): void;
}

export interface NotificationRecord {
  notificationId: string;
  templateKey: string;
  templateVersion: number;
  eventId: string;
  audience: Audience;
  priority: Priority;
  channel: Channel;
  locale: Locale;
  title: string;
  body: string;
  status: NotificationStatus;
  scheduledAt: Date;
  /** `event_id + audience + template_key` (`BL11` §5). */
  dedupeKey: string;
}
