import { useCallback, useState } from 'react';
import { Button, ChipTabs, Screen, StatusChip, Text, space } from '@wassla/ui';
import { View } from 'react-native';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { formatMoney } from '../../lib/money-input';
import { usePaged } from '../../lib/usePaged';
import { EmptyBlock, ErrorBlock, Loading, RowButton, Split } from '../books/bits';
import { fetchProducts, type Product } from './inventory-api';
import { stockLook } from './stock-look';

type Filter = 'all' | 'low';

/** Inventory list (SC-30): products, their stock and a low-stock flag. */
export function InventoryScreen({
  onOpen,
  onAdd,
}: {
  onOpen: (productId: string) => void;
  /** Opens the blank product form (the product screen with the id `new`). */
  onAdd: () => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<Filter>('all');
  const list = usePaged(
    useCallback(
      (cursor?: string) => fetchProducts(client, lang, filter === 'low', cursor),
      [client, lang, filter],
    ),
  );
  const empty = list.state.kind === 'ready' && list.state.items.length === 0;

  return (
    <Screen>
      <Text variant="title-l">{t('books.inventory.title')}</Text>
      <Button label={t('books.inventory.add')} onPress={onAdd} testID="inventory-add" />
      <ChipTabs
        testID="inventory-filter"
        accessibilityLabel={t('books.inventory.filter.label')}
        active={filter}
        onSelect={(key) => setFilter(key as Filter)}
        items={[
          { key: 'all', label: t('books.inventory.filter.all') },
          { key: 'low', label: t('books.inventory.filter.low') },
        ]}
      />

      {list.state.kind === 'loading' ? (
        <Loading testID="inventory-loading" text={t('books.loading')} />
      ) : null}
      {list.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={list.state.messageKey}
          onRetry={() => void list.reload()}
          testID="inventory-error"
          retryTestID="retry-inventory"
        />
      ) : null}
      {empty && filter === 'all' ? (
        <EmptyBlock
          testID="inventory-empty"
          title={t('books.inventory.empty.title')}
          body={t('books.inventory.empty.body')}
          action={
            <Button
              label={t('books.inventory.empty.action')}
              onPress={onAdd}
              testID="inventory-empty-add"
            />
          }
        />
      ) : null}
      {empty && filter === 'low' ? (
        <EmptyBlock
          testID="inventory-empty-low"
          title={t('books.inventory.emptyLow.title')}
          body={t('books.inventory.emptyLow.body')}
        />
      ) : null}
      {list.state.kind === 'ready'
        ? list.state.items.map((product) => (
            <ProductRow key={product.id} product={product} onOpen={() => onOpen(product.id)} />
          ))
        : null}
      {list.state.kind === 'ready' && list.state.nextCursor !== null ? (
        <Button
          label={t('books.inventory.more')}
          variant="secondary"
          loading={list.state.loadingMore}
          onPress={() => void list.loadMore()}
          testID="inventory-more"
        />
      ) : null}
    </Screen>
  );
}

function ProductRow({ product, onOpen }: { product: Product; onOpen: () => void }) {
  const { t, lang } = useI18n();
  const look = stockLook(product);
  return (
    <RowButton testID={`product-${product.id}`} onPress={onOpen}>
      <Split
        left={
          <Text variant="heading" style={{ flexShrink: 1 }}>
            {product.name}
          </Text>
        }
        right={
          <Text variant="heading">{formatMoney(product.price_minor, product.currency, lang)}</Text>
        }
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2, alignItems: 'center' }}>
        <Text tone="secondary" testID={`stock-${product.id}`}>
          {t('books.inventory.stock', { count: product.stock, unit: product.unit })}
        </Text>
        {look ? (
          <StatusChip
            label={t(look.labelKey)}
            tone={look.tone}
            glyph={look.glyph}
            testID={`stock-chip-${product.id}`}
          />
        ) : null}
      </View>
    </RowButton>
  );
}
