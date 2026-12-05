import { createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';
import { isRtl, type Lang } from './theme.js';

const LocaleContext = createContext<Lang>('en');

/** Supplies the language to every component and sets the writing direction. */
export function LocaleProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <LocaleContext.Provider value={lang}>
      <View style={{ flex: 1, direction: isRtl(lang) ? 'rtl' : 'ltr' }}>{children}</View>
    </LocaleContext.Provider>
  );
}

export function useLang(): Lang {
  return useContext(LocaleContext);
}
