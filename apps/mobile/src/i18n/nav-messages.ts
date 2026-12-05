/**
 * Copy for the app chrome: the bottom tab bar and the top bar. Merged into
 * `messages.ts`. French is a draft for native review and every darija (ar-TN)
 * string is [CONFIRM] until a native Tunisian speaker reviews it.
 */
export const navEn = {
  'chrome.tabs.label': 'Main sections',
  'chrome.tab.home': 'Home',
  'chrome.tab.orders': 'Orders',
  'chrome.tab.newLink': 'New link',
  'chrome.tab.wallet': 'Wallet',
  'chrome.tab.assistant': 'Assistant',
  'chrome.top.notifications': 'Notifications',
  'chrome.top.unread': '{count} unread notifications',
  'chrome.top.account': 'Account and settings',
};

export const navFr: Record<keyof typeof navEn, string> = {
  'chrome.tabs.label': 'Sections principales',
  'chrome.tab.home': 'Accueil',
  'chrome.tab.orders': 'Commandes',
  'chrome.tab.newLink': 'Nouveau lien',
  'chrome.tab.wallet': 'Portefeuille',
  'chrome.tab.assistant': 'Assistant',
  'chrome.top.notifications': 'Notifications',
  'chrome.top.unread': '{count} notifications non lues',
  'chrome.top.account': 'Compte et réglages',
};

/** [CONFIRM] every string below needs native review. */
export const navArTN: Record<keyof typeof navEn, string> = {
  'chrome.tabs.label': 'الأقسام الرئيسية',
  'chrome.tab.home': 'الرئيسية',
  'chrome.tab.orders': 'الطلبات',
  'chrome.tab.newLink': 'رابط جديد',
  'chrome.tab.wallet': 'المحفظة',
  'chrome.tab.assistant': 'المساعد',
  'chrome.top.notifications': 'الإشعارات',
  'chrome.top.unread': '{count} إشعارات ما تقراوش',
  'chrome.top.account': 'الحساب والإعدادات',
};
