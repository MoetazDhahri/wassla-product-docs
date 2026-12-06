import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { ChipTabs, Screen, Text } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { useResource } from '../../lib/useResource';
import { FailedBlock, Loading } from './bits';
import { fetchCards, type Card } from './card-api';
import { CardHomeScreen } from './CardHomeScreen';
import { CardIntroScreen } from './CardIntroScreen';
import type { SecureWidget } from './CardDetailsView';
import type { BiometricSigner } from './StepUpSheet';

/**
 * The card entry (`/cards`): the intro and issue screen (SC-25) when the seller has no live card,
 * otherwise card home (SC-26). With a card in each currency a chip row switches between them.
 */
export function CardsScreen({
  onOpenVerification,
  secureWidget,
  signBiometric,
}: {
  onOpenVerification?: () => void;
  secureWidget?: SecureWidget;
  signBiometric?: BiometricSigner;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const load = useCallback(() => fetchCards(client, lang), [client, lang]);
  const cards = useResource<Card[]>(load);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (cards.state.kind === 'loading') {
    return (
      <Screen>
        <Text variant="title-l">{t('cards.home.title')}</Text>
        <Loading testID="cards-loading" text={t('cards.loading')} />
      </Screen>
    );
  }
  if (cards.state.kind === 'failed') {
    return (
      <Screen>
        <Text variant="title-l">{t('cards.home.title')}</Text>
        <FailedBlock
          messageKey={cards.state.messageKey}
          onRetry={() => void cards.reload()}
          testID="cards-error"
        />
      </Screen>
    );
  }

  const all = cards.state.value;
  // A terminated card does not stop the seller from asking for a new one (one live card per currency).
  const live = all.filter((card) => card.state !== 'TERMINATED');
  const shown = live.length > 0 ? live : all;

  if (shown.length === 0 || creating) {
    return (
      <CardIntroScreen
        onIssued={(card) => {
          setCreating(false);
          setSelected(card.id);
          void cards.reload();
        }}
        {...(onOpenVerification ? { onOpenVerification } : {})}
        {...(signBiometric ? { signBiometric } : {})}
      />
    );
  }

  const card = shown.find((c) => c.id === selected) ?? shown[0]!;
  const replace = (next: Card) => {
    if (all.some((item) => item.id === next.id)) {
      cards.set(all.map((item) => (item.id === next.id ? next : item)));
    } else {
      setSelected(next.id);
      void cards.reload();
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {shown.length > 1 ? (
        <View style={{ padding: 16 }}>
          <ChipTabs
            testID="card-switch"
            accessibilityLabel={t('cards.home.switch')}
            active={card.id}
            onSelect={setSelected}
            items={shown.map((c) => ({ key: c.id, label: `${c.currency} ${c.last4}` }))}
          />
        </View>
      ) : null}
      <CardHomeScreen
        key={card.id}
        card={card}
        onCardChanged={replace}
        onCreateNew={() => setCreating(true)}
        {...(secureWidget ? { secureWidget } : {})}
        {...(signBiometric ? { signBiometric } : {})}
      />
    </View>
  );
}
