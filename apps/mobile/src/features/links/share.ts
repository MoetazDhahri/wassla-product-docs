import type { Lang } from '@wassla/ui';

const TEMPLATES: Record<Lang, (title: string, url: string) => string> = {
  en: (title, url) => `Buy ${title} safely on Wassla: ${url}`,
  fr: (title, url) => `Achetez ${title} en toute sécurité sur Wassla : ${url}`,
  'ar-TN': (title, url) => `اشترِ ${title} بأمان عبر وصلة: ${url}`,
};

export function buildShareMessage(lang: Lang, title: string, url: string): string {
  const safeTitle = title.trim() === '' ? 'Wassla' : title.trim();
  return TEMPLATES[lang](safeTitle, url);
}

export function whatsappHref(lang: Lang, title: string, url: string): string {
  return `whatsapp://send?text=${encodeURIComponent(buildShareMessage(lang, title, url))}`;
}
