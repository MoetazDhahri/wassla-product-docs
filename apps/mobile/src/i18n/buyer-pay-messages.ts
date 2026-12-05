/**
 * Copy for the buyer payment screens: pay hand-off (BY-03), processing and return
 * (BY-04) and payment not completed (BY-09). Buyer wording: money is "held", and
 * every failure says whether the buyer was charged. French is a draft for native
 * review and every darija (ar-TN) string is [CONFIRM].
 */
export const buyerPayEn = {
  'buyer.pay.title': 'Pay securely',
  'buyer.pay.intro':
    'You pay {total} to our bank partner. The seller is paid only after you confirm your order arrived.',
  'buyer.pay.noCard': 'We never see your card details. You pay on the bank partner’s own page.',
  'buyer.pay.simulated': 'Practice mode: no real money moves.',
  'buyer.pay.action': 'Pay {total}',
  'buyer.pay.pending':
    'A payment is already open for this order. Finish it on the bank page, or check its result.',
  'buyer.pay.action.check': 'Check my payment',
  'buyer.pay.notPayable': 'This order is not waiting for payment.',
  'buyer.pay.action.order': 'View my order',
  'buyer.pay.error.expired': 'This link expired before payment started. You were not charged.',
  'buyer.pay.error.outOfStock': 'The last unit was just bought. You were not charged.',
  'buyer.pay.error.notPayable':
    'This order is no longer waiting for payment. You were not charged.',
  'buyer.pay.error.generic': 'We could not start the payment. You were not charged. Try again.',
  'buyer.pay.error.offline': 'No internet. You were not charged. Try again when you are online.',

  'buyer.return.title': 'Your payment',
  'buyer.return.checking': 'We are checking your payment with the bank. Do not pay again.',
  'buyer.return.slow':
    'The bank is taking longer than usual. Your order is safe. Check again in a moment. Do not pay again.',
  'buyer.return.action.check': 'Check again',
  'buyer.return.paid.title': 'Payment received',
  'buyer.return.paid.body': 'Your {total} is held safely. The seller is told to send your order.',
  'buyer.return.action.order': 'View my order',
  'buyer.return.error.generic': 'We could not check your payment. Do not pay again. Try again.',
  'buyer.return.error.offline':
    'No internet. Your payment is not lost. Check again when you are online. Do not pay again.',

  'buyer.payFailed.title': 'Payment not completed',
  'buyer.payFailed.NOT_COMPLETED': 'The payment did not go through. You were not charged.',
  'buyer.payFailed.EXPIRED': 'The payment time ran out after 30 minutes. You were not charged.',
  'buyer.payFailed.action.retry': 'Try paying again',
  'buyer.payFailed.action.order': 'View my order',
  'buyer.payFailed.help':
    'Think you were charged? Do not pay again. Reply to your order email and we will check.',
};

export const buyerPayFr: Record<keyof typeof buyerPayEn, string> = {
  'buyer.pay.title': 'Payer en sécurité',
  'buyer.pay.intro':
    'Vous payez {total} à notre banque partenaire. Le vendeur n’est payé qu’après votre confirmation de réception.',
  'buyer.pay.noCard':
    'Nous ne voyons jamais vos données de carte. Vous payez sur la page de la banque partenaire.',
  'buyer.pay.simulated': 'Mode d’essai : aucun argent réel ne bouge.',
  'buyer.pay.action': 'Payer {total}',
  'buyer.pay.pending':
    'Un paiement est déjà ouvert pour cette commande. Terminez-le sur la page de la banque, ou vérifiez son résultat.',
  'buyer.pay.action.check': 'Vérifier mon paiement',
  'buyer.pay.notPayable': 'Cette commande n’attend pas de paiement.',
  'buyer.pay.action.order': 'Voir ma commande',
  'buyer.pay.error.expired':
    'Ce lien a expiré avant le début du paiement. Vous n’avez pas été débité.',
  'buyer.pay.error.outOfStock':
    'La dernière unité vient d’être achetée. Vous n’avez pas été débité.',
  'buyer.pay.error.notPayable':
    'Cette commande n’attend plus de paiement. Vous n’avez pas été débité.',
  'buyer.pay.error.generic':
    'Nous n’avons pas pu lancer le paiement. Vous n’avez pas été débité. Réessayez.',
  'buyer.pay.error.offline':
    'Pas d’internet. Vous n’avez pas été débité. Réessayez une fois en ligne.',

  'buyer.return.title': 'Votre paiement',
  'buyer.return.checking':
    'Nous vérifions votre paiement auprès de la banque. Ne payez pas une seconde fois.',
  'buyer.return.slow':
    'La banque met plus de temps que d’habitude. Votre commande est en sécurité. Revérifiez dans un instant. Ne payez pas une seconde fois.',
  'buyer.return.action.check': 'Vérifier à nouveau',
  'buyer.return.paid.title': 'Paiement reçu',
  'buyer.return.paid.body':
    'Vos {total} sont conservés en sécurité. Le vendeur est prévenu d’expédier votre commande.',
  'buyer.return.action.order': 'Voir ma commande',
  'buyer.return.error.generic':
    'Nous n’avons pas pu vérifier votre paiement. Ne payez pas une seconde fois. Réessayez.',
  'buyer.return.error.offline':
    'Pas d’internet. Votre paiement n’est pas perdu. Revérifiez une fois en ligne. Ne payez pas une seconde fois.',

  'buyer.payFailed.title': 'Paiement non terminé',
  'buyer.payFailed.NOT_COMPLETED': 'Le paiement n’a pas abouti. Vous n’avez pas été débité.',
  'buyer.payFailed.EXPIRED':
    'Le délai de paiement de 30 minutes est écoulé. Vous n’avez pas été débité.',
  'buyer.payFailed.action.retry': 'Réessayer de payer',
  'buyer.payFailed.action.order': 'Voir ma commande',
  'buyer.payFailed.help':
    'Vous pensez avoir été débité ? Ne payez pas une seconde fois. Répondez à l’e-mail de commande et nous vérifierons.',
};

