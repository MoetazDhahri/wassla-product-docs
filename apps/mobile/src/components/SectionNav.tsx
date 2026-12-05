import { ChipTabs } from '@wassla/ui';
import { useI18n } from '../i18n/I18nProvider';

export type Section = 'links' | 'orders';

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
      ]}
    />
  );
}
