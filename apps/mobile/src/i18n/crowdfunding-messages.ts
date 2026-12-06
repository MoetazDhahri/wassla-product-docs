/**
 * Copy for seller campaigns and the public campaign and pledge pages.
 * Merged into `messages.ts`. English is the working source, French is a draft for
 * native review and every darija (ar-TN) string is [CONFIRM] until a native
 * Tunisian speaker reviews it. Keys are prefixed `crowdfunding.`.
 *
 * Seller screens may say "fee" and "You receive". The public pages (`crowdfunding.pub.*`,
 * `crowdfunding.pledge.*`, `crowdfunding.pledgeStatus.*`) follow the buyer wording: money is
 * "held", and the words "fee" and "release" never appear.
 */
export const crowdfundingEn = {
  // Shared
  'crowdfunding.action.retry': 'Try again',
  'crowdfunding.action.back': 'Back',
  'crowdfunding.error.offline': 'No internet. Nothing was changed. Try again when you are online.',
  'crowdfunding.error.load': 'We could not load this. Nothing was changed. Try again.',
  'crowdfunding.error.action': 'That did not work. Nothing was changed. Try again.',
  'crowdfunding.error.notFound': 'We could not find this campaign.',
  'crowdfunding.error.notActive': 'This campaign is not open for pledges.',
  'crowdfunding.error.hasPledges':
    'Someone has pledged, so this campaign can no longer be cancelled. It ends on its deadline.',
  'crowdfunding.error.conflict': 'The campaign changed. Reload it and try again.',
  'crowdfunding.error.deadlinePassed': 'The deadline has passed.',
  'crowdfunding.state.DRAFT': 'Draft',
  'crowdfunding.state.ACTIVE': 'Open for pledges',
  'crowdfunding.state.FUNDED': 'Goal reached',
  'crowdfunding.state.SETTLED': 'Paid out',
  'crowdfunding.state.FAILED': 'Goal missed',
  'crowdfunding.state.REFUNDED': 'Refunded',
  'crowdfunding.state.CANCELLED': 'Cancelled',
  'crowdfunding.state.unknown': 'Status not shown yet',
  'crowdfunding.backers.none': 'No backers yet',
  'crowdfunding.backers.one': '1 backer',
  'crowdfunding.backers.other': '{count} backers',
  'crowdfunding.progress.label': 'Funding progress',
  'crowdfunding.progress.raised': '{raised} raised of {goal}',
  'crowdfunding.progress.percent.none': 'Nothing raised yet',
  'crowdfunding.progress.percent': '{percent} percent of the goal',
  'crowdfunding.progress.percent.reached': 'Goal reached: {percent} percent of the goal',
  'crowdfunding.progress.days.other': '{days} days left',
  'crowdfunding.progress.days.one': '1 day left',
  'crowdfunding.progress.days.today': 'Ends today',
  'crowdfunding.progress.days.ended': 'Ended {date}',

  // Seller: campaign list
  'crowdfunding.list.title': 'Campaigns',
  'crowdfunding.list.action.new': 'New campaign',
  'crowdfunding.list.action.more': 'Show more campaigns',
  'crowdfunding.list.loading': 'Loading your campaigns…',
  'crowdfunding.list.empty.title': 'No campaigns yet',
  'crowdfunding.list.empty.body':
    'Start a campaign to pool money for a goal. If the goal is missed, every backer is refunded.',
  'crowdfunding.list.row.ends': 'Ends {date}',

  // Seller: create campaign
  'crowdfunding.create.title': 'New campaign',
  'crowdfunding.create.intro':
    'Pool money from backers for a goal. If you reach it by the deadline, you are paid after you deliver. If not, every backer is refunded.',
  'crowdfunding.create.field.title': 'Campaign title',
  'crowdfunding.create.field.story': 'Your story',
  'crowdfunding.create.field.story.hint': 'What the money is for, in a few sentences.',
  'crowdfunding.create.field.goal': 'Goal',
  'crowdfunding.create.field.goal.hint': 'The total you need, in euros. At least {min}.',
  'crowdfunding.create.field.deadline': 'Deadline',
  'crowdfunding.create.field.deadline.hint':
    'A date like 2027-01-15. Funding closes at the end of that day, Tunis time.',
  'crowdfunding.create.deadline.shortcuts': 'Quick deadline',
  'crowdfunding.create.deadline.days': '{days} days',
  'crowdfunding.create.field.reward': 'What each backer receives',
  'crowdfunding.create.field.reward.hint':
    'For example “One handwoven scarf”. Backers choose how many.',
  'crowdfunding.create.preview.goal': 'Goal',
  'crowdfunding.create.preview.fee': 'Fee ({rate}%, at least {min})',
  'crowdfunding.create.preview.youReceive': 'You receive if you reach the goal',
  'crowdfunding.create.cover.title': 'Cover photo (optional)',
  'crowdfunding.create.cover.note':
    'Your photo is uploaded and kept safe. Campaign pages do not show cover photos yet.',
  'crowdfunding.create.cover.pick': 'Choose a photo',
  'crowdfunding.create.cover.retake': 'Choose another photo',
  'crowdfunding.create.cover.remove': 'Remove photo',
  'crowdfunding.create.action.create': 'Create campaign',
  'crowdfunding.create.error.titleRequired': 'Enter a title.',
  'crowdfunding.create.error.titleTooLong': 'Use at most {max} characters.',
  'crowdfunding.create.error.storyTooLong': 'Use at most {max} characters.',
  'crowdfunding.create.error.goalInvalid': 'Enter an amount like 500 or 500.50.',
  'crowdfunding.create.error.goalTooLow': 'The goal must be at least {min}.',
  'crowdfunding.create.error.deadlineInvalid': 'Enter a date like 2027-01-15.',
  'crowdfunding.create.error.deadlinePast': 'Choose a date after today.',
  'crowdfunding.create.error.rewardRequired': 'Describe what each backer receives.',
  'crowdfunding.create.error.rewardTooLong': 'Use at most {max} characters.',
  'crowdfunding.create.error.validation': 'Check the fields and try again.',
  'crowdfunding.create.error.offline':
    'No internet. Your campaign was not created. Try again when you are online.',
  'crowdfunding.create.error.generic':
    'We could not create the campaign. Nothing was charged. Try again.',

  // Seller: campaign detail
  'crowdfunding.detail.back': 'Back to campaigns',
  'crowdfunding.detail.loading': 'Loading the campaign…',
  'crowdfunding.detail.story': 'Story',
  'crowdfunding.detail.reward': 'Reward',
  'crowdfunding.detail.deadline': 'Deadline',
  'crowdfunding.detail.state.DRAFT': 'Not open yet. Nobody can pledge until you open it.',
  'crowdfunding.detail.state.ACTIVE': 'Open for pledges until {date}.',
  'crowdfunding.detail.state.FUNDED':
    'The goal was reached. Deliver the rewards, then declare delivery. You are paid after Wassla approves it.',
  'crowdfunding.detail.state.SETTLED': 'Delivery was approved and the money was paid out to you.',
  'crowdfunding.detail.state.FAILED': 'The goal was missed. Every backer is being refunded.',
  'crowdfunding.detail.state.REFUNDED': 'The goal was missed. Every backer was refunded.',
  'crowdfunding.detail.state.CANCELLED': 'This campaign was cancelled. Nobody was charged.',
  'crowdfunding.detail.share.title': 'Share link',
  'crowdfunding.detail.share.hint': 'Backers open this page and pledge. They need no account.',
  'crowdfunding.detail.share.draft': 'Open the campaign for pledges before you share the link.',
  'crowdfunding.detail.share.action': 'Share link',
  'crowdfunding.detail.action.publish': 'Open for pledges',
  'crowdfunding.detail.action.contract': 'View campaign terms',
  'crowdfunding.detail.action.cancel': 'Cancel campaign',
  'crowdfunding.detail.cancel.locked': 'You can only cancel before the first pledge.',
  'crowdfunding.detail.cancel.title': 'Cancel “{title}”?',
  'crowdfunding.detail.cancel.body':
    'Nobody has pledged yet, so nobody is charged or refunded. Backers can no longer pledge. You cannot undo this.',
  'crowdfunding.detail.cancel.confirm': 'Cancel “{title}”',
  'crowdfunding.detail.cancel.keep': 'Keep campaign',
  'crowdfunding.detail.delivery.title': 'Declare delivery',
  'crowdfunding.detail.delivery.intro':
    'Tell Wassla the rewards were delivered. This does not pay you out: Wassla approves the delivery first.',
  'crowdfunding.detail.delivery.field.note': 'What was delivered, and how',
  'crowdfunding.detail.delivery.field.tracking': 'Tracking number (optional)',
  'crowdfunding.detail.delivery.action': 'Declare delivery',
  'crowdfunding.detail.delivery.error.noteRequired': 'Say what was delivered and how.',
  'crowdfunding.detail.delivery.error.noteTooLong': 'Use at most {max} characters.',
  'crowdfunding.detail.delivery.error.trackingTooLong': 'Use at most {max} characters.',
  'crowdfunding.detail.delivery.done.title': 'Delivery declared',
  'crowdfunding.detail.delivery.done.body':
    'Wassla now checks the delivery. You are paid after it is approved.',

  // Seller: campaign terms (contract view)
  'crowdfunding.contract.title': 'Campaign terms',
  'crowdfunding.contract.back': 'Back to the campaign',
  'crowdfunding.contract.loading': 'Loading the terms…',
  'crowdfunding.contract.intro':
    'These are the rules every campaign follows. Pledges are held by our partner bank until the campaign ends.',
  'crowdfunding.contract.honest':
    'This page shows the terms saved for this campaign. It does not talk to a smart contract: the blockchain contract Wassla built is a prototype, not audited and not connected to the app or to payments.',
  'crowdfunding.contract.rules.title': 'The rules',
  'crowdfunding.contract.rule.held':
    '1. Pledges are held. While the campaign is open, nobody can spend them.',
  'crowdfunding.contract.rule.deadline':
    '2. At the deadline, if the pledges reach the goal, the campaign is funded. If not, every pledge is refunded in full.',
  'crowdfunding.contract.rule.delivery':
    '3. After the goal is reached, you deliver the rewards and declare delivery. Wassla approves the delivery, then the money is paid out.',
  'crowdfunding.contract.rule.fee':
    '4. Wassla keeps a fee of {rate}% of the total raised, at least {min}. You receive the rest.',
  'crowdfunding.contract.rule.cancel': '5. You can cancel only before the first pledge.',
  'crowdfunding.contract.states.title': 'What each state means',
  'crowdfunding.contract.states.DRAFT': 'Draft: saved, not open. Nobody can pledge yet.',
  'crowdfunding.contract.states.ACTIVE': 'Active: open for pledges until the deadline.',
  'crowdfunding.contract.states.FUNDED':
    'Funded: the goal was reached. Waiting for delivery to be approved.',
  'crowdfunding.contract.states.SETTLED': 'Settled: delivery approved and the money paid out.',
  'crowdfunding.contract.states.FAILED':
    'Failed: the deadline passed below the goal. Every pledge is refunded.',
  'crowdfunding.contract.states.REFUNDED':
    'Refunded: the pledges of a failed campaign were returned.',
  'crowdfunding.contract.states.CANCELLED':
    'Cancelled: stopped before any pledge. Nobody was charged.',
  'crowdfunding.contract.current.title': 'This campaign now',
  'crowdfunding.contract.row.goal': 'Goal',
  'crowdfunding.contract.row.funded': 'Raised',
  'crowdfunding.contract.row.fee': 'Fee ({rate}%)',
  'crowdfunding.contract.row.net': 'You receive',
  'crowdfunding.contract.row.deadline': 'Deadline',
  'crowdfunding.contract.row.version': 'Terms version',
  'crowdfunding.contract.row.hash': 'Terms fingerprint',
  'crowdfunding.contract.parties.title': 'Who is involved',
  'crowdfunding.contract.party.CREATOR': 'Seller',
  'crowdfunding.contract.party.PLATFORM': 'Wassla',
  'crowdfunding.contract.party.BACKER': 'Backer',
  'crowdfunding.contract.milestone.title': 'Delivery of the rewards',
  'crowdfunding.contract.milestone.PENDING': 'Waiting for delivery approval',
  'crowdfunding.contract.milestone.APPROVED': 'Approved',
  'crowdfunding.contract.milestone.RELEASED': 'Paid out',
  'crowdfunding.contract.history.title': 'History',
  'crowdfunding.contract.event.created': 'Terms created',
  'crowdfunding.contract.event.activated': 'Opened for pledges',
  'crowdfunding.contract.event.pledged': 'Pledge received',
  'crowdfunding.contract.event.funded': 'Goal reached',
  'crowdfunding.contract.event.failed': 'Goal missed',
  'crowdfunding.contract.event.deliveryDeclared': 'Delivery declared',
  'crowdfunding.contract.event.deliveryApproved': 'Delivery approved',
  'crowdfunding.contract.event.settled': 'Money paid out',
  'crowdfunding.contract.event.refunded': 'Pledges refunded',
  'crowdfunding.contract.event.cancelled': 'Campaign cancelled',
  'crowdfunding.contract.event.unknown': 'Update recorded',
  'crowdfunding.contract.actor.CREATOR': 'Seller',
  'crowdfunding.contract.actor.BACKER': 'Backer',
  'crowdfunding.contract.actor.PLATFORM': 'Wassla',
  'crowdfunding.contract.actor.SYSTEM': 'System',

  // Public campaign page (buyer wording: money is "held")
  'crowdfunding.pub.by': 'By {name}',
  'crowdfunding.pub.story': 'What this funds',
  'crowdfunding.pub.reward': 'Your reward',
  'crowdfunding.pub.protect.title': 'How your pledge is protected',
  'crowdfunding.pub.protect.hold': '1. You pledge. The bank holds your money.',
  'crowdfunding.pub.protect.goal':
    '2. If the goal is reached by the deadline, the seller delivers your reward.',
  'crowdfunding.pub.protect.paid': '3. The seller is paid only after the delivery is approved.',
  'crowdfunding.pub.protect.refund': '4. If the goal is missed, you are refunded in full.',
  'crowdfunding.pub.action.pledge': 'Pledge to this campaign',
  'crowdfunding.pub.closed.title': 'Pledges are closed',
  'crowdfunding.pub.closed.DRAFT':
    'This campaign is not open yet. Nobody can pledge. Nothing was charged.',
  'crowdfunding.pub.closed.FUNDED':
    'The goal was reached and pledges are closed. Thank you to everyone who backed it.',
  'crowdfunding.pub.closed.SETTLED':
    'This campaign is finished. The goal was reached and the reward was delivered.',
  'crowdfunding.pub.closed.FAILED': 'The goal was not reached. Every pledge is being refunded.',
  'crowdfunding.pub.closed.REFUNDED': 'The goal was not reached. Every pledge was refunded.',
  'crowdfunding.pub.closed.CANCELLED':
    'The seller cancelled this campaign before any pledge. Nobody was charged.',
  'crowdfunding.pub.closed.deadline': 'The deadline has passed, so pledges are closed.',
  'crowdfunding.pub.closed.unknown': 'This campaign is not taking pledges.',
  'crowdfunding.pub.notFound':
    'We could not find this campaign. Check the address, or ask the seller to send it again.',
  'crowdfunding.pub.error.generic':
    'We could not load this campaign. Nothing was charged. Try again.',
  'crowdfunding.pub.error.offline':
    'No internet. Nothing was charged. Try again when you are online.',

  // Pledge sheet and payment hand-off
  'crowdfunding.pledge.title': 'Your pledge',
  'crowdfunding.pledge.summary': 'You are backing',
  'crowdfunding.pledge.field.amount': 'Amount',
  'crowdfunding.pledge.field.amount.hint': 'In euros, for example 40 or 40.50.',
  'crowdfunding.pledge.field.units': 'Number of rewards',
  'crowdfunding.pledge.field.units.hint': 'How many of the reward you would like, from 1 to 99.',
  'crowdfunding.pledge.field.email': 'Email',
  'crowdfunding.pledge.field.email.hint': 'We send your pledge link here.',
  'crowdfunding.pledge.field.name': 'Full name',
  'crowdfunding.pledge.total': 'You pledge',
  'crowdfunding.pledge.held':
    'Your money is held by our partner bank until delivery is approved. If the goal is missed, you are refunded in full.',
  'crowdfunding.pledge.terms':
    'I agree that my pledge is held until delivery is approved, and refunded if the goal is missed',
  'crowdfunding.pledge.action': 'Pledge {amount}',
  'crowdfunding.pledge.action.empty': 'Pledge',
  'crowdfunding.pledge.error.amountInvalid': 'Enter an amount like 40 or 40.50.',
  'crowdfunding.pledge.error.amountZero': 'The amount must be more than zero.',
  'crowdfunding.pledge.error.unitsInvalid': 'Enter a number from 1 to 99.',
  'crowdfunding.pledge.error.emailRequired': 'Enter your email.',
  'crowdfunding.pledge.error.emailInvalid': 'Enter an email like name@example.com.',
  'crowdfunding.pledge.error.nameRequired': 'Enter your name.',
  'crowdfunding.pledge.error.termsRequired': 'Tick the box to continue.',
  'crowdfunding.pledge.error.notActive':
    'This campaign is no longer open for pledges. You were not charged.',
  'crowdfunding.pledge.error.deadline': 'The deadline has passed. You were not charged.',
  'crowdfunding.pledge.error.rule': 'Check the amount and try again. You were not charged.',
  'crowdfunding.pledge.error.generic':
    'We could not start your pledge. You were not charged. Try again.',
  'crowdfunding.pledge.error.offline':
    'No internet. You were not charged. Try again when you are online.',

  // Pledge status (where the partner page sends the backer back)
  'crowdfunding.pledgeStatus.title': 'Your pledge',
  'crowdfunding.pledgeStatus.loading': 'Checking your pledge…',
  'crowdfunding.pledgeStatus.noLink':
    'Open the link in your email to see your pledge. If you just paid, you are not charged twice.',
  'crowdfunding.pledgeStatus.AWAITING_PAYMENT.title': 'Waiting for the bank',
  'crowdfunding.pledgeStatus.AWAITING_PAYMENT.body':
    'We are waiting for the bank to confirm your payment. Do not pay again.',
  'crowdfunding.pledgeStatus.PLEDGED.title': 'Pledge received',
  'crowdfunding.pledgeStatus.PLEDGED.body':
    'Your {amount} is held by our partner bank. The seller is paid only after delivery is approved. If the goal is missed, you are refunded in full.',
  'crowdfunding.pledgeStatus.RELEASED.title': 'Delivery approved',
  'crowdfunding.pledgeStatus.RELEASED.body':
    'The campaign delivered its reward and your {amount} was paid to the seller.',
  'crowdfunding.pledgeStatus.REFUNDED.title': 'Refunded',
  'crowdfunding.pledgeStatus.REFUNDED.body': 'Your {amount} was refunded in full.',
  'crowdfunding.pledgeStatus.unknown.title': 'Pledge status',
  'crowdfunding.pledgeStatus.unknown.body':
    'We cannot show the status of this pledge yet. Your money is held while we check.',
  'crowdfunding.pledgeStatus.refundExpected':
    'The campaign did not reach its goal. Your {amount} is on its way back to you.',
  'crowdfunding.pledgeStatus.units': '{count} reward(s)',
  'crowdfunding.pledgeStatus.action.check': 'Check my pledge',
  'crowdfunding.pledgeStatus.action.campaign': 'Back to the campaign',
  'crowdfunding.pledgeStatus.error.link':
    'This pledge link is not valid. Use the link in your email.',
  'crowdfunding.pledgeStatus.error.notFound': 'We could not find this pledge.',
  'crowdfunding.pledgeStatus.error.generic':
    'We could not load your pledge. Your money is not affected. Try again.',
  'crowdfunding.pledgeStatus.error.offline':
    'No internet. Your money is not affected. Try again when you are online.',
};

