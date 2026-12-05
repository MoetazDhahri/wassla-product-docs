import { ChipTabs } from '@wassla/ui';
import { useI18n } from '../i18n/I18nProvider';

export type Section = 'links' | 'orders' | 'settings';

/** The route each section lives at. Kept in one place so every screen navigates the same way. */
export function sectionPath(section: Section): '/' | '/orders' | '/settings' {
  switch (section) {
    case 'orders':
      return '/orders';
    case 'settings':
      return '/settings';
    case 'links':
      return '/';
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
        { key: 'links', label: t('nav.links') },
        { key: 'orders', label: t('nav.orders') },
        { key: 'settings', label: t('nav.settings') },
      ]}
    />
  );
}
