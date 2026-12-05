import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { SectionNav, type Section } from '../../components/SectionNav';
import { SimulationNotice } from '../../components/SimulationBanner';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDate, formatEuro } from '../../lib/money-input';
import { fetchLinks, type Link } from './fetch-links';
import { linkStatusLook } from './status';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; items: Link[]; nextCursor: string | null; loadingMore: boolean }
  | { kind: 'failed'; messageKey: MessageKey };

/** SC-13 My links: the seller's payment links, newest first, with a status on each. */
export function LinksScreen({
  onCreate,
  onOpen,
  onNavigate,
}: {
  onCreate: () => void;
  onOpen?: (linkId: string) => void;
  onNavigate?: (section: Section) => void;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [state, setState] = useState<State>({ kind: 'loading' });
  // Ignores a response that arrives after the screen left or the language changed.
  const generation = useRef(0);

  const loadFirst = useCallback(async () => {
    const mine = ++generation.current;
    setState({ kind: 'loading' });
    const result = await fetchLinks(client, lang);
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: result.items,
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      setState({ kind: 'failed', messageKey: result.messageKey });
    }
  }, [client, lang, signOut]);

  useEffect(() => {
    void loadFirst();
    return () => {
      generation.current++;
    };
  }, [loadFirst]);

  const loadMore = async () => {
    if (state.kind !== 'ready' || state.nextCursor === null || state.loadingMore) return;
    const { items, nextCursor } = state;
    const mine = generation.current;
    setState({ kind: 'ready', items, nextCursor, loadingMore: true });
    const result = await fetchLinks(client, lang, nextCursor);
    if (mine !== generation.current) return;
    if (result.ok) {
      setState({
        kind: 'ready',
        items: [...items, ...result.items],
        nextCursor: result.nextCursor,
        loadingMore: false,
      });
    } else if (result.unauthenticated) {
      signOut();
    } else {
      // Keep what is already on screen and let the seller try the next page again.
      setState({ kind: 'ready', items, nextCursor, loadingMore: false });
    }
  };

  return (
    <Screen>
      <SectionNav active="links" onNavigate={onNavigate} />
      <SimulationNotice />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="title-l">{t('links.title')}</Text>
        <Button label={t('links.action.new')} onPress={onCreate} testID="new-link" />
      </View>

      {state.kind === 'loading' ? (
        <View
          testID="links-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('links.loading')}</Text>
        </View>
      ) : null}

      {state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <View
            accessibilityRole="alert"
            style={{
              padding: space.s3,
              borderRadius: radius.md,
              backgroundColor: color.dangerBackground,
            }}
          >
            <Text tone="danger" testID="links-error">
              {t(state.messageKey)}
            </Text>
          </View>
          <Button
            label={t('links.action.retry')}
            variant="secondary"
            onPress={() => void loadFirst()}
            testID="retry-links"
          />
        </View>
      ) : null}

      {state.kind === 'ready' && state.items.length === 0 ? (
        <View
          testID="links-empty"
          style={{
            gap: space.s2,
            padding: space.s5,
            borderRadius: radius.lg,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="heading">{t('links.empty.title')}</Text>
          <Text tone="secondary">{t('links.empty.body')}</Text>
        </View>
      ) : null}

      {state.kind === 'ready'
        ? state.items.map((link) => (
            <LinkRow
              key={link.id}
              link={link}
              onOpen={onOpen ? () => onOpen(link.id) : undefined}
            />
          ))
        : null}

      {state.kind === 'ready' && state.nextCursor !== null ? (
        <Button
          label={t('links.action.more')}
          variant="secondary"
          onPress={() => void loadMore()}
          loading={state.loadingMore}
          testID="more-links"
        />
      ) : null}
    </Screen>
  );
}

function LinkRow({ link, onOpen }: { link: Link; onOpen?: (() => void) | undefined }) {
  const { t, lang } = useI18n();
  const status = linkStatusLook(link.status);
  const shipping =
    link.shipping_minor === 0
      ? t('links.row.freeShipping')
      : t('links.row.shipping', { amount: formatEuro(link.shipping_minor, lang) });

  return (
    <Pressable
      testID={`link-${link.id}`}
      accessibilityRole={onOpen ? 'button' : 'text'}
      disabled={!onOpen}
      {...(onOpen ? { onPress: onOpen } : {})}
      style={({ pressed }) => ({
        gap: space.s2,
        padding: space.s4,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: color.borderSubtle,
        backgroundColor: pressed ? color.actionSubtle : color.surfaceRaised,
      })}
    >
      <Text variant="heading">{link.title}</Text>
      <Text variant="body-l">
        {formatEuro(link.amount_minor, lang)} · {shipping}
      </Text>
      <Text variant="caption" tone="muted">
        {t('links.row.expires', { date: formatDate(link.expires_at, lang) })}
      </Text>
      <StatusChip
        label={t(status.labelKey)}
        tone={status.tone}
        glyph={status.glyph}
        testID={`status-${link.id}`}
      />
    </Pressable>
  );
}