/** [CONFIRM] every string below needs native review. */
export const buyerPayArTN: Record<keyof typeof buyerPayEn, string> = {
  'buyer.pay.title': 'خلّص بأمان',
  'buyer.pay.intro':
    'تخلّص {total} للبنك الشريك متاعنا. البايع ما يتخلّصش كان بعد ما تأكّد أنّو الطلب وصلك.',
  'buyer.pay.noCard': 'ما نشوفوش أبدا معلومات الكارت متاعك. تخلّص في صفحة البنك الشريك.',
  'buyer.pay.simulated': 'وضع التجربة: ما فما حتى فلوس حقيقية تتحرّك.',
  'buyer.pay.action': 'خلّص {total}',
  'buyer.pay.pending':
    'فما خلاص مفتوح من قبل للطلب هذا. كمّلو في صفحة البنك، ولا شوف النتيجة متاعو.',
  'buyer.pay.action.check': 'شوف الخلاص متاعي',
  'buyer.pay.notPayable': 'الطلب هذا ما يستنّاش في خلاص.',
  'buyer.pay.action.order': 'شوف الطلب متاعي',
  'buyer.pay.error.expired': 'الرابط هذا خلص قبل ما يبدا الخلاص. ما تخصمش شي.',
  'buyer.pay.error.outOfStock': 'آخر قطعة تشرات توّا. ما تخصمش شي.',
  'buyer.pay.error.notPayable': 'الطلب هذا ما عادش يستنّى في خلاص. ما تخصمش شي.',
  'buyer.pay.error.generic': 'ما قدرناش نبداو الخلاص. ما تخصمش شي. عاود جرّب.',
  'buyer.pay.error.offline': 'ما فماش إنترنت. ما تخصمش شي. عاود وين ترجع أونلاين.',

  'buyer.return.title': 'الخلاص متاعك',
  'buyer.return.checking': 'نتأكّدو من الخلاص متاعك مع البنك. ما تخلّصش مرة أخرى.',
  'buyer.return.slow':
    'البنك ياخو وقت أكثر من العادة. الطلب متاعك في أمان. عاود شوف بعد شوية. ما تخلّصش مرة أخرى.',
  'buyer.return.action.check': 'عاود شوف',
  'buyer.return.paid.title': 'وصلنا الخلاص',
  'buyer.return.paid.body': '{total} متاعك محفوظة في أمان. البايع تعلّم باش يبعث الطلب.',
  'buyer.return.action.order': 'شوف الطلب متاعي',
  'buyer.return.error.generic': 'ما قدرناش نتأكّدو من الخلاص. ما تخلّصش مرة أخرى. عاود جرّب.',
  'buyer.return.error.offline':
    'ما فماش إنترنت. الخلاص متاعك ما ضاعش. عاود شوف وين ترجع أونلاين. ما تخلّصش مرة أخرى.',

  'buyer.payFailed.title': 'الخلاص ما كملش',
  'buyer.payFailed.NOT_COMPLETED': 'الخلاص ما نجحش. ما تخصمش شي.',
  'buyer.payFailed.EXPIRED': 'وقت الخلاص (30 دقيقة) فات. ما تخصمش شي.',
  'buyer.payFailed.action.retry': 'عاود خلّص',
  'buyer.payFailed.action.order': 'شوف الطلب متاعي',
  'buyer.payFailed.help': 'تظنّ تخصم عليك؟ ما تخلّصش مرة أخرى. ردّ على إيميل الطلب ونشوفو.',
};
