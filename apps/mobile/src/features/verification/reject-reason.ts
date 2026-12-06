import type { MessageKey } from '../../i18n/messages';
import type { KycDocumentKind } from './kyc-api';

/**
 * Turns the server's reject reason key into neutral words. The contract does not list the keys,
 * so this matches on what the key says and falls back to a neutral sentence.
 */
export function rejectMessage(key: string | null, kind: KycDocumentKind): MessageKey {
  const k = (key ?? '').toLowerCase();
  if (/unread|blur|glare|quality|dark/.test(k)) return 'verification.reject.unreadable';
  if (/expir/.test(k)) return 'verification.reject.expired';
  if (kind === 'SELFIE' && /match|face|selfie|liveness/.test(k)) {
    return 'verification.reject.selfie';
  }
  if (kind === 'RIB' && /name|holder|match/.test(k)) return 'verification.reject.ribName';
  if (/type|format/.test(k)) return 'verification.reject.type';
  if (/incomplete|missing|page/.test(k)) return 'verification.reject.incomplete';
  return 'verification.reject.neutral';
}
