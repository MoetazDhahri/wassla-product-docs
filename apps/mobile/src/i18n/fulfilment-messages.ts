/**
 * Copy for shipping details and the seller side of disputes (SC-17 to SC-19). Merged into
 * `messages.ts`. English is the working source, French is a draft for native review and every
 * darija (ar-TN) string is [CONFIRM] until a native Tunisian speaker reviews it. Keys are
 * prefixed `fulfilment.`. Rule numbers (72 hours, 48 hours, 5 working days, 5 days, 10 days,
 * the 100 euro insurance line) come from the rules catalog, not from this copy.
 */
export const fulfilmentEn = {
  'fulfilment.action.retry': 'Try again',
  'fulfilment.action.back': 'Go back',
  'fulfilment.loading': 'Loading…',
  'fulfilment.needsInternet': 'Needs internet, try again',
  'fulfilment.error.offline':
    'No internet. Nothing was sent and your work is kept here. Try again when you are online.',
  'fulfilment.error.notFound':
    'This is not available. It may have been removed or belong to another account.',
  'fulfilment.error.loadDispute': 'We could not load this problem. Nothing changed. Try again.',
  'fulfilment.error.loadDisputes':
    'We could not load the reported problems. Nothing changed. Try again.',
  'fulfilment.error.shipFailed':
    'The shipment was not saved. The order is unchanged and your money is safe. Try again.',
  'fulfilment.error.shipConflict':
    'This order cannot be shipped now. It may already be shipped or cancelled. Nothing was changed.',
  'fulfilment.error.shipRefused':
    'We cannot accept this shipment yet. Your money has not moved. Check the carrier and the tracking number, or contact support.',
  'fulfilment.error.declareFailed': 'Delivery was not declared. The order is unchanged. Try again.',
  'fulfilment.error.declareConflict':
    'This order cannot be marked as delivered now. Nothing was changed. Open it again to see where it stands.',
  'fulfilment.error.respondFailed': 'Your reply was not sent. Nothing changed. Try again.',
  'fulfilment.error.respondConflict':
    'This problem changed in the meantime, so your reply was not saved. Open it again to see where it stands.',
  'fulfilment.error.appealFailed': 'Your appeal was not sent. Nothing changed. Try again.',
  'fulfilment.error.appealConflict':
    'This problem changed in the meantime, so your appeal was not saved. Open it again to see where it stands.',
  'fulfilment.left.days.one': '1 day left',
  'fulfilment.left.days.other': '{count} days left',
  'fulfilment.left.hours.one': '1 hour left',
  'fulfilment.left.hours.other': '{count} hours left',
  'fulfilment.left.lessThanHour': 'Less than 1 hour left',
  'fulfilment.left.passed': 'Time is up',
  'fulfilment.check.done': 'Done',
  'fulfilment.check.missing': 'Missing',
  'fulfilment.photos.busy': 'Wait for the photos to finish uploading.',
  'fulfilment.photos.failed': 'A photo was not uploaded. Upload it again or remove it.',
  'fulfilment.photo.retry': 'Upload again',
  'fulfilment.photo.alt': 'Photo {n}',
  'fulfilment.photo.count': '{count} of {max} photos',
  'fulfilment.carrier.LA_POSTE': 'La Poste',
  'fulfilment.carrier.ARAMEX': 'Aramex',
  'fulfilment.carrier.DHL': 'DHL',
  'fulfilment.carrier.OTHER': 'Other carrier',
  'fulfilment.ship.title': 'Add shipping details',
  'fulfilment.ship.intro':
    'Order {ref}. Add the carrier, the tracking number and two photos. The buyer is told it is on its way.',
  'fulfilment.ship.deadline': 'Ship by {date}, {left}',
  'fulfilment.ship.deadlinePassed':
    'The 5 days to ship have passed. The buyer can now cancel, and the order is cancelled after 10 days. Ship as soon as you can.',
  'fulfilment.ship.carrier.label': 'Carrier',
  'fulfilment.ship.tracking.label': 'Tracking number',
  'fulfilment.ship.tracking.hint': 'As printed on the shipping receipt.',
  'fulfilment.ship.tracking.error':
    'Enter the tracking number from your receipt, 4 to 60 characters.',
  'fulfilment.ship.parcel.label': 'Photo of the parcel',
  'fulfilment.ship.parcel.hint': 'Show the closed parcel, ready to send.',
  'fulfilment.ship.receipt.label': 'Photo of the shipping receipt',
  'fulfilment.ship.receipt.hint': 'Show the tracking number on the receipt.',
  'fulfilment.ship.checklist.title': 'Before you confirm',
  'fulfilment.ship.check.carrier': 'Carrier chosen',
  'fulfilment.ship.check.tracking': 'Tracking number entered',
  'fulfilment.ship.check.parcel': 'Parcel photo added',
  'fulfilment.ship.check.receipt': 'Receipt photo added',
  'fulfilment.ship.missing': 'Still missing: {items}',
  'fulfilment.ship.insurance.title': 'Consider insurance',
  'fulfilment.ship.insurance.body':
    'This order is above {amount}. We recommend insuring the parcel with the carrier. Claims against the carrier are between you and the carrier.',
  'fulfilment.ship.action.confirm': 'Confirm shipment',
  'fulfilment.ship.notWaiting':
    'This order is not waiting for shipping details. Open the order to see where it stands.',
  'fulfilment.ship.done.title': 'Shipment confirmed',
  'fulfilment.ship.done.body':
    'The buyer was told the order is on its way. Your money stays held until the buyer confirms delivery.',
  'fulfilment.ship.action.openOrder': 'Open the order',
  'fulfilment.orders.action.ship': 'Add shipping details',
  'fulfilment.orders.action.problems': 'See reported problems',
  'fulfilment.order.shipping.title': 'Shipping proof',
  'fulfilment.order.shipping.shippedOn': 'Marked as shipped on {date}',
  'fulfilment.order.shipping.carrier': 'Carrier',
  'fulfilment.order.shipping.tracking': 'Tracking number',
  'fulfilment.order.shipping.saved':
    'The carrier, the tracking number and the photos are saved with this order.',
  'fulfilment.order.action.ship': 'Add shipping details',
  'fulfilment.order.action.declare': 'Declare delivery',
  'fulfilment.order.action.openDispute': 'See the reported problem',
  'fulfilment.order.dispute.title': 'A problem was reported',
  'fulfilment.order.dispute.body':
    'The buyer reported a problem with this order. The money stays held until it is settled.',
  'fulfilment.declare.title': 'Declare delivery',
  'fulfilment.declare.body':
    'Tell us the parcel arrived. The buyer then has 5 days to confirm or report a problem. If they do nothing, the order confirms on its own.',
  'fulfilment.declare.note.label': 'Note (optional)',
  'fulfilment.declare.note.hint': 'For example, the date the carrier delivered it.',
  'fulfilment.declare.proof.label': 'Delivery proof (optional)',
  'fulfilment.declare.proof.hint':
    'A photo of the carrier delivery notice or signature. Up to 2 photos.',
  'fulfilment.declare.review':
    'Without carrier proof, an order above {amount} is held for a Wassla review before you are paid.',
  'fulfilment.declare.action.confirm': 'Confirm delivery',
  'fulfilment.declare.done':
    'Delivery declared. The buyer has 5 days to confirm or report a problem.',
  'fulfilment.disputes.title': 'Problems reported',
  'fulfilment.disputes.intro':
    'Problems buyers reported on your orders. You have 72 hours to reply.',
  'fulfilment.disputes.back': 'My orders',
  'fulfilment.disputes.filter.label': 'Filter problems',
  'fulfilment.disputes.filter.ALL': 'All',
  'fulfilment.disputes.filter.OPEN': 'Needs your reply',
  'fulfilment.disputes.filter.UNDER_REVIEW': 'In review',
  'fulfilment.disputes.filter.DECIDED': 'Decided',
  'fulfilment.disputes.empty.title': 'No problems reported',
  'fulfilment.disputes.empty.body':
    'When a buyer reports a problem with an order, it shows up here.',
  'fulfilment.disputes.emptyFiltered.title': 'No problems here',
  'fulfilment.disputes.emptyFiltered.body': 'No problem is in this state. Try another filter.',
  'fulfilment.disputes.action.more': 'Show more problems',
  'fulfilment.disputes.row.reply': 'Reply by {date}, {left}',
  'fulfilment.disputes.row.passed': 'The reply time has passed',
  'fulfilment.reason.NOT_RECEIVED': 'Did not arrive',
  'fulfilment.reason.NOT_AS_DESCRIBED': 'Arrived but not as described',
  'fulfilment.reason.DAMAGED': 'Arrived broken',
  'fulfilment.reason.OTHER': 'Another reason',
  'fulfilment.reason.unknown': 'Problem reported',
  'fulfilment.state.OPEN': 'Waiting for your reply',
  'fulfilment.state.SELLER_RESPONDED': 'You replied',
  'fulfilment.state.UNDER_REVIEW': 'We are reviewing',
  'fulfilment.state.DECIDED': 'Decision made',
  'fulfilment.state.APPEALED': 'Appeal in review',
  'fulfilment.state.CLOSED': 'Closed',
  'fulfilment.state.unknown': 'Problem reported',
  'fulfilment.dispute.title': 'Problem on order {ref}',
  'fulfilment.dispute.back': 'Problems reported',
  'fulfilment.dispute.action.openOrder': 'Open order {ref}',
  'fulfilment.dispute.action.reply': 'Reply to this problem',
  'fulfilment.dispute.action.appeal': 'Appeal decision',
  'fulfilment.dispute.reason': 'Reason',
  'fulfilment.dispute.amount': 'Amount in question',
  'fulfilment.dispute.held': 'This money stays held until the problem is settled.',
  'fulfilment.dispute.buyerSays': 'What the buyer says',
  'fulfilment.dispute.buyerPhotos': 'Buyer photos',
  'fulfilment.dispute.yourSide': 'Your reply',
  'fulfilment.dispute.choice.AGREE_REFUND': 'You agreed to refund the buyer.',
  'fulfilment.dispute.choice.DISAGREE': 'You disagreed and sent your side.',
  'fulfilment.dispute.timeline': 'What happened',
  'fulfilment.dispute.event.opened': 'Problem reported',
  'fulfilment.dispute.event.sellerResponded': 'Seller replied',
  'fulfilment.dispute.event.underReview': 'Review started',
  'fulfilment.dispute.event.decided': 'Decision made',
  'fulfilment.dispute.event.appealed': 'Appeal sent',
  'fulfilment.dispute.event.closed': 'Problem closed',
  'fulfilment.dispute.event.unknown': 'Update',
  'fulfilment.dispute.deadline.reply': 'You have 72 hours to reply. Reply by {date}, {left}.',
  'fulfilment.dispute.deadline.passed':
    'The reply time has passed. We will decide with what we have. You can still contact support.',
  'fulfilment.dispute.review':
    'We are reviewing this problem. We decide within 5 working days, by {date}.',
  'fulfilment.dispute.decided':
    'A decision was made. You have 48 hours to appeal it. The money stays frozen during this time.',
  'fulfilment.dispute.decidedUntil':
    'A decision was made. You can appeal until {date}, {left}. The money stays frozen during this time.',
  'fulfilment.dispute.appealPassed': 'The 48 hours to appeal have passed.',
  'fulfilment.dispute.appealed':
    'Your appeal is being reviewed by a different reviewer than the one who decided first.',
  'fulfilment.dispute.closed': 'This problem is closed.',
  'fulfilment.dispute.mayHappen.title': 'What may happen',
  'fulfilment.dispute.mayHappen.NOT_RECEIVED':
    'If the carrier shows the parcel was delivered, the decision is for you. If tracking shows it was not delivered, or there are no scans, the buyer is refunded in full.',
  'fulfilment.dispute.mayHappen.NOT_AS_DESCRIBED':
    'If the photos show a wrong or empty item, the buyer is refunded in full. For a small difference, you and the buyer can agree on a partial refund. If the photos show the item matches the listing, the decision is for you.',
  'fulfilment.dispute.mayHappen.DAMAGED':
    'With photos of the damage and a carrier note, the buyer is refunded in full. Without a carrier note, we ask the buyer for one, then decide.',
  'fulfilment.dispute.mayHappen.OTHER': 'We read both sides and decide on the evidence.',
  'fulfilment.dispute.mayHappen.silent':
    'If you do not reply in time, we decide with what the buyer sent.',
  'fulfilment.dispute.mayHappen.neutral': 'Wassla is not a court. You keep your legal rights.',
  'fulfilment.respond.title': 'Reply to this problem',
  'fulfilment.respond.intro':
    'Order {ref}, {amount} in question. Tell us if you agree to refund the buyer or if you disagree.',
  'fulfilment.respond.choice.label': 'Your answer',
  'fulfilment.respond.choice.agree': 'I agree to refund',
  'fulfilment.respond.choice.disagree': 'I disagree and will send evidence',
  'fulfilment.respond.choice.error': 'Choose one answer to continue.',
  'fulfilment.respond.agree.note':
    'The buyer gets the full {amount} back and the order is closed. You are not paid for this order.',
  'fulfilment.respond.text.labelAgree': 'Message to the buyer (optional)',
  'fulfilment.respond.text.labelDisagree': 'Your explanation',
  'fulfilment.respond.text.hint': 'Say what happened. Add dates and facts.',
  'fulfilment.respond.text.error':
    'Write at least {min} characters so we can understand your side.',
  'fulfilment.respond.photos.label': 'Evidence photos (optional)',
  'fulfilment.respond.photos.hint':
    'Photos of the item before shipping, the parcel and the carrier proof. Up to 5 photos.',
  'fulfilment.respond.tracking':
    'Your shipping proof (carrier, tracking number and photos) is added to the case automatically.',
  'fulfilment.respond.action.send': 'Send reply',
  'fulfilment.respond.confirm.title': 'Refund {amount} to the buyer?',
  'fulfilment.respond.confirm.body':
    'You agree to refund the buyer of order {ref}. The full {amount} goes back to the buyer, the order closes and you are not paid for it. This cannot be undone.',
  'fulfilment.respond.confirm.action': 'Refund {amount}',
  'fulfilment.respond.alreadyReplied': 'You already replied to this problem.',
  'fulfilment.respond.cannot':
    'You cannot reply to this problem now. Open it to see where it stands.',
  'fulfilment.respond.done.title': 'Reply sent',
  'fulfilment.respond.done.agree': 'The buyer is refunded in full and the order is closed.',
  'fulfilment.respond.done.disagree':
    'We have your side. We decide within 5 working days and tell you the result.',
  'fulfilment.respond.action.backToDispute': 'Back to the problem',
  'fulfilment.appeal.title': 'Appeal decision',
  'fulfilment.appeal.intro':
    'Order {ref}. Tell us why the decision should change. A different reviewer reads your appeal. You can appeal once.',
  'fulfilment.appeal.text.label': 'Why do you appeal?',
  'fulfilment.appeal.text.hint': 'At least {min} characters. Say what the first decision missed.',
  'fulfilment.appeal.text.error':
    'Write at least {min} characters so the reviewer can see what changed.',
  'fulfilment.appeal.photos.label': 'New evidence (optional)',
  'fulfilment.appeal.photos.hint': 'Only add what was not sent before. Up to 5 photos.',
  'fulfilment.appeal.action.send': 'Send appeal',
  'fulfilment.appeal.passed': 'The time to appeal has passed. You can contact support.',
  'fulfilment.appeal.cannot': 'You cannot appeal this problem. Open it to see where it stands.',
  'fulfilment.appeal.done.title': 'Appeal sent',
  'fulfilment.appeal.done.body':
    'A different reviewer will read it. The money stays frozen until they decide.',
};

