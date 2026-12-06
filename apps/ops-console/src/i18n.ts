export const OPS_LOCALES = ['en', 'fr'] as const;
export type OpsLocale = (typeof OPS_LOCALES)[number];

export const OPS_TIME_ZONE = 'Africa/Tunis';

const FRENCH: Record<string, string> = {
  'Sales and payouts. No real money moves. Data in this environment is synthetic.':
    'Aucun argent réel ne circule. Les données de cet environnement sont synthétiques.',
  'No real money moves. Data in this environment is synthetic.':
    'Aucun argent réel ne circule. Les données de cet environnement sont synthétiques.',
  'Sign in': 'Connexion',
  'Sign out': 'Déconnexion',
  Overview: "Vue d'ensemble",
  Orders: 'Commandes',
  Disputes: 'Litiges',
  Verification: 'Vérification',
  Sellers: 'Vendeurs',
  'Help inbox': "Boîte d'aide",
  'Manual review': 'Revue manuelle',
  'Audit log': "Journal d'audit",
  'Roles and users': 'Rôles et utilisateurs',
  'Sandbox controls': 'Contrôles sandbox',
  'Work phone number': 'Numéro professionnel',
  'Send code': 'Envoyer le code',
  'SMS code': 'Code SMS',
  'Verify code': 'Vérifier le code',
  'Authenticator code': 'Code authenticateur',
  'Open the console': 'Ouvrir la console',
  'Step 1 of 3': 'Étape 1 sur 3',
  'Step 2 of 3': 'Étape 2 sur 3',
  'Step 3 of 3': 'Étape 3 sur 3',
  'Use another number': 'Utiliser un autre numéro',
  'Not authorised': 'Non autorisé',
  'Your role cannot open': 'Votre rôle ne peut pas ouvrir',
  'Your session expired after 15 idle minutes. Sign in again.':
    'Votre session a expiré après 15 minutes. Reconnectez-vous.',
  'Your session locks in one minute. Save any draft and continue.':
    'Votre session se verrouille dans une minute. Enregistrez votre brouillon.',
  'Idle sessions lock after 15 minutes.': 'Les sessions se verrouillent après 15 minutes.',
  'Staff access uses a phone code and an authenticator code. Every action is audited.':
    "L'accès utilise un code SMS et un code authentificateur. Chaque action est auditée.",
  'Skip to content': 'Aller au contenu',
  'No seller data is shown until a case is opened.':
    "Aucune donnée vendeur n'est affichée avant l'ouverture d'un dossier.",
  'No cases in the queue.': 'Aucun dossier dans la file.',
  'No open disputes.': 'Aucun litige ouvert.',
  'No open help requests.': "Aucune demande d'aide ouverte.",
  'Record decision': 'Enregistrer la décision',
  'Approve L1': 'Approuver le niveau L1',
  'Suspend account': 'Suspendre le compte',
  'Restore account': 'Restaurer le compte',
  'Save note': 'Enregistrer la note',
  'Add a note': 'Ajouter une note',
  'Open signed link': 'Ouvrir le lien signé',
  'Close ticket': 'Fermer le ticket',
  'Send reply': 'Envoyer la réponse',
  Filter: 'Filtrer',
  State: 'État',
  Status: 'Statut',
  'Reason code': 'Code motif',
  Decision: 'Décision',
  Outcome: 'Résultat',
  Age: 'Ancienneté',
  Deadline: 'Échéance',
  SLA: 'SLA',
  Overdue: 'En retard',
  'on time': 'à temps',
  Seller: 'Vendeur',
  Case: 'Dossier',
  Documents: 'Documents',
  Missing: 'Manquant',
  'Verification queue': 'File de vérification',
  'KYC review': 'Revue KYC',
  'Risk case': 'Dossier de risque',
  'Manual review and risk alerts': 'Revue manuelle et alertes de risque',
  Order: 'Commande',
  Total: 'Total',
  Created: 'Créé',
  Risk: 'Risque',
  Item: 'Article',
  Timeline: 'Chronologie',
  'Ledger postings': 'Écritures comptables',
  'Order not found': 'Commande introuvable',
  'Case not found': 'Dossier introuvable',
  'Ticket not found': 'Ticket introuvable',
  'Dispute not found': 'Litige introuvable',
  'Risk case not found': 'Dossier de risque introuvable',
  'Seller not found': 'Vendeur introuvable',
};

const LONGEST_FIRST = Object.keys(FRENCH).sort((left, right) => right.length - left.length);

export function translateText(text: string, locale: OpsLocale): string {
  if (locale !== 'fr') return text;
  let result = text;
  for (const key of LONGEST_FIRST) {
    result = result.split(key).join(FRENCH[key] ?? key);
  }
  return result;
}

export function formatOpsDate(
  date: Date,
  locale: OpsLocale = 'en',
  timeZone: string = OPS_TIME_ZONE,
): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  }).format(date);
}

const ISO_TIMESTAMP = /\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)\b/g;

/** Replaces ISO timestamps in text with a local time; hover shows the UTC value. */
export function localizeDates(html: string, locale: OpsLocale): string {
  return html.replace(ISO_TIMESTAMP, (iso) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return `<time datetime="${iso}" title="UTC ${iso}">${formatOpsDate(date, locale)}</time>`;
  });
}

export function localizeHtml(html: string, locale: OpsLocale): string {
  const localized = locale === 'fr' ? html.replace('<html lang="en">', '<html lang="fr">') : html;
  return localizeDates(translateText(localized, locale), locale);
}
