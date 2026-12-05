import type { Lang } from '@wassla/ui';

/**
 * Copy for the seller app. English is the working source, French is a draft for
 * native review, and every darija (ar-TN) string is [CONFIRM]: a native Tunisian
 * speaker must review it before release (03-design/07-content-and-microcopy.md).
 * Words follow the glossary there: "link", "order", "fee", "You receive".
 */
const en = {
  'createLink.title': 'New link',
  'createLink.intro': 'Create a payment link. Your buyer pays, and you are paid after delivery.',
  'createLink.field.title': 'Product name',
  'createLink.field.description': 'Description (optional)',
  'createLink.field.price': 'Price',
  'createLink.field.price.hint': 'For one item, in euros.',
  'createLink.field.quantity': 'Quantity',
  'createLink.field.shipping': 'Shipping cost',
  'createLink.field.shipping.hint': 'Enter 0 if you ship for free.',
  'createLink.preview.buyerPays': 'Buyer pays',
  'createLink.preview.fee': 'Fee ({rate}%)',
  'createLink.preview.youReceive': 'You receive',
  'createLink.action.create': 'Create link',
  'createLink.error.titleRequired': 'Enter a product name.',
  'createLink.error.priceInvalid': 'Enter a price like 70 or 70.50.',
  'createLink.error.priceTooLow': 'The total must be at least {min}.',
  'createLink.error.quantityInvalid': 'Enter a quantity from 1 to 99.',
  'createLink.error.shippingInvalid': 'Enter a shipping cost like 10 or 0.',
  'createLink.ready.title': 'Link ready',
  'createLink.ready.body': 'Share this link with your buyer.',
  'createLink.ready.again': 'Create another link',
  'error.limit_exceeded': 'This is above your limit. Verify your identity to raise it.',
  'error.rate_limited': 'Too many tries. Wait a moment, then try again.',
  'error.unauthenticated': 'Sign in again to continue.',
  'error.partner_unavailable': 'The bank is not answering. No link was created. Try again.',
  'error.validation_failed': 'Check the fields and try again.',
  'error.amount_invalid': 'Check the amounts and try again.',
  'error.offline': 'No internet. Your link was not created. Try again when you are online.',
  'error.generic': 'We could not create the link. Nothing was charged. Try again.',
} as const;

export type MessageKey = keyof typeof en;

const fr: Record<MessageKey, string> = {
  'createLink.title': 'Nouveau lien',
  'createLink.intro':
    'Créez un lien de paiement. L’acheteur paie, et vous êtes payé après la livraison.',
  'createLink.field.title': 'Nom du produit',
  'createLink.field.description': 'Description (facultatif)',
  'createLink.field.price': 'Prix',
  'createLink.field.price.hint': 'Pour un article, en euros.',
  'createLink.field.quantity': 'Quantité',
  'createLink.field.shipping': 'Frais d’expédition',
  'createLink.field.shipping.hint': 'Saisissez 0 si vous expédiez gratuitement.',
  'createLink.preview.buyerPays': 'L’acheteur paie',
  'createLink.preview.fee': 'Commission ({rate} %)',
  'createLink.preview.youReceive': 'Vous recevez',
  'createLink.action.create': 'Créer le lien',
  'createLink.error.titleRequired': 'Saisissez un nom de produit.',
  'createLink.error.priceInvalid': 'Saisissez un prix comme 70 ou 70,50.',
  'createLink.error.priceTooLow': 'Le total doit être d’au moins {min}.',
  'createLink.error.quantityInvalid': 'Saisissez une quantité de 1 à 99.',
  'createLink.error.shippingInvalid': 'Saisissez des frais comme 10 ou 0.',
  'createLink.ready.title': 'Lien prêt',
  'createLink.ready.body': 'Partagez ce lien avec votre acheteur.',
  'createLink.ready.again': 'Créer un autre lien',
  'error.limit_exceeded':
    'Ce montant dépasse votre plafond. Vérifiez votre identité pour l’augmenter.',
  'error.rate_limited': 'Trop d’essais. Patientez un instant, puis réessayez.',
  'error.unauthenticated': 'Reconnectez-vous pour continuer.',
  'error.partner_unavailable': 'La banque ne répond pas. Aucun lien n’a été créé. Réessayez.',
  'error.validation_failed': 'Vérifiez les champs et réessayez.',
  'error.amount_invalid': 'Vérifiez les montants et réessayez.',
  'error.offline': 'Pas d’internet. Votre lien n’a pas été créé. Réessayez une fois en ligne.',
  'error.generic': 'Nous n’avons pas pu créer le lien. Rien n’a été débité. Réessayez.',
};

// [CONFIRM] every string below needs native Tunisian review.
const arTN: Record<MessageKey, string> = {
  'createLink.title': 'رابط جديد',
  'createLink.intro': 'اعمل رابط دفع. المشتري يخلّص، وإنت تقبض بعد التوصيل.',
  'createLink.field.title': 'اسم المنتوج',
  'createLink.field.description': 'الوصف (اختياري)',
  'createLink.field.price': 'الثمن',
  'createLink.field.price.hint': 'لقطعة وحدة، بالأورو.',
  'createLink.field.quantity': 'الكمية',
  'createLink.field.shipping': 'ثمن الشحن',
  'createLink.field.shipping.hint': 'اكتب 0 كان الشحن ببلاش.',
  'createLink.preview.buyerPays': 'المشتري يخلّص',
  'createLink.preview.fee': 'العمولة ({rate}%)',
  'createLink.preview.youReceive': 'تقبض',
  'createLink.action.create': 'اعمل الرابط',
  'createLink.error.titleRequired': 'اكتب اسم المنتوج.',
  'createLink.error.priceInvalid': 'اكتب ثمن كيما 70 ولا 70.50.',
  'createLink.error.priceTooLow': 'المجموع لازم يكون {min} على الأقل.',
  'createLink.error.quantityInvalid': 'اكتب كمية من 1 لين 99.',
  'createLink.error.shippingInvalid': 'اكتب ثمن شحن كيما 10 ولا 0.',
  'createLink.ready.title': 'الرابط حاضر',
  'createLink.ready.body': 'شارك الرابط هذا مع المشتري.',
  'createLink.ready.again': 'اعمل رابط آخر',
  'error.limit_exceeded': 'المبلغ هذا أكبر من الحد متاعك. أكّد هويتك باش تكبّرو.',
  'error.rate_limited': 'برشا محاولات. استنى شوية وعاود.',
  'error.unauthenticated': 'ادخل من جديد باش تكمّل.',
  'error.partner_unavailable': 'البنك ما يجاوبش. ما تعمل حتى رابط. عاود.',
  'error.validation_failed': 'شوف الخانات وعاود.',
  'error.amount_invalid': 'شوف المبالغ وعاود.',
  'error.offline': 'ما فماش إنترنت. الرابط ما تعملش. عاود وين ترجع أونلاين.',
  'error.generic': 'ما نجمناش نعملو الرابط. ما تخصم حتى فلوس. عاود.',
};

export const messages: Record<Lang, Record<MessageKey, string>> = { en, fr, 'ar-TN': arTN };

export function translate(
  lang: Lang,
  key: MessageKey,
  values: Record<string, string | number> = {},
): string {
  const template = messages[lang][key];
  return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
    String(values[name] ?? `{${name}}`),
  );
}
