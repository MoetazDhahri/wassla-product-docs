import { createElement, useEffect, useRef, useState, type ComponentType } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { CardSecretSession } from './card-api';
import { clock } from './bits';

/** Draws the partner's secure page. Replaceable: a phone build can bring a web view. */
export type SecureWidget = ComponentType<{ url: string; title: string }>;

/**
 * The default widget. On the web it is a framed page from the partner. On a phone there is no web
 * view package yet, so it offers to open the partner's page. The card number is only ever inside
 * the partner's page, never in Wassla's own state or text (BR-CRD-05).
 */
export const DefaultSecureWidget: SecureWidget = ({ url, title }) => {
  const { t } = useI18n();
  if (Platform.OS === 'web') {
    return createElement('iframe', {
      src: url,
      title,
      style: { width: '100%', height: 200, border: 0 },
      sandbox: 'allow-scripts allow-same-origin',
    });
  }
  return (
    <Button
      label={t('cards.details.openSecure')}
      onPress={() => void Linking.openURL(url)}
      testID="details-open-secure"
    />
  );
};

/**
 * Shows the partner's secure widget for a short window (60 seconds, BR-CRD-12) with a countdown.
 * When the time is up, or the seller hides it, `onClose` runs and the caller drops the session.
 */
export function CardDetailsView({
  session,
  onClose,
  Widget = DefaultSecureWidget,
}: {
  session: CardSecretSession;
  onClose: (reason: 'hidden' | 'expired') => void;
  Widget?: SecureWidget;
}) {
  const { t } = useI18n();
  const [left, setLeft] = useState(session.visible_for_seconds);
  const closed = useRef(false);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      const remaining = session.visible_for_seconds - Math.floor((Date.now() - started) / 1000);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0 && !closed.current) {
        closed.current = true;
        clearInterval(timer);
        onClose('expired');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [session, onClose]);

  return (
    <View
      testID="card-details"
      accessibilityViewIsModal
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: color.actionPrimary,
        backgroundColor: color.surfaceRaised,
      }}
    >
      <Text variant="heading">{t('cards.details.title')}</Text>
      <Widget url={session.widget_url} title={t('cards.details.title')} />
      <Text tone="secondary" testID="details-countdown" accessibilityLiveRegion="none">
        {t('cards.details.hidesIn', { time: clock(left) })}
      </Text>
      <Text variant="caption" tone="muted">
        {t('cards.details.privacy')}
      </Text>
      <Button
        label={t('cards.details.action.hide')}
        variant="secondary"
        onPress={() => {
          closed.current = true;
          onClose('hidden');
        }}
        testID="details-hide"
      />
    </View>
  );
}