export const crowdfundingFr: Record<keyof typeof crowdfundingEn, string> = {
  // Shared
  'crowdfunding.action.retry': 'Réessayer',
  'crowdfunding.action.back': 'Retour',
  'crowdfunding.error.offline':
    'Pas d’internet. Rien n’a été modifié. Réessayez une fois en ligne.',
  'crowdfunding.error.load': 'Nous n’avons pas pu charger ceci. Rien n’a été modifié. Réessayez.',
  'crowdfunding.error.action': 'Cela n’a pas fonctionné. Rien n’a été modifié. Réessayez.',
  'crowdfunding.error.notFound': 'Nous n’avons pas trouvé cette cagnotte.',
  'crowdfunding.error.notActive': 'Cette cagnotte n’accepte pas de participations.',
  'crowdfunding.error.hasPledges':
    'Quelqu’un a participé : cette cagnotte ne peut plus être annulée. Elle se termine à sa date limite.',
  'crowdfunding.error.conflict': 'La cagnotte a changé. Rechargez-la et réessayez.',
  'crowdfunding.error.deadlinePassed': 'La date limite est passée.',
  'crowdfunding.state.DRAFT': 'Brouillon',
  'crowdfunding.state.ACTIVE': 'Ouverte aux participations',
  'crowdfunding.state.FUNDED': 'Objectif atteint',
  'crowdfunding.state.SETTLED': 'Versée',
  'crowdfunding.state.FAILED': 'Objectif manqué',
  'crowdfunding.state.REFUNDED': 'Remboursée',
  'crowdfunding.state.CANCELLED': 'Annulée',
  'crowdfunding.state.unknown': 'Statut pas encore affiché',
  'crowdfunding.backers.none': 'Aucun contributeur pour l’instant',
  'crowdfunding.backers.one': '1 contributeur',
  'crowdfunding.backers.other': '{count} contributeurs',
  'crowdfunding.progress.label': 'Progression de la collecte',
  'crowdfunding.progress.raised': '{raised} collectés sur {goal}',
  'crowdfunding.progress.percent.none': 'Rien collecté pour l’instant',
  'crowdfunding.progress.percent': '{percent} pour cent de l’objectif',
  'crowdfunding.progress.percent.reached': 'Objectif atteint : {percent} pour cent de l’objectif',
  'crowdfunding.progress.days.other': 'Encore {days} jours',
  'crowdfunding.progress.days.one': 'Encore 1 jour',
  'crowdfunding.progress.days.today': 'Se termine aujourd’hui',
  'crowdfunding.progress.days.ended': 'Terminée le {date}',

  // Seller: campaign list
  'crowdfunding.list.title': 'Cagnottes',
  'crowdfunding.list.action.new': 'Nouvelle cagnotte',
  'crowdfunding.list.action.more': 'Afficher plus de cagnottes',
  'crowdfunding.list.loading': 'Chargement de vos cagnottes…',
  'crowdfunding.list.empty.title': 'Aucune cagnotte pour l’instant',
  'crowdfunding.list.empty.body':
    'Lancez une cagnotte pour réunir de l’argent autour d’un objectif. Si l’objectif n’est pas atteint, chaque contributeur est remboursé.',
  'crowdfunding.list.row.ends': 'Se termine le {date}',

  // Seller: create campaign
  'crowdfunding.create.title': 'Nouvelle cagnotte',
  'crowdfunding.create.intro':
    'Réunissez l’argent de contributeurs autour d’un objectif. Si vous l’atteignez avant la date limite, vous êtes payé après la livraison. Sinon, chaque contributeur est remboursé.',
  'crowdfunding.create.field.title': 'Titre de la cagnotte',
  'crowdfunding.create.field.story': 'Votre histoire',
  'crowdfunding.create.field.story.hint': 'À quoi servira l’argent, en quelques phrases.',
  'crowdfunding.create.field.goal': 'Objectif',
  'crowdfunding.create.field.goal.hint':
    'Le total dont vous avez besoin, en euros. Au moins {min}.',
  'crowdfunding.create.field.deadline': 'Date limite',
  'crowdfunding.create.field.deadline.hint':
    'Une date comme 2027-01-15. La collecte se termine à la fin de ce jour, heure de Tunis.',
  'crowdfunding.create.deadline.shortcuts': 'Date limite rapide',
  'crowdfunding.create.deadline.days': '{days} jours',
  'crowdfunding.create.field.reward': 'Ce que reçoit chaque contributeur',
  'crowdfunding.create.field.reward.hint':
    'Par exemple « Une écharpe tissée à la main ». Les contributeurs choisissent la quantité.',
  'crowdfunding.create.preview.goal': 'Objectif',
  'crowdfunding.create.preview.fee': 'Frais ({rate} %, au moins {min})',
  'crowdfunding.create.preview.youReceive': 'Vous recevez si l’objectif est atteint',
  'crowdfunding.create.cover.title': 'Photo de couverture (facultatif)',
  'crowdfunding.create.cover.note':
    'Votre photo est envoyée et conservée en sécurité. Les pages de cagnotte n’affichent pas encore les photos de couverture.',
  'crowdfunding.create.cover.pick': 'Choisir une photo',
  'crowdfunding.create.cover.retake': 'Choisir une autre photo',
  'crowdfunding.create.cover.remove': 'Retirer la photo',
  'crowdfunding.create.action.create': 'Créer la cagnotte',
  'crowdfunding.create.error.titleRequired': 'Saisissez un titre.',
  'crowdfunding.create.error.titleTooLong': 'Utilisez {max} caractères au maximum.',
  'crowdfunding.create.error.storyTooLong': 'Utilisez {max} caractères au maximum.',
  'crowdfunding.create.error.goalInvalid': 'Saisissez un montant comme 500 ou 500,50.',
  'crowdfunding.create.error.goalTooLow': 'L’objectif doit être d’au moins {min}.',
  'crowdfunding.create.error.deadlineInvalid': 'Saisissez une date comme 2027-01-15.',
  'crowdfunding.create.error.deadlinePast': 'Choisissez une date après aujourd’hui.',
  'crowdfunding.create.error.rewardRequired': 'Décrivez ce que reçoit chaque contributeur.',
  'crowdfunding.create.error.rewardTooLong': 'Utilisez {max} caractères au maximum.',
  'crowdfunding.create.error.validation': 'Vérifiez les champs et réessayez.',
  'crowdfunding.create.error.offline':
    'Pas d’internet. Votre cagnotte n’a pas été créée. Réessayez une fois en ligne.',
  'crowdfunding.create.error.generic':
    'Nous n’avons pas pu créer la cagnotte. Rien n’a été débité. Réessayez.',

  // Seller: campaign detail
  'crowdfunding.detail.back': 'Retour aux cagnottes',
  'crowdfunding.detail.loading': 'Chargement de la cagnotte…',
  'crowdfunding.detail.story': 'Histoire',
  'crowdfunding.detail.reward': 'Contrepartie',
  'crowdfunding.detail.deadline': 'Date limite',
  'crowdfunding.detail.state.DRAFT':
    'Pas encore ouverte. Personne ne peut participer tant que vous ne l’ouvrez pas.',
  'crowdfunding.detail.state.ACTIVE': 'Ouverte aux participations jusqu’au {date}.',
  'crowdfunding.detail.state.FUNDED':
    'L’objectif est atteint. Livrez les contreparties, puis déclarez la livraison. Vous êtes payé après son approbation par Wassla.',
  'crowdfunding.detail.state.SETTLED': 'La livraison a été approuvée et l’argent vous a été versé.',
  'crowdfunding.detail.state.FAILED':
    'L’objectif n’a pas été atteint. Chaque contributeur est en cours de remboursement.',
  'crowdfunding.detail.state.REFUNDED':
    'L’objectif n’a pas été atteint. Chaque contributeur a été remboursé.',
  'crowdfunding.detail.state.CANCELLED': 'Cette cagnotte a été annulée. Personne n’a été débité.',
  'crowdfunding.detail.share.title': 'Lien à partager',
  'crowdfunding.detail.share.hint':
    'Les contributeurs ouvrent cette page et participent. Aucun compte n’est nécessaire.',
  'crowdfunding.detail.share.draft':
    'Ouvrez la cagnotte aux participations avant de partager le lien.',
  'crowdfunding.detail.share.action': 'Partager le lien',
  'crowdfunding.detail.action.publish': 'Ouvrir aux participations',
  'crowdfunding.detail.action.contract': 'Voir les conditions',
  'crowdfunding.detail.action.cancel': 'Annuler la cagnotte',
  'crowdfunding.detail.cancel.locked': 'Vous ne pouvez annuler qu’avant la première participation.',
  'crowdfunding.detail.cancel.title': 'Annuler « {title} » ?',
  'crowdfunding.detail.cancel.body':
    'Personne n’a encore participé : personne n’est débité ni remboursé. Les contributeurs ne pourront plus participer. Cette action est définitive.',
  'crowdfunding.detail.cancel.confirm': 'Annuler « {title} »',
  'crowdfunding.detail.cancel.keep': 'Garder la cagnotte',
  'crowdfunding.detail.delivery.title': 'Déclarer la livraison',
  'crowdfunding.detail.delivery.intro':
    'Dites à Wassla que les contreparties ont été livrées. Cela ne déclenche pas le paiement : Wassla approuve d’abord la livraison.',
  'crowdfunding.detail.delivery.field.note': 'Ce qui a été livré, et comment',
  'crowdfunding.detail.delivery.field.tracking': 'Numéro de suivi (facultatif)',
  'crowdfunding.detail.delivery.action': 'Déclarer la livraison',
  'crowdfunding.detail.delivery.error.noteRequired': 'Indiquez ce qui a été livré et comment.',
  'crowdfunding.detail.delivery.error.noteTooLong': 'Utilisez {max} caractères au maximum.',
  'crowdfunding.detail.delivery.error.trackingTooLong': 'Utilisez {max} caractères au maximum.',
  'crowdfunding.detail.delivery.done.title': 'Livraison déclarée',
  'crowdfunding.detail.delivery.done.body':
    'Wassla vérifie maintenant la livraison. Vous êtes payé après son approbation.',

  // Seller: campaign terms (contract view)
  'crowdfunding.contract.title': 'Conditions de la cagnotte',
  'crowdfunding.contract.back': 'Retour à la cagnotte',
  'crowdfunding.contract.loading': 'Chargement des conditions…',
  'crowdfunding.contract.intro':
    'Ce sont les règles de toutes les cagnottes. Les participations sont conservées par notre banque partenaire jusqu’à la fin de la cagnotte.',
  'crowdfunding.contract.honest':
    'Cette page affiche les conditions enregistrées pour cette cagnotte. Elle ne communique pas avec un contrat intelligent : le contrat blockchain créé par Wassla est un prototype, non audité et non relié à l’application ni aux paiements.',
  'crowdfunding.contract.rules.title': 'Les règles',
  'crowdfunding.contract.rule.held':
    '1. Les participations sont conservées. Tant que la cagnotte est ouverte, personne ne peut les dépenser.',
  'crowdfunding.contract.rule.deadline':
    '2. À la date limite, si les participations atteignent l’objectif, la cagnotte est financée. Sinon, chaque participation est remboursée en totalité.',
  'crowdfunding.contract.rule.delivery':
    '3. Une fois l’objectif atteint, vous livrez les contreparties et déclarez la livraison. Wassla approuve la livraison, puis l’argent est versé.',
  'crowdfunding.contract.rule.fee':
    '4. Wassla garde des frais de {rate} % du total collecté, au moins {min}. Vous recevez le reste.',
  'crowdfunding.contract.rule.cancel':
    '5. Vous ne pouvez annuler qu’avant la première participation.',
  'crowdfunding.contract.states.title': 'Ce que signifie chaque état',
  'crowdfunding.contract.states.DRAFT':
    'Brouillon : enregistrée, pas ouverte. Personne ne peut encore participer.',
  'crowdfunding.contract.states.ACTIVE':
    'Active : ouverte aux participations jusqu’à la date limite.',
  'crowdfunding.contract.states.FUNDED':
    'Financée : l’objectif est atteint. En attente de l’approbation de la livraison.',
  'crowdfunding.contract.states.SETTLED': 'Soldée : livraison approuvée et argent versé.',
  'crowdfunding.contract.states.FAILED':
    'Échouée : la date limite est passée sous l’objectif. Chaque participation est remboursée.',
  'crowdfunding.contract.states.REFUNDED':
    'Remboursée : les participations d’une cagnotte échouée ont été rendues.',
  'crowdfunding.contract.states.CANCELLED':
    'Annulée : arrêtée avant toute participation. Personne n’a été débité.',
  'crowdfunding.contract.current.title': 'Cette cagnotte maintenant',
  'crowdfunding.contract.row.goal': 'Objectif',
  'crowdfunding.contract.row.funded': 'Collecté',
  'crowdfunding.contract.row.fee': 'Frais ({rate} %)',
  'crowdfunding.contract.row.net': 'Vous recevez',
  'crowdfunding.contract.row.deadline': 'Date limite',
  'crowdfunding.contract.row.version': 'Version des conditions',
  'crowdfunding.contract.row.hash': 'Empreinte des conditions',
  'crowdfunding.contract.parties.title': 'Qui est concerné',
  'crowdfunding.contract.party.CREATOR': 'Vendeur',
  'crowdfunding.contract.party.PLATFORM': 'Wassla',
  'crowdfunding.contract.party.BACKER': 'Contributeur',
  'crowdfunding.contract.milestone.title': 'Livraison des contreparties',
  'crowdfunding.contract.milestone.PENDING': 'En attente de l’approbation de la livraison',
  'crowdfunding.contract.milestone.APPROVED': 'Approuvée',
  'crowdfunding.contract.milestone.RELEASED': 'Versée',
  'crowdfunding.contract.history.title': 'Historique',
  'crowdfunding.contract.event.created': 'Conditions créées',
  'crowdfunding.contract.event.activated': 'Ouverte aux participations',
  'crowdfunding.contract.event.pledged': 'Participation reçue',
  'crowdfunding.contract.event.funded': 'Objectif atteint',
  'crowdfunding.contract.event.failed': 'Objectif manqué',
  'crowdfunding.contract.event.deliveryDeclared': 'Livraison déclarée',
  'crowdfunding.contract.event.deliveryApproved': 'Livraison approuvée',
  'crowdfunding.contract.event.settled': 'Argent versé',
  'crowdfunding.contract.event.refunded': 'Participations remboursées',
  'crowdfunding.contract.event.cancelled': 'Cagnotte annulée',
  'crowdfunding.contract.event.unknown': 'Mise à jour enregistrée',
  'crowdfunding.contract.actor.CREATOR': 'Vendeur',
  'crowdfunding.contract.actor.BACKER': 'Contributeur',
  'crowdfunding.contract.actor.PLATFORM': 'Wassla',
  'crowdfunding.contract.actor.SYSTEM': 'Système',

  // Public campaign page
  'crowdfunding.pub.by': 'Par {name}',
  'crowdfunding.pub.story': 'Ce que finance cette cagnotte',
  'crowdfunding.pub.reward': 'Votre contrepartie',
  'crowdfunding.pub.protect.title': 'Comment votre participation est protégée',
  'crowdfunding.pub.protect.hold': '1. Vous participez. La banque conserve votre argent.',
  'crowdfunding.pub.protect.goal':
    '2. Si l’objectif est atteint avant la date limite, le vendeur livre votre contrepartie.',
  'crowdfunding.pub.protect.paid':
    '3. Le vendeur n’est payé qu’après l’approbation de la livraison.',
  'crowdfunding.pub.protect.refund':
    '4. Si l’objectif n’est pas atteint, vous êtes remboursé en totalité.',
  'crowdfunding.pub.action.pledge': 'Participer à cette cagnotte',
  'crowdfunding.pub.closed.title': 'Les participations sont closes',
  'crowdfunding.pub.closed.DRAFT':
    'Cette cagnotte n’est pas encore ouverte. Personne ne peut participer. Rien n’a été débité.',
  'crowdfunding.pub.closed.FUNDED':
    'L’objectif est atteint et les participations sont closes. Merci à toutes celles et ceux qui l’ont soutenue.',
  'crowdfunding.pub.closed.SETTLED':
    'Cette cagnotte est terminée. L’objectif a été atteint et la contrepartie livrée.',
  'crowdfunding.pub.closed.FAILED':
    'L’objectif n’a pas été atteint. Chaque participation est en cours de remboursement.',
  'crowdfunding.pub.closed.REFUNDED':
    'L’objectif n’a pas été atteint. Chaque participation a été remboursée.',
  'crowdfunding.pub.closed.CANCELLED':
    'Le vendeur a annulé cette cagnotte avant toute participation. Personne n’a été débité.',
  'crowdfunding.pub.closed.deadline': 'La date limite est passée : les participations sont closes.',
  'crowdfunding.pub.closed.unknown': 'Cette cagnotte n’accepte pas de participations.',
  'crowdfunding.pub.notFound':
    'Nous n’avons pas trouvé cette cagnotte. Vérifiez l’adresse ou demandez au vendeur de vous la renvoyer.',
  'crowdfunding.pub.error.generic':
    'Nous n’avons pas pu charger cette cagnotte. Rien n’a été débité. Réessayez.',
  'crowdfunding.pub.error.offline':
    'Pas d’internet. Rien n’a été débité. Réessayez une fois en ligne.',

  // Pledge sheet and payment hand-off
  'crowdfunding.pledge.title': 'Votre participation',
  'crowdfunding.pledge.summary': 'Vous soutenez',
  'crowdfunding.pledge.field.amount': 'Montant',
  'crowdfunding.pledge.field.amount.hint': 'En euros, par exemple 40 ou 40,50.',
  'crowdfunding.pledge.field.units': 'Nombre de contreparties',
  'crowdfunding.pledge.field.units.hint': 'Combien de contreparties vous souhaitez, de 1 à 99.',
  'crowdfunding.pledge.field.email': 'E-mail',
  'crowdfunding.pledge.field.email.hint': 'Nous vous envoyons ici le lien de votre participation.',
  'crowdfunding.pledge.field.name': 'Nom complet',
  'crowdfunding.pledge.total': 'Vous participez à hauteur de',
  'crowdfunding.pledge.held':
    'Votre argent est conservé par notre banque partenaire jusqu’à l’approbation de la livraison. Si l’objectif n’est pas atteint, vous êtes remboursé en totalité.',
  'crowdfunding.pledge.terms':
    'J’accepte que ma participation soit conservée jusqu’à l’approbation de la livraison, et remboursée si l’objectif n’est pas atteint',
  'crowdfunding.pledge.action': 'Participer pour {amount}',
  'crowdfunding.pledge.action.empty': 'Participer',
  'crowdfunding.pledge.error.amountInvalid': 'Saisissez un montant comme 40 ou 40,50.',
  'crowdfunding.pledge.error.amountZero': 'Le montant doit être supérieur à zéro.',
  'crowdfunding.pledge.error.unitsInvalid': 'Saisissez un nombre de 1 à 99.',
  'crowdfunding.pledge.error.emailRequired': 'Saisissez votre e-mail.',
  'crowdfunding.pledge.error.emailInvalid': 'Saisissez un e-mail comme nom@exemple.com.',
  'crowdfunding.pledge.error.nameRequired': 'Saisissez votre nom.',
  'crowdfunding.pledge.error.termsRequired': 'Cochez la case pour continuer.',
  'crowdfunding.pledge.error.notActive':
    'Cette cagnotte n’accepte plus de participations. Vous n’avez pas été débité.',
  'crowdfunding.pledge.error.deadline': 'La date limite est passée. Vous n’avez pas été débité.',
  'crowdfunding.pledge.error.rule': 'Vérifiez le montant et réessayez. Vous n’avez pas été débité.',
  'crowdfunding.pledge.error.generic':
    'Nous n’avons pas pu démarrer votre participation. Vous n’avez pas été débité. Réessayez.',
  'crowdfunding.pledge.error.offline':
    'Pas d’internet. Vous n’avez pas été débité. Réessayez une fois en ligne.',

  // Pledge status
  'crowdfunding.pledgeStatus.title': 'Votre participation',
  'crowdfunding.pledgeStatus.loading': 'Vérification de votre participation…',
  'crowdfunding.pledgeStatus.noLink':
    'Ouvrez le lien reçu par e-mail pour voir votre participation. Si vous venez de payer, vous ne serez pas débité deux fois.',
  'crowdfunding.pledgeStatus.AWAITING_PAYMENT.title': 'En attente de la banque',
  'crowdfunding.pledgeStatus.AWAITING_PAYMENT.body':
    'Nous attendons que la banque confirme votre paiement. Ne payez pas une deuxième fois.',
  'crowdfunding.pledgeStatus.PLEDGED.title': 'Participation reçue',
  'crowdfunding.pledgeStatus.PLEDGED.body':
    'Vos {amount} sont conservés par notre banque partenaire. Le vendeur n’est payé qu’après l’approbation de la livraison. Si l’objectif n’est pas atteint, vous êtes remboursé en totalité.',
  'crowdfunding.pledgeStatus.RELEASED.title': 'Livraison approuvée',
  'crowdfunding.pledgeStatus.RELEASED.body':
    'La cagnotte a livré sa contrepartie et vos {amount} ont été payés au vendeur.',
  'crowdfunding.pledgeStatus.REFUNDED.title': 'Remboursée',
  'crowdfunding.pledgeStatus.REFUNDED.body': 'Vos {amount} ont été remboursés en totalité.',
  'crowdfunding.pledgeStatus.unknown.title': 'État de la participation',
  'crowdfunding.pledgeStatus.unknown.body':
    'Nous ne pouvons pas encore afficher l’état de cette participation. Votre argent reste conservé pendant la vérification.',
  'crowdfunding.pledgeStatus.refundExpected':
    'La cagnotte n’a pas atteint son objectif. Vos {amount} sont en route vers vous.',
  'crowdfunding.pledgeStatus.units': '{count} contrepartie(s)',
  'crowdfunding.pledgeStatus.action.check': 'Vérifier ma participation',
  'crowdfunding.pledgeStatus.action.campaign': 'Retour à la cagnotte',
  'crowdfunding.pledgeStatus.error.link':
    'Ce lien de participation n’est pas valide. Utilisez le lien reçu par e-mail.',
  'crowdfunding.pledgeStatus.error.notFound': 'Nous n’avons pas trouvé cette participation.',
  'crowdfunding.pledgeStatus.error.generic':
    'Nous n’avons pas pu charger votre participation. Votre argent n’est pas touché. Réessayez.',
  'crowdfunding.pledgeStatus.error.offline':
    'Pas d’internet. Votre argent n’est pas touché. Réessayez une fois en ligne.',
};

