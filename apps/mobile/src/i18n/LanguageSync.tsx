import { useEffect } from 'react';
import { useSession } from '../auth/SessionProvider';
import { useI18n } from './I18nProvider';

/** After sign-in the app speaks the language the seller chose, not the device default. */
export function LanguageSync() {
  const { session } = useSession();
  const { setLang } = useI18n();
  const language = session?.seller.language;
  useEffect(() => {
    if (language) setLang(language);
  }, [language, setLang]);
  return null;
}