export const fulfilmentFr: Record<keyof typeof fulfilmentEn, string> = {
  'fulfilment.action.retry': 'Réessayer',
  'fulfilment.action.back': 'Revenir en arrière',
  'fulfilment.loading': 'Chargement…',
  'fulfilment.needsInternet': 'Connexion requise, réessayer',
  'fulfilment.error.offline':
    'Pas d’internet. Rien n’a été envoyé et votre travail est gardé ici. Réessayez une fois en ligne.',
  'fulfilment.error.notFound':
    'Ce contenu n’est pas disponible. Il a peut-être été supprimé ou appartient à un autre compte.',
  'fulfilment.error.loadDispute':
    'Nous n’avons pas pu charger ce problème. Rien n’a changé. Réessayez.',
  'fulfilment.error.loadDisputes':
    'Nous n’avons pas pu charger les problèmes signalés. Rien n’a changé. Réessayez.',
  'fulfilment.error.shipFailed':
    'L’expédition n’a pas été enregistrée. La commande est inchangée et votre argent est en sécurité. Réessayez.',
  'fulfilment.error.shipConflict':
    'Cette commande ne peut pas être expédiée maintenant. Elle est peut-être déjà expédiée ou annulée. Rien n’a été modifié.',
  'fulfilment.error.shipRefused':
    'Nous ne pouvons pas accepter cette expédition pour l’instant. Votre argent n’a pas bougé. Vérifiez le transporteur et le numéro de suivi, ou contactez l’aide.',
  'fulfilment.error.declareFailed':
    'La livraison n’a pas été déclarée. La commande est inchangée. Réessayez.',
  'fulfilment.error.declareConflict':
    'Cette commande ne peut pas être marquée comme livrée maintenant. Rien n’a été modifié. Rouvrez-la pour voir où elle en est.',
  'fulfilment.error.respondFailed':
    'Votre réponse n’a pas été envoyée. Rien n’a changé. Réessayez.',
  'fulfilment.error.respondConflict':
    'Ce problème a changé entre-temps, votre réponse n’a donc pas été enregistrée. Rouvrez-le pour voir où il en est.',
  'fulfilment.error.appealFailed': 'Votre appel n’a pas été envoyé. Rien n’a changé. Réessayez.',
  'fulfilment.error.appealConflict':
    'Ce problème a changé entre-temps, votre appel n’a donc pas été enregistré. Rouvrez-le pour voir où il en est.',
  'fulfilment.left.days.one': '1 jour restant',
  'fulfilment.left.days.other': '{count} jours restants',
  'fulfilment.left.hours.one': '1 heure restante',
  'fulfilment.left.hours.other': '{count} heures restantes',
  'fulfilment.left.lessThanHour': 'Moins d’1 heure restante',
  'fulfilment.left.passed': 'Le délai est écoulé',
  'fulfilment.check.done': 'Fait',
  'fulfilment.check.missing': 'Manquant',
  'fulfilment.photos.busy': 'Attendez la fin de l’envoi des photos.',
  'fulfilment.photos.failed': 'Une photo n’a pas été envoyée. Renvoyez-la ou retirez-la.',
  'fulfilment.photo.retry': 'Renvoyer',
  'fulfilment.photo.alt': 'Photo {n}',
  'fulfilment.photo.count': '{count} photo(s) sur {max}',
  'fulfilment.carrier.LA_POSTE': 'La Poste',
  'fulfilment.carrier.ARAMEX': 'Aramex',
  'fulfilment.carrier.DHL': 'DHL',
  'fulfilment.carrier.OTHER': 'Autre transporteur',
  'fulfilment.ship.title': 'Ajouter l’expédition',
  'fulfilment.ship.intro':
    'Commande {ref}. Ajoutez le transporteur, le numéro de suivi et deux photos. L’acheteur est prévenu que le colis est en route.',
  'fulfilment.ship.deadline': 'À expédier avant le {date}, {left}',
  'fulfilment.ship.deadlinePassed':
    'Les 5 jours pour expédier sont écoulés. L’acheteur peut maintenant annuler, et la commande est annulée après 10 jours. Expédiez dès que possible.',
  'fulfilment.ship.carrier.label': 'Transporteur',
  'fulfilment.ship.tracking.label': 'Numéro de suivi',
  'fulfilment.ship.tracking.hint': 'Tel qu’il est imprimé sur le reçu d’expédition.',
  'fulfilment.ship.tracking.error':
    'Saisissez le numéro de suivi de votre reçu, de 4 à 60 caractères.',
  'fulfilment.ship.parcel.label': 'Photo du colis',
  'fulfilment.ship.parcel.hint': 'Montrez le colis fermé, prêt à partir.',
  'fulfilment.ship.receipt.label': 'Photo du reçu d’expédition',
  'fulfilment.ship.receipt.hint': 'Le numéro de suivi doit être visible sur le reçu.',
  'fulfilment.ship.checklist.title': 'Avant de confirmer',
  'fulfilment.ship.check.carrier': 'Transporteur choisi',
  'fulfilment.ship.check.tracking': 'Numéro de suivi saisi',
  'fulfilment.ship.check.parcel': 'Photo du colis ajoutée',
  'fulfilment.ship.check.receipt': 'Photo du reçu ajoutée',
  'fulfilment.ship.missing': 'Il manque encore : {items}',
  'fulfilment.ship.insurance.title': 'Pensez à l’assurance',
  'fulfilment.ship.insurance.body':
    'Cette commande dépasse {amount}. Nous recommandons d’assurer le colis auprès du transporteur. Les réclamations contre le transporteur se règlent entre vous et lui.',
  'fulfilment.ship.action.confirm': 'Confirmer l’expédition',
  'fulfilment.ship.notWaiting':
    'Cette commande n’attend pas d’informations d’expédition. Ouvrez la commande pour voir où elle en est.',
  'fulfilment.ship.done.title': 'Expédition confirmée',
  'fulfilment.ship.done.body':
    'L’acheteur a été prévenu que la commande est en route. Votre argent reste en sécurité jusqu’à la confirmation de livraison par l’acheteur.',
  'fulfilment.ship.action.openOrder': 'Ouvrir la commande',
  'fulfilment.orders.action.ship': 'Ajouter l’expédition',
  'fulfilment.orders.action.problems': 'Voir les problèmes signalés',
  'fulfilment.order.shipping.title': 'Preuve d’expédition',
  'fulfilment.order.shipping.shippedOn': 'Marquée comme expédiée le {date}',
  'fulfilment.order.shipping.carrier': 'Transporteur',
  'fulfilment.order.shipping.tracking': 'Numéro de suivi',
  'fulfilment.order.shipping.saved':
    'Le transporteur, le numéro de suivi et les photos sont enregistrés avec cette commande.',
  'fulfilment.order.action.ship': 'Ajouter l’expédition',
  'fulfilment.order.action.declare': 'Déclarer la livraison',
  'fulfilment.order.action.openDispute': 'Voir le problème signalé',
  'fulfilment.order.dispute.title': 'Un problème a été signalé',
  'fulfilment.order.dispute.body':
    'L’acheteur a signalé un problème sur cette commande. L’argent reste en sécurité jusqu’à la résolution.',
  'fulfilment.declare.title': 'Déclarer la livraison',
  'fulfilment.declare.body':
    'Indiquez que le colis est arrivé. L’acheteur a alors 5 jours pour confirmer ou signaler un problème. S’il ne fait rien, la commande se confirme d’elle-même.',
  'fulfilment.declare.note.label': 'Note (facultatif)',
  'fulfilment.declare.note.hint': 'Par exemple, la date de livraison par le transporteur.',
  'fulfilment.declare.proof.label': 'Preuve de livraison (facultatif)',
  'fulfilment.declare.proof.hint':
    'Une photo de l’avis de livraison ou de la signature. Jusqu’à 2 photos.',
  'fulfilment.declare.review':
    'Sans preuve du transporteur, une commande de plus de {amount} est retenue pour un examen par Wassla avant votre paiement.',
  'fulfilment.declare.action.confirm': 'Confirmer la livraison',
  'fulfilment.declare.done':
    'Livraison déclarée. L’acheteur a 5 jours pour confirmer ou signaler un problème.',
  'fulfilment.disputes.title': 'Problèmes signalés',
  'fulfilment.disputes.intro':
    'Les problèmes signalés par les acheteurs sur vos commandes. Vous avez 72 heures pour répondre.',
  'fulfilment.disputes.back': 'Mes commandes',
  'fulfilment.disputes.filter.label': 'Filtrer les problèmes',
  'fulfilment.disputes.filter.ALL': 'Tous',
  'fulfilment.disputes.filter.OPEN': 'À répondre',
  'fulfilment.disputes.filter.UNDER_REVIEW': 'En examen',
  'fulfilment.disputes.filter.DECIDED': 'Décidés',
  'fulfilment.disputes.empty.title': 'Aucun problème signalé',
  'fulfilment.disputes.empty.body':
    'Quand un acheteur signale un problème sur une commande, il apparaît ici.',
  'fulfilment.disputes.emptyFiltered.title': 'Aucun problème ici',
  'fulfilment.disputes.emptyFiltered.body':
    'Aucun problème dans cet état. Essayez un autre filtre.',
  'fulfilment.disputes.action.more': 'Afficher plus de problèmes',
  'fulfilment.disputes.row.reply': 'Répondre avant le {date}, {left}',
  'fulfilment.disputes.row.passed': 'Le délai de réponse est dépassé',
  'fulfilment.reason.NOT_RECEIVED': 'Le colis n’est pas arrivé',
  'fulfilment.reason.NOT_AS_DESCRIBED': 'Arrivé mais pas conforme à la description',
  'fulfilment.reason.DAMAGED': 'Arrivé cassé',
  'fulfilment.reason.OTHER': 'Autre raison',
  'fulfilment.reason.unknown': 'Problème signalé',
  'fulfilment.state.OPEN': 'En attente de votre réponse',
  'fulfilment.state.SELLER_RESPONDED': 'Vous avez répondu',
  'fulfilment.state.UNDER_REVIEW': 'En cours d’examen',
  'fulfilment.state.DECIDED': 'Décision prise',
  'fulfilment.state.APPEALED': 'Appel en examen',
  'fulfilment.state.CLOSED': 'Clos',
  'fulfilment.state.unknown': 'Problème signalé',
  'fulfilment.dispute.title': 'Problème sur la commande {ref}',
  'fulfilment.dispute.back': 'Problèmes signalés',
  'fulfilment.dispute.action.openOrder': 'Ouvrir la commande {ref}',
  'fulfilment.dispute.action.reply': 'Répondre au problème',
  'fulfilment.dispute.action.appeal': 'Faire appel de la décision',
  'fulfilment.dispute.reason': 'Motif',
  'fulfilment.dispute.amount': 'Montant en cause',
  'fulfilment.dispute.held': 'Cet argent reste en sécurité jusqu’à la résolution du problème.',
  'fulfilment.dispute.buyerSays': 'Ce que dit l’acheteur',
  'fulfilment.dispute.buyerPhotos': 'Photos de l’acheteur',
  'fulfilment.dispute.yourSide': 'Votre réponse',
  'fulfilment.dispute.choice.AGREE_REFUND': 'Vous avez accepté de rembourser l’acheteur.',
  'fulfilment.dispute.choice.DISAGREE': 'Vous avez contesté et envoyé votre version.',
  'fulfilment.dispute.timeline': 'Ce qui s’est passé',
  'fulfilment.dispute.event.opened': 'Problème signalé',
  'fulfilment.dispute.event.sellerResponded': 'Le vendeur a répondu',
  'fulfilment.dispute.event.underReview': 'Examen commencé',
  'fulfilment.dispute.event.decided': 'Décision prise',
  'fulfilment.dispute.event.appealed': 'Appel envoyé',
  'fulfilment.dispute.event.closed': 'Problème clos',
  'fulfilment.dispute.event.unknown': 'Mise à jour',
  'fulfilment.dispute.deadline.reply':
    'Vous avez 72 heures pour répondre. Répondez avant le {date}, {left}.',
  'fulfilment.dispute.deadline.passed':
    'Le délai de réponse est dépassé. Nous déciderons avec les éléments reçus. Vous pouvez contacter l’aide.',
  'fulfilment.dispute.review':
    'Nous examinons ce problème. Nous décidons sous 5 jours ouvrés, avant le {date}.',
  'fulfilment.dispute.decided':
    'Une décision a été prise. Vous avez 48 heures pour faire appel. L’argent reste bloqué pendant ce temps.',
  'fulfilment.dispute.decidedUntil':
    'Une décision a été prise. Vous pouvez faire appel jusqu’au {date}, {left}. L’argent reste bloqué pendant ce temps.',
  'fulfilment.dispute.appealPassed': 'Les 48 heures pour faire appel sont écoulées.',
  'fulfilment.dispute.appealed':
    'Votre appel est examiné par un autre examinateur que celui de la première décision.',
  'fulfilment.dispute.closed': 'Ce problème est clos.',
  'fulfilment.dispute.mayHappen.title': 'Ce qui peut se passer',
  'fulfilment.dispute.mayHappen.NOT_RECEIVED':
    'Si le transporteur indique que le colis a été livré, la décision vous est favorable. Si le suivi indique qu’il n’a pas été livré, ou s’il n’y a aucun scan, l’acheteur est remboursé en totalité.',
  'fulfilment.dispute.mayHappen.NOT_AS_DESCRIBED':
    'Si les photos montrent un article erroné ou vide, l’acheteur est remboursé en totalité. Pour une petite différence, vous et l’acheteur pouvez convenir d’un remboursement partiel. Si les photos montrent que l’article correspond à l’annonce, la décision vous est favorable.',
  'fulfilment.dispute.mayHappen.DAMAGED':
    'Avec des photos des dégâts et une note du transporteur, l’acheteur est remboursé en totalité. Sans note du transporteur, nous en demandons une à l’acheteur, puis nous décidons.',
  'fulfilment.dispute.mayHappen.OTHER':
    'Nous lisons les deux versions et décidons selon les preuves.',
  'fulfilment.dispute.mayHappen.silent':
    'Si vous ne répondez pas à temps, nous décidons avec ce que l’acheteur a envoyé.',
  'fulfilment.dispute.mayHappen.neutral': 'Wassla n’est pas un tribunal. Vous gardez vos droits.',
  'fulfilment.respond.title': 'Répondre au problème',
  'fulfilment.respond.intro':
    'Commande {ref}, {amount} en cause. Dites-nous si vous acceptez de rembourser l’acheteur ou si vous contestez.',
  'fulfilment.respond.choice.label': 'Votre réponse',
  'fulfilment.respond.choice.agree': 'J’accepte de rembourser',
  'fulfilment.respond.choice.disagree': 'Je conteste et j’envoie des preuves',
  'fulfilment.respond.choice.error': 'Choisissez une réponse pour continuer.',
  'fulfilment.respond.agree.note':
    'L’acheteur récupère les {amount} en totalité et la commande est close. Vous n’êtes pas payé pour cette commande.',
  'fulfilment.respond.text.labelAgree': 'Message à l’acheteur (facultatif)',
  'fulfilment.respond.text.labelDisagree': 'Votre explication',
  'fulfilment.respond.text.hint': 'Dites ce qui s’est passé. Ajoutez des dates et des faits.',
  'fulfilment.respond.text.error':
    'Écrivez au moins {min} caractères pour que nous comprenions votre version.',
  'fulfilment.respond.photos.label': 'Photos comme preuves (facultatif)',
  'fulfilment.respond.photos.hint':
    'Photos de l’article avant l’envoi, du colis et de la preuve du transporteur. Jusqu’à 5 photos.',
  'fulfilment.respond.tracking':
    'Votre preuve d’expédition (transporteur, numéro de suivi et photos) est ajoutée automatiquement au dossier.',
  'fulfilment.respond.action.send': 'Envoyer la réponse',
  'fulfilment.respond.confirm.title': 'Rembourser {amount} à l’acheteur ?',
  'fulfilment.respond.confirm.body':
    'Vous acceptez de rembourser l’acheteur de la commande {ref}. Les {amount} retournent en totalité à l’acheteur, la commande est close et vous n’êtes pas payé. Cette action est définitive.',
  'fulfilment.respond.confirm.action': 'Rembourser {amount}',
  'fulfilment.respond.alreadyReplied': 'Vous avez déjà répondu à ce problème.',
  'fulfilment.respond.cannot':
    'Vous ne pouvez pas répondre à ce problème maintenant. Ouvrez-le pour voir où il en est.',
  'fulfilment.respond.done.title': 'Réponse envoyée',
  'fulfilment.respond.done.agree': 'L’acheteur est remboursé en totalité et la commande est close.',
  'fulfilment.respond.done.disagree':
    'Nous avons votre version. Nous décidons sous 5 jours ouvrés et nous vous informons du résultat.',
  'fulfilment.respond.action.backToDispute': 'Retour au problème',
  'fulfilment.appeal.title': 'Faire appel de la décision',
  'fulfilment.appeal.intro':
    'Commande {ref}. Dites-nous pourquoi la décision devrait changer. Un autre examinateur lit votre appel. Vous pouvez faire appel une seule fois.',
  'fulfilment.appeal.text.label': 'Pourquoi faites-vous appel ?',
  'fulfilment.appeal.text.hint':
    'Au moins {min} caractères. Dites ce que la première décision a ignoré.',
  'fulfilment.appeal.text.error':
    'Écrivez au moins {min} caractères pour que l’examinateur voie ce qui a changé.',
  'fulfilment.appeal.photos.label': 'Nouvelles preuves (facultatif)',
  'fulfilment.appeal.photos.hint':
    'Ajoutez seulement ce qui n’a pas été envoyé avant. Jusqu’à 5 photos.',
  'fulfilment.appeal.action.send': 'Envoyer l’appel',
  'fulfilment.appeal.passed':
    'Le délai pour faire appel est dépassé. Vous pouvez contacter l’aide.',
  'fulfilment.appeal.cannot':
    'Vous ne pouvez pas faire appel de ce problème. Ouvrez-le pour voir où il en est.',
  'fulfilment.appeal.done.title': 'Appel envoyé',
  'fulfilment.appeal.done.body':
    'Un autre examinateur va le lire. L’argent reste bloqué jusqu’à sa décision.',
};

