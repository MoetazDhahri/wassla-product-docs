import { normalizeTranscript, toMinorUnits } from "./normalizer.ts";
import type {
  Currency,
  DestinationCountry,
  ParsedVoiceInput,
  ParseOptions,
  ProductUnit,
  VoiceIntent
} from "./types.ts";

const CURRENCY_WORDS: ReadonlyArray<readonly [RegExp, Currency]> = [
  [/(?:euros?|eur|€|أورو|اورو|يورو)/i, "EUR"],
  [/(?:dinars?|dt|دينار|د\.ت)/i, "TND"]
];

const PRODUCTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?:olive oil|huile d'olive|zit[e]?\s+(?:zeytoun|zaytoun|zaitoun|\p{Script=Arabic}+)|زيت زيتون)/iu, "olive oil"],
  [/(?:dates?|tmar|tamr|دقلة|تمر)/i, "dates"],
  [/(?:harissa|هريسة)/i, "harissa"],
  [/(?:honey|عسل)/i, "honey"],
  [/(?:pottery|فخار)/i, "pottery"],
  [/(?:rugs?|زربية)/i, "rug"],
  [/(?:soap|savon|صابون)/i, "soap"],
  [/(?:couscous|كسكسي)/i, "couscous"]
];

const CATEGORY_WORDS: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?:packaging|emballage|تعليب)/i, "Packaging"],
  [/(?:transport|fuel|carburant|بنزين|نقل)/i, "Transport and fuel"],
  [/(?:phone|internet|téléphone|telephone|تليفون|انترنات)/i, "Phone and internet"],
  [/(?:rent|loyer|كراء)/i, "Rent"],
  [/(?:utilities|electricity|water|كهرباء|ماء)/i, "Utilities"],
  [/(?:shipping|livraison|شحن)/i, "Shipping cost"],
  [/(?:tools|outils|أدوات|ادوات)/i, "Tools and equipment"],
  [/(?:salaries|salaires|أجور|اجور)/i, "Salaries and helpers"],
  [/(?:marketing|publicité|publicite|إشهار|اشهار)/i, "Marketing"],
  [/(?:wassla fee|commission wassla|عمولة وصلة)/i, "Wassla fees"],
  [/(?:bank fee|frais bancaires|مصاريف بنك)/i, "Bank and partner fees"],
  [/(?:taxes?|impôts|impots|ضرائب)/i, "Taxes and charges"],
  [/(?:software|hosting|logiciel|برنامج|استضافة)/i, "Software and hosting"],
  [/(?:meals?|restaurant|repas|ماكلة|مطعم)/i, "Meals and hospitality"],
  [/(?:repairs?|maintenance|إصلاح|اصلاح)/i, "Repairs and maintenance"],
  [/(?:stock|مخزون)/i, "Stock purchases"],
  [/(?:raw materials|matières|matieres|مواد خام)/i, "Raw materials"],
  [/(?:office|fournitures|مكتب)/i, "Office supplies"]
];

const COUNTRIES: ReadonlyArray<readonly [RegExp, DestinationCountry]> = [
  [/(?:france|francia|فرنسا)/i, "France"],
  [/(?:italy|italie|إيطاليا|ايطاليا)/i, "Italy"],
  [/(?:germany|allemagne|ألمانيا|المانيا)/i, "Germany"]
];

const UNITS: ReadonlyArray<readonly [RegExp, ProductUnit]> = [
  [/(?:litres?|liters?|ليتر|لتر|ليترات|لترات)/i, "litre"],
  [/(?:kilos?|kg|كيلو)/i, "kg"],
  [/(?:pieces?|قطعة)/i, "piece"],
  [/(?:boxes?|علبة)/i, "box"]
];

interface AmountMatch {
  amount: string;
  currency?: Currency;
  index: number;
  text: string;
}

function detectIntent(text: string): VoiceIntent {
  if (/(?:link|lien|رابط|لينك)/i.test(text)) return "create_link";
  if (/(?:sajjel|masrouf|expense|dépense|depense|مصروف|صرفت)/i.test(text)) return "record_expense";
  if (/(?:fee|commission|عمولة)/i.test(text)) return "explain_fee";
  if (/(?:order|commande|طلبية|where is)/i.test(text)) return "check_order";
  if (/(?:bict|bi3t|be3t|sale|vente|بيعة|بعت|sell)/i.test(text)) return "record_sale";
  return "unknown";
}

function detectCurrency(text: string): Currency | undefined {
  return CURRENCY_WORDS.find(([pattern]) => pattern.test(text))?.[1];
}

function amountsIn(text: string): readonly AmountMatch[] {
  const grouped =
    /(\d+(?:[.,]\d+)?)\s*(euros?|eur|€|dinars?|dt|دينار|د\.ت|أورو|اورو|يورو)/gi;
  const matches: AmountMatch[] = [];
  for (const match of text.matchAll(grouped)) {
    const currencyWord = match[2] ?? "";
    const currency = CURRENCY_WORDS.find(([pattern]) => pattern.test(currencyWord))?.[1];
    matches.push({
      amount: match[1] ?? "",
      currency,
      index: match.index ?? 0,
      text: match[0] ?? ""
    });
  }
  return matches;
}

function firstAmount(text: string): AmountMatch | undefined {
  return amountsIn(text)[0];
}