/** [CONFIRM] every string below needs native review. */
export const crowdfundingArTN: Record<keyof typeof crowdfundingEn, string> = {
  // Shared
  'crowdfunding.action.retry': 'عاود جرّب',
  'crowdfunding.action.back': 'ارجع',
  'crowdfunding.error.offline': 'ما فماش إنترنت. ما تبدّل شي. عاود وين ترجع أونلاين.',
  'crowdfunding.error.load': 'ما قدرناش نحمّلو هذا. ما تبدّل شي. عاود جرّب.',
  'crowdfunding.error.action': 'ما خدمش. ما تبدّل شي. عاود جرّب.',
  'crowdfunding.error.notFound': 'ما لقيناش الحملة هذي.',
  'crowdfunding.error.notActive': 'الحملة هذي موش مفتوحة للمساهمات.',
  'crowdfunding.error.hasPledges': 'فما كان ساهم، يعني الحملة ما عادش تتلغى. تكمّل وقت آخر أجل.',
  'crowdfunding.error.conflict': 'الحملة تبدّلت. حمّلها من جديد وعاود جرّب.',
  'crowdfunding.error.deadlinePassed': 'آخر أجل فات.',
  'crowdfunding.state.DRAFT': 'مسودة',
  'crowdfunding.state.ACTIVE': 'مفتوحة للمساهمات',
  'crowdfunding.state.FUNDED': 'الهدف تحقّق',
  'crowdfunding.state.SETTLED': 'الفلوس تخلّصت',
  'crowdfunding.state.FAILED': 'الهدف ما تحقّقش',
  'crowdfunding.state.REFUNDED': 'رجعت الفلوس',
  'crowdfunding.state.CANCELLED': 'ملغية',
  'crowdfunding.state.unknown': 'الحالة ما ظهرتش مازال',
  'crowdfunding.backers.none': 'مازال ما فماش داعمين',
  'crowdfunding.backers.one': 'داعم واحد',
  'crowdfunding.backers.other': '{count} داعمين',
  'crowdfunding.progress.label': 'تقدّم الجمع',
  'crowdfunding.progress.raised': 'تجمّع {raised} من {goal}',
  'crowdfunding.progress.percent.none': 'مازال ما تجمّع شي',
  'crowdfunding.progress.percent': '{percent} بالمية من الهدف',
  'crowdfunding.progress.percent.reached': 'الهدف تحقّق: {percent} بالمية من الهدف',
  'crowdfunding.progress.days.other': 'بقاو {days} أيام',
  'crowdfunding.progress.days.one': 'بقى نهار واحد',
  'crowdfunding.progress.days.today': 'تنتهي اليوم',
  'crowdfunding.progress.days.ended': 'انتهت في {date}',

  // Seller: campaign list
  'crowdfunding.list.title': 'الحملات',
  'crowdfunding.list.action.new': 'حملة جديدة',
  'crowdfunding.list.action.more': 'أظهر حملات أخرى',
  'crowdfunding.list.loading': 'نحمّلو في الحملات متاعك…',
  'crowdfunding.list.empty.title': 'مازال ما عندكش حملات',
  'crowdfunding.list.empty.body':
    'ابدا حملة باش تجمع فلوس لهدف. إذا الهدف ما تحقّقش، كل داعم ترجعلو فلوسو.',
  'crowdfunding.list.row.ends': 'تنتهي في {date}',

  // Seller: create campaign
  'crowdfunding.create.title': 'حملة جديدة',
  'crowdfunding.create.intro':
    'اجمع فلوس من الداعمين لهدف. إذا تحقّق قبل آخر أجل، تتخلّص بعد التوصيل. إذا لا، كل داعم ترجعلو فلوسو.',
  'crowdfunding.create.field.title': 'عنوان الحملة',
  'crowdfunding.create.field.story': 'حكايتك',
  'crowdfunding.create.field.story.hint': 'الفلوس باش تتصرّف في شنوّة، في جمل قليلة.',
  'crowdfunding.create.field.goal': 'الهدف',
  'crowdfunding.create.field.goal.hint': 'المبلغ الجملي اللي تحتاجو، بالأورو. على الأقل {min}.',
  'crowdfunding.create.field.deadline': 'آخر أجل',
  'crowdfunding.create.field.deadline.hint':
    'تاريخ كيما 2027-01-15. الجمع يتسكّر في آخر النهار هذاك، بتوقيت تونس.',
  'crowdfunding.create.deadline.shortcuts': 'آخر أجل سريع',
  'crowdfunding.create.deadline.days': '{days} يوم',
  'crowdfunding.create.field.reward': 'شنوّة ياخذ كل داعم',
  'crowdfunding.create.field.reward.hint': 'مثلا «شاشية منسوجة باليد». الداعمين يختارو شحال.',
  'crowdfunding.create.preview.goal': 'الهدف',
  'crowdfunding.create.preview.fee': 'العمولة ({rate}%، على الأقل {min})',
  'crowdfunding.create.preview.youReceive': 'تستلم إذا الهدف تحقّق',
  'crowdfunding.create.cover.title': 'صورة الغلاف (اختياري)',
  'crowdfunding.create.cover.note':
    'الصورة متاعك تبعثت وهي محفوظة. صفحات الحملات ما تعرضش صور الغلاف مازال.',
  'crowdfunding.create.cover.pick': 'اختار صورة',
  'crowdfunding.create.cover.retake': 'اختار صورة أخرى',
  'crowdfunding.create.cover.remove': 'امسح الصورة',
  'crowdfunding.create.action.create': 'أنشئ الحملة',
  'crowdfunding.create.error.titleRequired': 'اكتب عنوان.',
  'crowdfunding.create.error.titleTooLong': 'استعمل {max} حرف على الأكثر.',
  'crowdfunding.create.error.storyTooLong': 'استعمل {max} حرف على الأكثر.',
  'crowdfunding.create.error.goalInvalid': 'اكتب مبلغ كيما 500 ولا 500.50.',
  'crowdfunding.create.error.goalTooLow': 'الهدف لازم يكون على الأقل {min}.',
  'crowdfunding.create.error.deadlineInvalid': 'اكتب تاريخ كيما 2027-01-15.',
  'crowdfunding.create.error.deadlinePast': 'اختار تاريخ بعد اليوم.',
  'crowdfunding.create.error.rewardRequired': 'اوصف شنوّة ياخذ كل داعم.',
  'crowdfunding.create.error.rewardTooLong': 'استعمل {max} حرف على الأكثر.',
  'crowdfunding.create.error.validation': 'ثبّت في الخانات وعاود جرّب.',
  'crowdfunding.create.error.offline': 'ما فماش إنترنت. الحملة ما تعمّلتش. عاود وين ترجع أونلاين.',
  'crowdfunding.create.error.generic': 'ما قدرناش نعملو الحملة. ما تخصم شي. عاود جرّب.',

  // Seller: campaign detail
  'crowdfunding.detail.back': 'ارجع للحملات',
  'crowdfunding.detail.loading': 'نحمّلو في الحملة…',
  'crowdfunding.detail.story': 'الحكاية',
  'crowdfunding.detail.reward': 'الهدية',
  'crowdfunding.detail.deadline': 'آخر أجل',
  'crowdfunding.detail.state.DRAFT': 'مازالت ما تحلّتش. حتى واحد ما يجّم يساهم حتى تحلّها.',
  'crowdfunding.detail.state.ACTIVE': 'مفتوحة للمساهمات حتى {date}.',
  'crowdfunding.detail.state.FUNDED':
    'الهدف تحقّق. وصّل الهدايا، وبعد صرّح بالتوصيل. تتخلّص بعد ما وصلة توافق عليه.',
  'crowdfunding.detail.state.SETTLED': 'التوصيل تقبّل والفلوس تبعثتلك.',
  'crowdfunding.detail.state.FAILED': 'الهدف ما تحقّقش. نرجعو الفلوس لكل داعم.',
  'crowdfunding.detail.state.REFUNDED': 'الهدف ما تحقّقش. الفلوس رجعت لكل داعم.',
  'crowdfunding.detail.state.CANCELLED': 'الحملة هذي تلغات. ما تخصم حتى واحد.',
  'crowdfunding.detail.share.title': 'رابط المشاركة',
  'crowdfunding.detail.share.hint': 'الداعمين يحلّو الصفحة هذي ويساهمو. ما يحتاجوش حساب.',
  'crowdfunding.detail.share.draft': 'حلّ الحملة للمساهمات قبل ما تشارك الرابط.',
  'crowdfunding.detail.share.action': 'شارك الرابط',
  'crowdfunding.detail.action.publish': 'حلّ للمساهمات',
  'crowdfunding.detail.action.contract': 'شوف شروط الحملة',
  'crowdfunding.detail.action.cancel': 'الغي الحملة',
  'crowdfunding.detail.cancel.locked': 'تنجّم تلغي برك قبل أول مساهمة.',
  'crowdfunding.detail.cancel.title': 'تلغي «{title}»؟',
  'crowdfunding.detail.cancel.body':
    'حتى واحد ما ساهم مازال، يعني ما تخصم وما ترجّع شي لحتى واحد. الداعمين ما عادش يجّمو يساهمو. ما تنجّمش ترجّعها.',
  'crowdfunding.detail.cancel.confirm': 'الغي «{title}»',
  'crowdfunding.detail.cancel.keep': 'خلّي الحملة',
  'crowdfunding.detail.delivery.title': 'صرّح بالتوصيل',
  'crowdfunding.detail.delivery.intro':
    'قول لوصلة إنّو الهدايا توصّلت. هذا ما يخلّصكش توّا: وصلة توافق على التوصيل الأول.',
  'crowdfunding.detail.delivery.field.note': 'شنوّة توصّل، وكيفاش',
  'crowdfunding.detail.delivery.field.tracking': 'رقم التتبع (اختياري)',
  'crowdfunding.detail.delivery.action': 'صرّح بالتوصيل',
  'crowdfunding.detail.delivery.error.noteRequired': 'قول شنوّة توصّل وكيفاش.',
  'crowdfunding.detail.delivery.error.noteTooLong': 'استعمل {max} حرف على الأكثر.',
  'crowdfunding.detail.delivery.error.trackingTooLong': 'استعمل {max} حرف على الأكثر.',
  'crowdfunding.detail.delivery.done.title': 'التوصيل تصرّح بيه',
  'crowdfunding.detail.delivery.done.body': 'وصلة توّا تثبّت في التوصيل. تتخلّص بعد ما يتقبّل.',

  // Seller: campaign terms (contract view)
  'crowdfunding.contract.title': 'شروط الحملة',
  'crowdfunding.contract.back': 'ارجع للحملة',
  'crowdfunding.contract.loading': 'نحمّلو في الشروط…',
  'crowdfunding.contract.intro':
    'هذي القوانين اللي تمشي عليها كل الحملات. المساهمات محفوظة عند البنك الشريك حتى تنتهي الحملة.',
  'crowdfunding.contract.honest':
    'الصفحة هذي تعرض الشروط المسجّلة للحملة هذي. موش تتكلّم مع عقد ذكي: العقد على البلوكشاين اللي عملتو وصلة هو نموذج تجريبي، موش متدقّق وموش مربوط بالتطبيق ولا بالدفع.',
  'crowdfunding.contract.rules.title': 'القوانين',
  'crowdfunding.contract.rule.held':
    '1. المساهمات محفوظة. وقت الحملة مفتوحة، حتى واحد ما يجّم يصرفها.',
  'crowdfunding.contract.rule.deadline':
    '2. في آخر أجل، إذا المساهمات وصلت للهدف، الحملة تتموّل. إذا لا، كل مساهمة ترجع كاملة.',
  'crowdfunding.contract.rule.delivery':
    '3. بعد ما يتحقّق الهدف، توصّل الهدايا وتصرّح بالتوصيل. وصلة توافق على التوصيل، وبعد الفلوس تتبعث.',
  'crowdfunding.contract.rule.fee':
    '4. وصلة تاخذ عمولة {rate}% من المجموع المتجمّع، على الأقل {min}. إنت تستلم الباقي.',
  'crowdfunding.contract.rule.cancel': '5. تنجّم تلغي برك قبل أول مساهمة.',
  'crowdfunding.contract.states.title': 'شنوّة معنى كل حالة',
  'crowdfunding.contract.states.DRAFT': 'مسودة: محفوظة وموش مفتوحة. حتى واحد ما يجّم يساهم مازال.',
  'crowdfunding.contract.states.ACTIVE': 'نشطة: مفتوحة للمساهمات حتى آخر أجل.',
  'crowdfunding.contract.states.FUNDED': 'ممولة: الهدف تحقّق. نستناو موافقة على التوصيل.',
  'crowdfunding.contract.states.SETTLED': 'مسوّاة: التوصيل تقبّل والفلوس تبعثت.',
  'crowdfunding.contract.states.FAILED': 'فاشلة: آخر أجل فات والمبلغ أقل من الهدف. كل مساهمة ترجع.',
  'crowdfunding.contract.states.REFUNDED': 'مرجّعة: مساهمات حملة فاشلة رجعت لأصحابها.',
  'crowdfunding.contract.states.CANCELLED': 'ملغية: وقفت قبل أي مساهمة. ما تخصم حتى واحد.',
  'crowdfunding.contract.current.title': 'الحملة هذي توّا',
  'crowdfunding.contract.row.goal': 'الهدف',
  'crowdfunding.contract.row.funded': 'المتجمّع',
  'crowdfunding.contract.row.fee': 'العمولة ({rate}%)',
  'crowdfunding.contract.row.net': 'تستلم',
  'crowdfunding.contract.row.deadline': 'آخر أجل',
  'crowdfunding.contract.row.version': 'نسخة الشروط',
  'crowdfunding.contract.row.hash': 'بصمة الشروط',
  'crowdfunding.contract.parties.title': 'شكون معني',
  'crowdfunding.contract.party.CREATOR': 'البايع',
  'crowdfunding.contract.party.PLATFORM': 'وصلة',
  'crowdfunding.contract.party.BACKER': 'داعم',
  'crowdfunding.contract.milestone.title': 'توصيل الهدايا',
  'crowdfunding.contract.milestone.PENDING': 'نستناو موافقة على التوصيل',
  'crowdfunding.contract.milestone.APPROVED': 'متقبّل',
  'crowdfunding.contract.milestone.RELEASED': 'الفلوس تبعثت',
  'crowdfunding.contract.history.title': 'التاريخ',
  'crowdfunding.contract.event.created': 'الشروط تعمّلت',
  'crowdfunding.contract.event.activated': 'تحلّت للمساهمات',
  'crowdfunding.contract.event.pledged': 'مساهمة وصلت',
  'crowdfunding.contract.event.funded': 'الهدف تحقّق',
  'crowdfunding.contract.event.failed': 'الهدف ما تحقّقش',
  'crowdfunding.contract.event.deliveryDeclared': 'التوصيل تصرّح بيه',
  'crowdfunding.contract.event.deliveryApproved': 'التوصيل تقبّل',
  'crowdfunding.contract.event.settled': 'الفلوس تبعثت',
  'crowdfunding.contract.event.refunded': 'المساهمات رجعت',
  'crowdfunding.contract.event.cancelled': 'الحملة تلغات',
  'crowdfunding.contract.event.unknown': 'تحديث مسجّل',
  'crowdfunding.contract.actor.CREATOR': 'البايع',
  'crowdfunding.contract.actor.BACKER': 'داعم',
  'crowdfunding.contract.actor.PLATFORM': 'وصلة',
  'crowdfunding.contract.actor.SYSTEM': 'النظام',

  // Public campaign page
  'crowdfunding.pub.by': 'من {name}',
  'crowdfunding.pub.story': 'على شنوّة الحملة هذي',
  'crowdfunding.pub.reward': 'الهدية متاعك',
  'crowdfunding.pub.protect.title': 'كيفاش المساهمة متاعك محميّة',
  'crowdfunding.pub.protect.hold': '1. تساهم. البنك يحفظ الفلوس متاعك.',
  'crowdfunding.pub.protect.goal': '2. إذا الهدف تحقّق قبل آخر أجل، البايع يوصّللك الهدية.',
  'crowdfunding.pub.protect.paid': '3. البايع يتخلّص برك بعد ما التوصيل يتقبّل.',
  'crowdfunding.pub.protect.refund': '4. إذا الهدف ما تحقّقش، ترجعلك الفلوس كاملة.',
  'crowdfunding.pub.action.pledge': 'ساهم في الحملة هذي',
  'crowdfunding.pub.closed.title': 'المساهمات مسكّرة',
  'crowdfunding.pub.closed.DRAFT': 'الحملة هذي مازالت ما تحلّتش. حتى واحد ما يجّم يساهم. ما تخصم شي.',
  'crowdfunding.pub.closed.FUNDED': 'الهدف تحقّق والمساهمات مسكّرة. شكرا لكل اللي دعمو.',
  'crowdfunding.pub.closed.SETTLED': 'الحملة هذي كملت. الهدف تحقّق والهدية توصّلت.',
  'crowdfunding.pub.closed.FAILED': 'الهدف ما تحقّقش. نرجعو الفلوس لكل مساهمة.',
  'crowdfunding.pub.closed.REFUNDED': 'الهدف ما تحقّقش. الفلوس رجعت لكل مساهمة.',
  'crowdfunding.pub.closed.CANCELLED': 'البايع لغى الحملة هذي قبل أي مساهمة. ما تخصم حتى واحد.',
  'crowdfunding.pub.closed.deadline': 'آخر أجل فات، يعني المساهمات مسكّرة.',
  'crowdfunding.pub.closed.unknown': 'الحملة هذي ما تقبلش مساهمات.',
  'crowdfunding.pub.notFound':
    'ما لقيناش الحملة هذي. ثبّت في العنوان ولا أطلب من البايع يعاود يبعثهالك.',
  'crowdfunding.pub.error.generic': 'ما قدرناش نحمّلو الحملة هذي. ما تخصم شي. عاود جرّب.',
  'crowdfunding.pub.error.offline': 'ما فماش إنترنت. ما تخصم شي. عاود وين ترجع أونلاين.',

  // Pledge sheet and payment hand-off
  'crowdfunding.pledge.title': 'المساهمة متاعك',
  'crowdfunding.pledge.summary': 'إنت تدعم',
  'crowdfunding.pledge.field.amount': 'المبلغ',
  'crowdfunding.pledge.field.amount.hint': 'بالأورو، مثلا 40 ولا 40.50.',
  'crowdfunding.pledge.field.units': 'عدد الهدايا',
  'crowdfunding.pledge.field.units.hint': 'شحال من هدية تحب، من 1 لـ 99.',
  'crowdfunding.pledge.field.email': 'الإيميل',
  'crowdfunding.pledge.field.email.hint': 'نبعثولك هنا رابط المساهمة.',
  'crowdfunding.pledge.field.name': 'الاسم الكامل',
  'crowdfunding.pledge.total': 'تساهم بـ',
  'crowdfunding.pledge.held':
    'الفلوس متاعك محفوظة عند البنك الشريك حتى التوصيل يتقبّل. إذا الهدف ما تحقّقش، ترجعلك كاملة.',
  'crowdfunding.pledge.terms':
    'نقبل إنّو المساهمة متاعي تتحفظ حتى التوصيل يتقبّل، وترجع إذا الهدف ما تحقّقش',
  'crowdfunding.pledge.action': 'ساهم بـ {amount}',
  'crowdfunding.pledge.action.empty': 'ساهم',
  'crowdfunding.pledge.error.amountInvalid': 'اكتب مبلغ كيما 40 ولا 40.50.',
  'crowdfunding.pledge.error.amountZero': 'المبلغ لازم يكون أكثر من صفر.',
  'crowdfunding.pledge.error.unitsInvalid': 'اكتب رقم من 1 لـ 99.',
  'crowdfunding.pledge.error.emailRequired': 'اكتب الإيميل متاعك.',
  'crowdfunding.pledge.error.emailInvalid': 'اكتب إيميل كيما name@example.com.',
  'crowdfunding.pledge.error.nameRequired': 'اكتب اسمك.',
  'crowdfunding.pledge.error.termsRequired': 'علّم على المربّع باش تكمّل.',
  'crowdfunding.pledge.error.notActive': 'الحملة هذي ما عادش تقبل مساهمات. ما تخصم شي.',
  'crowdfunding.pledge.error.deadline': 'آخر أجل فات. ما تخصم شي.',
  'crowdfunding.pledge.error.rule': 'ثبّت في المبلغ وعاود جرّب. ما تخصم شي.',
  'crowdfunding.pledge.error.generic': 'ما قدرناش نبداو المساهمة. ما تخصم شي. عاود جرّب.',
  'crowdfunding.pledge.error.offline': 'ما فماش إنترنت. ما تخصم شي. عاود وين ترجع أونلاين.',

  // Pledge status
  'crowdfunding.pledgeStatus.title': 'المساهمة متاعك',
  'crowdfunding.pledgeStatus.loading': 'نثبّتو في المساهمة متاعك…',
  'crowdfunding.pledgeStatus.noLink':
    'حلّ الرابط اللي وصلك في الإيميل باش تشوف المساهمة متاعك. إذا توّا خلّصت، ما تتخصمش جوج مرات.',
  'crowdfunding.pledgeStatus.AWAITING_PAYMENT.title': 'نستناو في البنك',
  'crowdfunding.pledgeStatus.AWAITING_PAYMENT.body':
    'نستناو البنك يأكّد الخلاص متاعك. ما تخلّصش مرة أخرى.',
  'crowdfunding.pledgeStatus.PLEDGED.title': 'المساهمة وصلت',
  'crowdfunding.pledgeStatus.PLEDGED.body':
    '{amount} متاعك محفوظين عند البنك الشريك. البايع يتخلّص برك بعد ما التوصيل يتقبّل. إذا الهدف ما تحقّقش، ترجعلك كاملة.',
  'crowdfunding.pledgeStatus.RELEASED.title': 'التوصيل تقبّل',
  'crowdfunding.pledgeStatus.RELEASED.body': 'الحملة وصّلت الهدية و{amount} متاعك تبعثو للبايع.',
  'crowdfunding.pledgeStatus.REFUNDED.title': 'رجعت الفلوس',
  'crowdfunding.pledgeStatus.REFUNDED.body': '{amount} متاعك رجعو كاملين.',
  'crowdfunding.pledgeStatus.unknown.title': 'حالة المساهمة',
  'crowdfunding.pledgeStatus.unknown.body':
    'ما نجّمو نعرضو حالة المساهمة هذي مازال. الفلوس متاعك تبقى محفوظة وقت ما نثبّتو.',
  'crowdfunding.pledgeStatus.refundExpected':
    'الحملة ما وصلتش لهدفها. {amount} متاعك في الطريق ليك.',
  'crowdfunding.pledgeStatus.units': '{count} هدية',
  'crowdfunding.pledgeStatus.action.check': 'ثبّت في المساهمة متاعي',
  'crowdfunding.pledgeStatus.action.campaign': 'ارجع للحملة',
  'crowdfunding.pledgeStatus.error.link':
    'رابط المساهمة هذا موش صالح. استعمل الرابط اللي وصلك في الإيميل.',
  'crowdfunding.pledgeStatus.error.notFound': 'ما لقيناش المساهمة هذي.',
  'crowdfunding.pledgeStatus.error.generic':
    'ما قدرناش نحمّلو المساهمة متاعك. الفلوس متاعك ما تأثّرتش. عاود جرّب.',
  'crowdfunding.pledgeStatus.error.offline':
    'ما فماش إنترنت. الفلوس متاعك ما تأثّرتش. عاود وين ترجع أونلاين.',
};