/** [CONFIRM] every string below needs native review. */
export const fulfilmentArTN: Record<keyof typeof fulfilmentEn, string> = {
  'fulfilment.action.retry': 'عاود جرّب',
  'fulfilment.action.back': 'ارجع',
  'fulfilment.loading': 'نحمّلو…',
  'fulfilment.needsInternet': 'تحتاج انترنات، عاود جرّب',
  'fulfilment.error.offline':
    'ما فماش إنترنت. ما تبعث شي و اللي عملتو محفوظ هنا. عاود وين ترجع أونلاين.',
  'fulfilment.error.notFound': 'هذا موش متوفّر. يمكن تفسّخ ولا هو متاع حساب آخر.',
  'fulfilment.error.loadDispute': 'ما نجمناش نحمّلو المشكل هذا. ما تبدّل حتى شي. عاود.',
  'fulfilment.error.loadDisputes': 'ما نجمناش نحمّلو المشاكل المبلّغ عليها. ما تبدّل حتى شي. عاود.',
  'fulfilment.error.shipFailed': 'الشحن ما تسجّلش. الطلبية كيف ما هي و فلوسك في الأمان. عاود جرّب.',
  'fulfilment.error.shipConflict':
    'الطلبية هذي ما تنجمش تتشحن توّا. يمكن تشحنت ولا تلغات. ما تبدّل حتى شي.',
  'fulfilment.error.shipRefused':
    'ما نجمناش نقبلو الشحن هذا توّا. فلوسك ما تحرّكوش. ثبّت في شركة الشحن و نمرة التتبّع، ولا اتصل بالمساعدة.',
  'fulfilment.error.declareFailed': 'الوصول ما تصرّحش بيه. الطلبية كيف ما هي. عاود جرّب.',
  'fulfilment.error.declareConflict':
    'الطلبية هذي ما تنجمش تتعلّم كواصلة توّا. ما تبدّل حتى شي. حلّها من جديد باش تشوف وين وصلت.',
  'fulfilment.error.respondFailed': 'الجواب متاعك ما تبعثش. ما تبدّل حتى شي. عاود جرّب.',
  'fulfilment.error.respondConflict':
    'المشكل تبدّل في الأثناء، يعني الجواب متاعك ما تسجّلش. حلّو من جديد باش تشوف وين وصل.',
  'fulfilment.error.appealFailed': 'الطعن متاعك ما تبعثش. ما تبدّل حتى شي. عاود جرّب.',
  'fulfilment.error.appealConflict':
    'المشكل تبدّل في الأثناء، يعني الطعن متاعك ما تسجّلش. حلّو من جديد باش تشوف وين وصل.',
  'fulfilment.left.days.one': 'بقى نهار 1',
  'fulfilment.left.days.other': 'بقاو {count} أيام',
  'fulfilment.left.hours.one': 'بقات ساعة 1',
  'fulfilment.left.hours.other': 'بقاو {count} ساعات',
  'fulfilment.left.lessThanHour': 'بقات أقل من ساعة',
  'fulfilment.left.passed': 'الوقت فات',
  'fulfilment.check.done': 'تمّ',
  'fulfilment.check.missing': 'ناقص',
  'fulfilment.photos.busy': 'استنى لين تتبعث الصور.',
  'fulfilment.photos.failed': 'صورة ما تبعثتش. ابعثها من جديد ولا امسحها.',
  'fulfilment.photo.retry': 'ابعث من جديد',
  'fulfilment.photo.alt': 'الصورة {n}',
  'fulfilment.photo.count': '{count} على {max} صور',
  'fulfilment.carrier.LA_POSTE': 'La Poste',
  'fulfilment.carrier.ARAMEX': 'Aramex',
  'fulfilment.carrier.DHL': 'DHL',
  'fulfilment.carrier.OTHER': 'شركة شحن أخرى',
  'fulfilment.ship.title': 'زيد معلومات الشحن',
  'fulfilment.ship.intro':
    'الطلبية {ref}. زيد شركة الشحن و نمرة التتبّع و زوز صور. المشتري يتعلّم إنو الطرد في الطريق.',
  'fulfilment.ship.deadline': 'اشحن قبل {date}، {left}',
  'fulfilment.ship.deadlinePassed':
    'الـ 5 أيام متاع الشحن فاتو. المشتري توّا ينجم يلغي، و الطلبية تتلغى بعد 10 أيام. اشحن في أقرب وقت.',
  'fulfilment.ship.carrier.label': 'شركة الشحن',
  'fulfilment.ship.tracking.label': 'نمرة التتبّع',
  'fulfilment.ship.tracking.hint': 'كيف ما هي مكتوبة في وصل الشحن.',
  'fulfilment.ship.tracking.error': 'اكتب نمرة التتبّع اللي في الوصل، من 4 لين 60 حرف.',
  'fulfilment.ship.parcel.label': 'صورة الطرد',
  'fulfilment.ship.parcel.hint': 'ورّي الطرد مسكّر و واجد للبعثان.',
  'fulfilment.ship.receipt.label': 'صورة وصل الشحن',
  'fulfilment.ship.receipt.hint': 'نمرة التتبّع لازم تبان في الوصل.',
  'fulfilment.ship.checklist.title': 'قبل ما تأكّد',
  'fulfilment.ship.check.carrier': 'شركة الشحن مختارة',
  'fulfilment.ship.check.tracking': 'نمرة التتبّع مكتوبة',
  'fulfilment.ship.check.parcel': 'صورة الطرد تزادت',
  'fulfilment.ship.check.receipt': 'صورة الوصل تزادت',
  'fulfilment.ship.missing': 'مازال ناقص: {items}',
  'fulfilment.ship.insurance.title': 'فكّر في التأمين',
  'fulfilment.ship.insurance.body':
    'الطلبية هذي فوق {amount}. ننصحو إنك تأمّن الطرد عند شركة الشحن. المطالبات ضدّ شركة الشحن بيناتك و بينها.',
  'fulfilment.ship.action.confirm': 'أكّد الشحن',
  'fulfilment.ship.notWaiting':
    'الطلبية هذي ما تستنّاش معلومات الشحن. حلّ الطلبية باش تشوف وين وصلت.',
  'fulfilment.ship.done.title': 'الشحن تأكّد',
  'fulfilment.ship.done.body':
    'المشتري تعلّم إنو الطلبية في الطريق. فلوسك تبقى محفوظة لين المشتري يأكّد الاستلام.',
  'fulfilment.ship.action.openOrder': 'حلّ الطلبية',
  'fulfilment.orders.action.ship': 'زيد معلومات الشحن',
  'fulfilment.orders.action.problems': 'شوف المشاكل المبلّغ عليها',
  'fulfilment.order.shipping.title': 'ثبوت الشحن',
  'fulfilment.order.shipping.shippedOn': 'تعلّمت مشحونة في {date}',
  'fulfilment.order.shipping.carrier': 'شركة الشحن',
  'fulfilment.order.shipping.tracking': 'نمرة التتبّع',
  'fulfilment.order.shipping.saved': 'شركة الشحن و نمرة التتبّع و الصور محفوظين مع الطلبية هذي.',
  'fulfilment.order.action.ship': 'زيد معلومات الشحن',
  'fulfilment.order.action.declare': 'صرّح بالوصول',
  'fulfilment.order.action.openDispute': 'شوف المشكل المبلّغ عليه',
  'fulfilment.order.dispute.title': 'فما مشكل تبلّغ عليه',
  'fulfilment.order.dispute.body':
    'المشتري بلّغ على مشكل في الطلبية هذي. الفلوس تبقى محفوظة لين يتحلّ.',
  'fulfilment.declare.title': 'صرّح بالوصول',
  'fulfilment.declare.body':
    'قولنا إنو الطرد وصل. المشتري عندو 5 أيام باش يأكّد ولا يبلّغ على مشكل. كان ما عملش حاجة، الطلبية تتأكّد وحدها.',
  'fulfilment.declare.note.label': 'ملاحظة (اختياري)',
  'fulfilment.declare.note.hint': 'مثلا، النهار اللي شركة الشحن وصّلت فيه.',
  'fulfilment.declare.proof.label': 'ثبوت الوصول (اختياري)',
  'fulfilment.declare.proof.hint': 'صورة من إشعار التسليم ولا من الإمضاء. لين زوز صور.',
  'fulfilment.declare.review':
    'من غير ثبوت من شركة الشحن، الطلبية اللي فوق {amount} تتوقّف باش وصلة تراجعها قبل ما تقبض.',
  'fulfilment.declare.action.confirm': 'أكّد الوصول',
  'fulfilment.declare.done': 'الوصول تصرّح بيه. المشتري عندو 5 أيام باش يأكّد ولا يبلّغ على مشكل.',
  'fulfilment.disputes.title': 'المشاكل المبلّغ عليها',
  'fulfilment.disputes.intro':
    'المشاكل اللي المشترين بلّغو عليها في الطلبيات متاعك. عندك 72 ساعة باش تجاوب.',
  'fulfilment.disputes.back': 'الطلبيات متاعي',
  'fulfilment.disputes.filter.label': 'صفّي المشاكل',
  'fulfilment.disputes.filter.ALL': 'الكل',
  'fulfilment.disputes.filter.OPEN': 'تستنّى جوابك',
  'fulfilment.disputes.filter.UNDER_REVIEW': 'تتراجع',
  'fulfilment.disputes.filter.DECIDED': 'تقرّرت',
  'fulfilment.disputes.empty.title': 'ما فماش مشاكل مبلّغ عليها',
  'fulfilment.disputes.empty.body': 'وين مشتري يبلّغ على مشكل في طلبية، يظهر هنا.',
  'fulfilment.disputes.emptyFiltered.title': 'ما فماش مشاكل هنا',
  'fulfilment.disputes.emptyFiltered.body': 'ما فماش مشكل في الحالة هذي. جرّب فلتر آخر.',
  'fulfilment.disputes.action.more': 'شوف برشا مشاكل',
  'fulfilment.disputes.row.reply': 'جاوب قبل {date}، {left}',
  'fulfilment.disputes.row.passed': 'وقت الجواب فات',
  'fulfilment.reason.NOT_RECEIVED': 'ما وصلش',
  'fulfilment.reason.NOT_AS_DESCRIBED': 'وصل أما موش كيف الوصف',
  'fulfilment.reason.DAMAGED': 'وصل مكسّر',
  'fulfilment.reason.OTHER': 'سبب آخر',
  'fulfilment.reason.unknown': 'فيها مشكل',
  'fulfilment.state.OPEN': 'تستنّى جوابك',
  'fulfilment.state.SELLER_RESPONDED': 'جاوبت',
  'fulfilment.state.UNDER_REVIEW': 'نراجعو فيها',
  'fulfilment.state.DECIDED': 'تاخذ قرار',
  'fulfilment.state.APPEALED': 'الطعن يتراجع',
  'fulfilment.state.CLOSED': 'مسكّرة',
  'fulfilment.state.unknown': 'فيها مشكل',
  'fulfilment.dispute.title': 'مشكل في الطلبية {ref}',
  'fulfilment.dispute.back': 'المشاكل المبلّغ عليها',
  'fulfilment.dispute.action.openOrder': 'حلّ الطلبية {ref}',
  'fulfilment.dispute.action.reply': 'جاوب على المشكل',
  'fulfilment.dispute.action.appeal': 'اطعن في القرار',
  'fulfilment.dispute.reason': 'السبب',
  'fulfilment.dispute.amount': 'المبلغ المعني',
  'fulfilment.dispute.held': 'الفلوس هذي تبقى محفوظة لين يتحلّ المشكل.',
  'fulfilment.dispute.buyerSays': 'اللي يقولو المشتري',
  'fulfilment.dispute.buyerPhotos': 'صور المشتري',
  'fulfilment.dispute.yourSide': 'الجواب متاعك',
  'fulfilment.dispute.choice.AGREE_REFUND': 'وافقت باش ترجّع الفلوس للمشتري.',
  'fulfilment.dispute.choice.DISAGREE': 'ما وافقتش و بعثت الرواية متاعك.',
  'fulfilment.dispute.timeline': 'شنوة صار',
  'fulfilment.dispute.event.opened': 'تبلّغ على المشكل',
  'fulfilment.dispute.event.sellerResponded': 'البايع جاوب',
  'fulfilment.dispute.event.underReview': 'بدات المراجعة',
  'fulfilment.dispute.event.decided': 'تاخذ قرار',
  'fulfilment.dispute.event.appealed': 'الطعن تبعث',
  'fulfilment.dispute.event.closed': 'المشكل تسكّر',
  'fulfilment.dispute.event.unknown': 'تحديث',
  'fulfilment.dispute.deadline.reply': 'عندك 72 ساعة باش تجاوب. جاوب قبل {date}، {left}.',
  'fulfilment.dispute.deadline.passed':
    'وقت الجواب فات. باش نقرّرو بالمعلومات اللي عندنا. تنجم تتّصل بالمساعدة.',
  'fulfilment.dispute.review': 'نراجعو في المشكل هذا. نقرّرو في 5 أيام عمل، قبل {date}.',
  'fulfilment.dispute.decided':
    'تاخذ قرار. عندك 48 ساعة باش تطعن فيه. الفلوس تبقى موقّفة في الوقت هذا.',
  'fulfilment.dispute.decidedUntil':
    'تاخذ قرار. تنجم تطعن لين {date}، {left}. الفلوس تبقى موقّفة في الوقت هذا.',
  'fulfilment.dispute.appealPassed': 'الـ 48 ساعة متاع الطعن فاتو.',
  'fulfilment.dispute.appealed': 'الطعن متاعك يراجع فيه مراجع آخر موش اللي قرّر في الأول.',
  'fulfilment.dispute.closed': 'المشكل هذا مسكّر.',
  'fulfilment.dispute.mayHappen.title': 'شنوة ممكن يصير',
  'fulfilment.dispute.mayHappen.NOT_RECEIVED':
    'كان شركة الشحن تقول إنو الطرد وصل، القرار يكون في صالحك. كان التتبّع يقول ما وصلش، ولا ما فماش سكان، المشتري يرجعلو المبلغ كامل.',
  'fulfilment.dispute.mayHappen.NOT_AS_DESCRIBED':
    'كان الصور تورّي سلعة غالطة ولا فارغة، المشتري يرجعلو المبلغ كامل. كان الفرق صغير، تنجم انت و المشتري تتفقو على رجوع جزئي. كان الصور تورّي إنو السلعة كيف الإعلان، القرار يكون في صالحك.',
  'fulfilment.dispute.mayHappen.DAMAGED':
    'كان فما صور للضرر و ملاحظة من شركة الشحن، المشتري يرجعلو المبلغ كامل. من غير ملاحظة، نطلبو منو وحدة، و بعد نقرّرو.',
  'fulfilment.dispute.mayHappen.OTHER': 'نقراو الجهتين و نقرّرو على حسب الثبوتات.',
  'fulfilment.dispute.mayHappen.silent':
    'كان ما جاوبتش في الوقت، نقرّرو بالمعلومات اللي بعثها المشتري.',
  'fulfilment.dispute.mayHappen.neutral': 'وصلة موش محكمة. تبقى عندك حقوقك القانونية.',
  'fulfilment.respond.title': 'جاوب على المشكل',
  'fulfilment.respond.intro':
    'الطلبية {ref}، {amount} معنية. قولنا كان موافق ترجّع الفلوس للمشتري ولا لا.',
  'fulfilment.respond.choice.label': 'الجواب متاعك',
  'fulfilment.respond.choice.agree': 'موافق نرجّع الفلوس',
  'fulfilment.respond.choice.disagree': 'ما نوافقش و باش نبعث ثبوتات',
  'fulfilment.respond.choice.error': 'اختار جواب باش تكمّل.',
  'fulfilment.respond.agree.note':
    'المشتري يرجعلو {amount} كاملين و الطلبية تتسكّر. ما تقبضش على الطلبية هذي.',
  'fulfilment.respond.text.labelAgree': 'رسالة للمشتري (اختياري)',
  'fulfilment.respond.text.labelDisagree': 'الشرح متاعك',
  'fulfilment.respond.text.hint': 'قول شنوة صار. زيد التواريخ و الحقائق.',
  'fulfilment.respond.text.error': 'اكتب على الأقل {min} حرف باش نفهمو الرواية متاعك.',
  'fulfilment.respond.photos.label': 'صور كثبوتات (اختياري)',
  'fulfilment.respond.photos.hint': 'صور للسلعة قبل الشحن و للطرد و لثبوت شركة الشحن. لين 5 صور.',
  'fulfilment.respond.tracking':
    'ثبوت الشحن متاعك (شركة الشحن و نمرة التتبّع و الصور) يتزاد وحدو للملف.',
  'fulfilment.respond.action.send': 'ابعث الجواب',
  'fulfilment.respond.confirm.title': 'ترجّع {amount} للمشتري؟',
  'fulfilment.respond.confirm.body':
    'انت موافق ترجّع الفلوس للمشتري متاع الطلبية {ref}. الـ {amount} كاملين يرجعو للمشتري، الطلبية تتسكّر و ما تقبضش عليها. الحاجة هذي ما ترجعش.',
  'fulfilment.respond.confirm.action': 'رجّع {amount}',
  'fulfilment.respond.alreadyReplied': 'إنت جاوبت قبل على المشكل هذا.',
  'fulfilment.respond.cannot': 'ما تنجمش تجاوب على المشكل هذا توّا. حلّو باش تشوف وين وصل.',
  'fulfilment.respond.done.title': 'الجواب تبعث',
  'fulfilment.respond.done.agree': 'المشتري رجعلو المبلغ كامل و الطلبية تسكّرت.',
  'fulfilment.respond.done.disagree':
    'وصلتنا الرواية متاعك. نقرّرو في 5 أيام عمل و نعلموك بالنتيجة.',
  'fulfilment.respond.action.backToDispute': 'ارجع للمشكل',
  'fulfilment.appeal.title': 'اطعن في القرار',
  'fulfilment.appeal.intro':
    'الطلبية {ref}. قولنا علاش القرار لازم يتبدّل. مراجع آخر يقرا الطعن متاعك. تنجم تطعن مرة وحدة.',
  'fulfilment.appeal.text.label': 'علاش تطعن؟',
  'fulfilment.appeal.text.hint': 'على الأقل {min} حرف. قول شنوة القرار الأول ما شافهاش.',
  'fulfilment.appeal.text.error': 'اكتب على الأقل {min} حرف باش المراجع يشوف شنوة تبدّل.',
  'fulfilment.appeal.photos.label': 'ثبوتات جديدة (اختياري)',
  'fulfilment.appeal.photos.hint': 'زيد برك اللي ما تبعثش قبل. لين 5 صور.',
  'fulfilment.appeal.action.send': 'ابعث الطعن',
  'fulfilment.appeal.passed': 'وقت الطعن فات. تنجم تتّصل بالمساعدة.',
  'fulfilment.appeal.cannot': 'ما تنجمش تطعن في المشكل هذا. حلّو باش تشوف وين وصل.',
  'fulfilment.appeal.done.title': 'الطعن تبعث',
  'fulfilment.appeal.done.body': 'مراجع آخر باش يقراه. الفلوس تبقى موقّفة لين يقرّر.',
};