function extractShipping(
  text: string,
  fallbackCurrency: Currency
): { amountMinor: number; textWithoutShipping: string } | undefined {
  const match = text.match(
    /(\d+(?:[.,]\d+)?)\s*(euros?|eur|€|dinars?|dt|دينار|د\.ت|أورو|اورو|يورو)?\s*(?:لـ|ل)?\s*(?:shipping|livraison|شحن|توصيل|ليفريزون)/i
  );
  if (!match) {
    if (/(?:free shipping|livraison gratuite|شحن مجاني)/i.test(text)) {
      return { amountMinor: 0, textWithoutShipping: text };
    }
    return undefined;
  }
  const currencyWord = match[2] ?? "";
  const currency =
    CURRENCY_WORDS.find(([pattern]) => pattern.test(currencyWord))?.[1] ??
    fallbackCurrency;
  return {
    amountMinor: toMinorUnits(match[1] ?? "0", currency),
    textWithoutShipping: text.replace(match[0], " ")
  };
}

function detectProduct(text: string): string | undefined {
  return PRODUCTS.find(([pattern]) => pattern.test(text))?.[1];
}

function detectCategory(text: string): string | undefined {
  return CATEGORY_WORDS.find(([pattern]) => pattern.test(text))?.[1];
}

function detectCountry(text: string): DestinationCountry | undefined {
  return COUNTRIES.find(([pattern]) => pattern.test(text))?.[1];
}

function detectQuantity(
  text: string
): { quantity: number; unit: ProductUnit } | undefined {
  const match = text.match(
    /(\d+)\s*(litres?|liters?|ليتر|لتر|ليترات|لترات|kilos?|kg|كيلو|pieces?|قطعة|boxes?|علبة)/i
  );
  if (!match) return undefined;
  const unit = UNITS.find(([pattern]) => pattern.test(match[2] ?? ""))?.[1];
  if (!unit) return undefined;
  return { quantity: Number(match[1]), unit };
}

function detectOrderReference(text: string): string | undefined {
  return text.match(/\bW-?\d{3,}\b/i)?.[0]?.toUpperCase();
}

function detectCounterparty(text: string): string | undefined {
  const match = text.match(/(?:to|à|ل)\s+([a-z\u0600-\u06FF]{2,})/i);
  if (!match) return undefined;
  const value = match[1] ?? "";
  if (COUNTRIES.some(([pattern]) => pattern.test(value))) return undefined;
  if (CURRENCY_WORDS.some(([pattern]) => pattern.test(value))) return undefined;
  return /^[a-z]/.test(value) ? `${value[0]?.toUpperCase()}${value.slice(1)}` : value;
}

function extractDate(text: string, now: Date): string | undefined {
  const lower = text.toLowerCase();
  const patterns: ReadonlyArray<readonly [RegExp, number]> = [
    [/(?:el bareh|البارح|البارحة|yesterday|hier)/i, -1],
    [/(?:el youm|اليوم|today|aujourd'hui|this morning|ce matin)/i, 0],
    [/(?:ghodwa|غدوة|غدا|tomorrow|demain)/i, 1],
    [/(?:last week|الأسبوع الفارط|semaine dernière)/i, -7],
    [/(?:last month|mois dernier)/i, -30]
  ];
  const found = patterns.find(([pattern]) => pattern.test(lower));
  if (!found) return undefined;
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + found[1]));
  return date.toISOString().slice(0, 10);
}

export function parseUtterance(input: string, options: ParseOptions = {}): ParsedVoiceInput {
  const text = normalizeTranscript(input);
  const intent = detectIntent(text);
  const fallbackCurrency = options.defaultCurrency ?? (intent === "create_link" ? "EUR" : undefined);
  const date = extractDate(text, options.now ?? new Date());

  let amountMinor: number | undefined;
  let currency: Currency | undefined;
  let shippingMinor: number | undefined;
  let priceText = text;

  if (intent === "create_link") {
    const shipping = extractShipping(text, fallbackCurrency ?? "EUR");
    shippingMinor = shipping?.amountMinor;
    priceText = shipping?.textWithoutShipping ?? text;
  }

  const amount = firstAmount(priceText);
  if (amount) {
    currency = amount.currency ?? detectCurrency(priceText) ?? fallbackCurrency;
    if (currency) amountMinor = toMinorUnits(amount.amount, currency);
  } else {
    currency = detectCurrency(text) ?? fallbackCurrency;
  }

  const quantity = detectQuantity(text);
  const product = detectProduct(text);
  const category = intent === "record_expense" ? detectCategory(text) : undefined;
  const country = intent === "create_link" ? detectCountry(text) : undefined;
  const orderReference = intent === "check_order" ? detectOrderReference(text) : undefined;
  const counterparty = intent === "record_sale" ? detectCounterparty(text) : undefined;

  const missing: string[] = [];
  if (intent === "unknown") {
    missing.push("intent");
  } else {
    if (intent !== "check_order" && amountMinor === undefined) missing.push("amount");
    if (intent !== "check_order" && currency === undefined) missing.push("currency");
    if (intent === "record_expense" && !category) missing.push("category");
    if (intent === "create_link") {
      if (!quantity) missing.push("quantity");
      if (!product) missing.push("product");
      if (shippingMinor === undefined) missing.push("shipping");
      if (!country) missing.push("country");
    }
    if (intent === "check_order" && !orderReference) missing.push("order reference");
  }

  return {
    intent,
    amountMinor,
    currency,
    quantity: quantity?.quantity,
    unit: quantity?.unit,
    product,
    category,
    date,
    country,
    shippingMinor,
    orderReference,
    counterparty,
    missing,
    confidence: intent === "unknown" ? 0.2 : missing.length === 0 ? 0.95 : 0.55
  };
}
