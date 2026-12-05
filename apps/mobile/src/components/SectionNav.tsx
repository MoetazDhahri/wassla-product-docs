import { ChipTabs } from '@wassla/ui';
import { useI18n } from '../i18n/I18nProvider';

export type Section = 'home' | 'links' | 'orders' | 'transactions' | 'settings';

/** The route each section lives at. Kept in one place so every screen navigates the same way. */
export function sectionPath(
  section: Section,
): '/' | '/links' | '/orders' | '/transactions' | '/settings' {
  switch (section) {
    case 'home':
      return '/';
    case 'links':
      return '/links';
    case 'orders':
      return '/orders';
    case 'transactions':
      return '/transactions';
    case 'settings':
      return '/settings';
  }
}

/** Switches between the seller's main sections. Hidden when the screen has no router wired. */
export function SectionNav({
  active,
  onNavigate,
}: {
  active: Section;
  onNavigate?: ((section: Section) => void) | undefined;
}) {
  const { t } = useI18n();
  if (!onNavigate) return null;
  return (
    <ChipTabs
      testID="section-nav"
      accessibilityLabel={t('nav.label')}
      active={active}
      onSelect={(key) => onNavigate(key as Section)}
      items={[
        { key: 'home', label: t('nav.home') },
        { key: 'links', label: t('nav.links') },
        { key: 'orders', label: t('nav.orders') },
        { key: 'transactions', label: t('nav.transactions') },
        { key: 'settings', label: t('nav.settings') },
      ]}
    />
  );
}
