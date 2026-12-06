import type { MessageKey } from '../../i18n/messages';

/** Goods Wassla Pay can sell (BR-GDS-01). The key is the value sent as `activity_type`. */
export const ALLOWED_ACTIVITIES = [
  'packaged_food',
  'textiles',
  'ceramics',
  'soap',
  'dry_sweets',
  'other_dry_crafts',
] as const;

/** Goods that cannot be sold with Wassla Pay (BR-GDS-02, BR-BKS-09). */
export const PROHIBITED_ACTIVITIES = [
  'alcohol_tobacco',
  'medicines',
  'weapons',
  'live_animals',
  'counterfeits',
  'fresh_food',
  'cash_crypto',
  'services',
] as const;

/** The 24 wilayas. The English spelling is the value sent as `governorate` / `wilaya`. */
export const WILAYAS = [
  'Ariana',
  'Beja',
  'Ben Arous',
  'Bizerte',
  'Gabes',
  'Gafsa',
  'Jendouba',
  'Kairouan',
  'Kasserine',
  'Kebili',
  'Kef',
  'Mahdia',
  'Manouba',
  'Medenine',
  'Monastir',
  'Nabeul',
  'Sfax',
  'Sidi Bouzid',
  'Siliana',
  'Sousse',
  'Tataouine',
  'Tozeur',
  'Tunis',
  'Zaghouan',
] as const;

export function isAllowedActivity(value: string): boolean {
  return (ALLOWED_ACTIVITIES as readonly string[]).includes(value);
}

export function isProhibitedActivity(value: string): boolean {
  return (PROHIBITED_ACTIVITIES as readonly string[]).includes(value);
}

export function activityKey(value: string): MessageKey | null {
  return isAllowedActivity(value) || isProhibitedActivity(value)
    ? (`verification.activity.${value}` as MessageKey)
    : null;
}

export function wilayaKey(value: string): MessageKey | null {
  return (WILAYAS as readonly string[]).includes(value)
    ? (`verification.wilaya.${value}` as MessageKey)
    : null;
}
