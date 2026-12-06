import type { EntryType, SectorMode } from './types.ts';

export interface CategoryDefinition {
  code: string;
  type: EntryType;
  label: string;
}

export const CATEGORIES: readonly CategoryDefinition[] = [
  { code: 'INC-PROD', type: 'income', label: 'Product sales' },
  { code: 'INC-SERV', type: 'income', label: 'Service income' },
  { code: 'INC-SHIP', type: 'income', label: 'Shipping charged' },
  { code: 'INC-OTHER', type: 'income', label: 'Other income' },
  { code: 'EXP-RAW', type: 'expense', label: 'Raw materials' },
  { code: 'EXP-STOCK', type: 'expense', label: 'Stock purchases' },
  { code: 'EXP-PACK', type: 'expense', label: 'Packaging' },
  { code: 'EXP-SHIP', type: 'expense', label: 'Shipping cost' },
  { code: 'EXP-TRANS', type: 'expense', label: 'Transport and fuel' },
  { code: 'EXP-RENT', type: 'expense', label: 'Rent' },
  { code: 'EXP-UTIL', type: 'expense', label: 'Utilities' },
  { code: 'EXP-PHONE', type: 'expense', label: 'Phone and internet' },
  { code: 'EXP-TOOLS', type: 'expense', label: 'Tools and equipment' },
  { code: 'EXP-LABOR', type: 'expense', label: 'Salaries and helpers' },
  { code: 'EXP-MKT', type: 'expense', label: 'Marketing' },
  { code: 'EXP-FEE-W', type: 'expense', label: 'Wassla fees' },
  { code: 'EXP-FEE-B', type: 'expense', label: 'Bank and partner fees' },
  { code: 'EXP-TAX', type: 'expense', label: 'Taxes and charges' },
  { code: 'EXP-OFF', type: 'expense', label: 'Office supplies' },
  { code: 'EXP-SOFT', type: 'expense', label: 'Software and hosting' },
  { code: 'EXP-MEAL', type: 'expense', label: 'Meals and hospitality' },
  { code: 'EXP-REP', type: 'expense', label: 'Repairs and maintenance' },
  { code: 'EXP-OTHER', type: 'expense', label: 'Other expense' },
] as const;

const byCode = new Map(CATEGORIES.map((category) => [category.code, category]));

export function category(code: string): CategoryDefinition | undefined {
  return byCode.get(code);
}

export function isCategoryFor(code: string, type: EntryType): boolean {
  return category(code)?.type === type;
}

export function categoriesFor(type: EntryType): readonly CategoryDefinition[] {
  return CATEGORIES.filter((item) => item.type === type);
}

interface MerchantRule {
  group: RegExp;
  category: string | { trade: string; food: string };
  blocked?: boolean;
}

const MERCHANT_RULES: readonly MerchantRule[] = [
  { group: /grocery|supermarket/i, category: { trade: 'EXP-STOCK', food: 'EXP-RAW' } },
  { group: /restaurant|cafe|meal/i, category: 'EXP-MEAL' },
  { group: /fuel|service station/i, category: 'EXP-TRANS' },
  { group: /courier|delivery|transport/i, category: 'EXP-TRANS' },
  { group: /telecom|internet/i, category: 'EXP-PHONE' },
  { group: /utilit|electric|water|gas/i, category: 'EXP-UTIL' },
  { group: /rent|real estate/i, category: 'EXP-RENT' },
  { group: /office|stationery/i, category: 'EXP-OFF' },
  { group: /software|hosting|cloud/i, category: 'EXP-SOFT' },
  { group: /advertis|marketing/i, category: 'EXP-MKT' },
  { group: /electronics|equipment/i, category: 'EXP-TOOLS' },
  { group: /hardware|building material/i, category: 'EXP-TOOLS' },
  { group: /professional service/i, category: 'EXP-OTHER' },
  { group: /travel|accommodation/i, category: 'EXP-TRANS' },
  { group: /entertainment/i, category: 'EXP-MEAL' },
  { group: /healthcare|education|charitable/i, category: 'EXP-OTHER' },
  { group: /clothing|apparel/i, category: 'EXP-STOCK' },
  { group: /gambling|betting/i, category: 'EXP-OTHER', blocked: true },
  { group: /crypto|digital asset/i, category: 'EXP-OTHER', blocked: true },
  { group: /adult content|adult service/i, category: 'EXP-OTHER', blocked: true },
  { group: /cash advance|money transfer/i, category: 'EXP-OTHER', blocked: true },
];

export interface MerchantCategoryResult {
  category: string;
  blocked: boolean;
}

export function merchantCategory(
  group: string,
  mode: SectorMode = 'trade',
): MerchantCategoryResult {
  const rule = MERCHANT_RULES.find((item) => item.group.test(group));
  if (!rule) return { category: 'EXP-OTHER', blocked: false };
  if (rule.blocked) return { category: 'EXP-OTHER', blocked: true };
  if (typeof rule.category === 'string') {
    return { category: rule.category, blocked: false };
  }
  return {
    category: mode === 'food' ? rule.category.food : rule.category.trade,
    blocked: false,
  };
}
