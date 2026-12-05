import { useCallback, useRef } from 'react';
import { View } from 'react-native';
import { Button, Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { formatMoney } from '../../lib/money-input';
import { Alert, Card, Loading, Row, UnavailablePanel, countryName } from './BuyerBits';
import { BuyerShell } from './BuyerShell';
import { useBuyerClient } from './BuyerApiProvider';
import { fetchPublicLink, type PublicLink } from './buyer-api';
import { useBuyerResource } from './useBuyerResource';

/** Few enough left that the buyer should know before choosing a quantity. */
const LOW_STOCK = 5;

/** BY-01 Link page: the offer, who sells it, the exact total, and how the buyer is protected. */
export function LinkPageScreen({
  slug,
  onBuy,
  autoLanguage = false,
}: {
  slug: string;
  onBuy: () => void;
  autoLanguage?: boolean;
}) {
  const client = useBuyerClient();
  const { t, lang } = useI18n();
  // The offer does not change with the language, so switching language must not reload it.
  const langRef = useRef(lang);
  langRef.current = lang;
  const link = useBuyerResource(
    useCallback(async () => {
      const result = await fetchPublicLink(client, slug, langRef.current);
      return result.ok ? { ok: true as const, value: result.link } : result;
    }, [client, slug]),
  );

  return (
    <BuyerShell autoLanguage={autoLanguage}>
      {link.state.kind === 'loading' ? <Loading testID="link-loading" /> : null}

      {link.state.kind === 'failed' && link.state.unavailable ? (
        <UnavailablePanel text={t(link.state.messageKey)} t={t} />
      ) : null}

      {link.state.kind === 'failed' && !link.state.unavailable ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="link-error" text={t(link.state.messageKey)} />
          <Button
            label={t('buyer.action.retry')}
            variant="secondary"
            onPress={() => void link.reload()}
            testID="retry-link"
          />
        </View>
      ) : null}

      {link.state.kind === 'ready' && link.state.value.quantity_available === 0 ? (
        <UnavailablePanel text={t('buyer.unavailable.soldOut')} t={t} />
      ) : null}

      {link.state.kind === 'ready' && link.state.value.quantity_available > 0 ? (
        <Offer link={link.state.value} onBuy={onBuy} />
      ) : null}
    </BuyerShell>
  );
}

function Offer({ link, onBuy }: { link: PublicLink; onBuy: () => void }) {
  const { t, lang } = useI18n();
  const total = link.amount_minor + link.shipping_minor;
  const verified = link.seller.level !== 'L0';

  return (
    <>
      <Text variant="title-l" testID="link-title">
        {link.title}
      </Text>

      <Card testID="seller-card">
        <Text variant="heading">{t('buyer.link.sold', { name: link.seller.display_name })}</Text>
        <Text tone="secondary" testID="seller-verified">
          {verified ? '✓ ' : '○ '}
          {t(verified ? 'buyer.link.verified' : 'buyer.link.unverified')}
        </Text>
        <Text tone="secondary" testID="seller-orders">
          {link.seller.completed_orders === 0
            ? t('buyer.link.orders.none')
            : t('buyer.link.orders.count', { count: link.seller.completed_orders })}
        </Text>
      </Card>

      <Card testID="price-card" strong>
        <Row
          label={t('buyer.link.price')}
          value={formatMoney(link.amount_minor, link.currency, lang)}
        />
        <Row
          label={t('buyer.link.shipping')}
          value={
            link.shipping_minor === 0
              ? t('buyer.link.shipping.free')
              : formatMoney(link.shipping_minor, link.currency, lang)
          }
        />
        <Row
          testID="link-total"
          label={t('buyer.link.total')}
          value={formatMoney(total, link.currency, lang)}
          strong
        />
      </Card>

      <Text tone="secondary" testID="link-countries">
        {t('buyer.link.countries')}:{' '}
        {link.destination_countries.map((code: string) => countryName(code, t)).join(', ')}
      </Text>
      {link.quantity_available <= LOW_STOCK ? (
        <Text tone="secondary" testID="link-stock">
          {t('buyer.link.stock', { count: link.quantity_available })}
        </Text>
      ) : null}

      <Card testID="protect">
        <Text variant="heading">{t('buyer.link.protect.title')}</Text>
        <Text tone="secondary">{t('buyer.link.protect.pay')}</Text>
        <Text tone="secondary">{t('buyer.link.protect.confirm')}</Text>
        <Text tone="secondary">{t('buyer.link.protect.release')}</Text>
      </Card>

      <Button label={t('buyer.link.buy')} onPress={onBuy} testID="buy-now" />
    </>
  );
}
