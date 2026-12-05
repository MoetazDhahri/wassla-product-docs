import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { LocaleProvider, type Lang } from '@wassla/ui';
import { translate, type MessageKey } from './messages';

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, values?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/** Holds the language, applies right-to-left layout for ar-TN and offers `t()`. */
export function I18nProvider({
  initialLang = 'en',
  children,
}: {
  initialLang?: Lang;
  children: ReactNode;
}) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = useCallback(
    (key: MessageKey, values?: Record<string, string | number>) => translate(lang, key, values),
    [lang],
  );
  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);

  return (
    <I18nContext.Provider value={value}>
      <LocaleProvider lang={lang}>{children}</LocaleProvider>
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return value;
}
