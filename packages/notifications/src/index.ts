export {
  MissingParameterError,
  OTP_TEMPLATE_KEYS,
  TemplateRegistry,
  TemplateValidationError,
  UnknownTemplateError,
  allowedChannels,
  assertCatalogComplete,
  createTemplateRegistry,
  findSecretLeaks,
  renderLocalized,
  resolveLocale,
} from './registry.ts';

export { buildNotifications, dedupeKey } from './notifications.ts';
export type { BuildNotificationsInput } from './notifications.ts';

export { FALLBACK_LOCALE, LOCALES } from './types.ts';
export type {
  Audience,
  Channel,
  Locale,
  LocalizedTemplate,
  Logger,
  NotificationPreferences,
  NotificationRecord,
  NotificationStatus,
  Priority,
  TemplateCatalog,
  TemplateDefinition,
} from './types.ts';

export type { ResolvedLocale } from './registry.ts';
