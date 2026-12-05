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

export {
  SANDBOX_SECRET_NAMES,
  createSandboxSender,
  createSandboxSenders,
  staticSecretStore,
} from './channels.ts';

export type {
  ChannelSender,
  CredentialChannel,
  DeliveryAttempt,
  DeliveryResult,
  DeliveryStatus,
  OutboundMessage,
  SandboxBehaviour,
  SandboxSenderOptions,
  SandboxSendersOptions,
  SecretStore,
} from './channels.ts';

export {
  NotificationDispatcher,
  DEFAULT_CRITICAL_FALLBACK,
  DEFAULT_RETRY_POLICY,
} from './dispatcher.ts';
export type {
  DeliverySummary,
  DispatchOutcome,
  DispatchTarget,
  DispatcherOptions,
  FallbackMap,
  RetryPolicy,
} from './dispatcher.ts';

export { EVENT_TEMPLATES, buildTriggeredNotifications, templateKeysForEvent } from './triggers.ts';
export type { BuildTriggeredInput, TriggerAudiences } from './triggers.ts';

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
