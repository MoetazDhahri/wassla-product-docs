import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Screen, StatusChip, Text, TextField, color, radius, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { SimulationNotice } from '../../components/SimulationBanner';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate, formatEuro } from '../../lib/money-input';
import {
  editValuesFrom,
  validateEdit,
  validateEditField,
  type EditError,
  type EditField,
  type EditValues,
} from './edit-validate';
import type { Link } from './fetch-links';
import { ShareLinkCard } from './ShareLinkCard';
import { disableLink, fetchLink, updateLink, type LinkFailure } from './link-api';
import { linkStatusLook } from './status';

type Load =
  { kind: 'loading' } | { kind: 'ready'; link: Link } | { kind: 'failed'; messageKey: MessageKey };
type Mode = 'view' | 'edit' | 'confirmDisable';

/** Link detail: what the link is now, with edit and a confirmed disable. */
export function LinkDetailScreen({ linkId, onBack }: { linkId: string; onBack: () => void }) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [mode, setMode] = useState<Mode>('view');
  const [values, setValues] = useState<EditValues>({ title: '', price: '', shipping: '' });
  const [errors, setErrors] = useState<Partial<Record<EditField, EditError>>>({});
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);
  const generation = useRef(0);
  // One key per payload: a retry of the same edit or disable reuses it.
  const editAttempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const disableKey = useRef<string | null>(null);

  const loadLink = useCallback(async () => {
    const mine = ++generation.current;
    setLoad({ kind: 'loading' });
    const result = await fetchLink(client, linkId, lang);
    if (mine !== generation.current) return;
    if (result.ok) setLoad({ kind: 'ready', link: result.link });
    else if (result.unauthenticated) signOut();
    else setLoad({ kind: 'failed', messageKey: result.messageKey });
  }, [client, linkId, lang, signOut]);

  useEffect(() => {
    void loadLink();
    return () => {
      generation.current++;
    };
  }, [loadLink]);

  const fail = (result: LinkFailure) => {
    if (result.unauthenticated) signOut();
    else setActionError(result.messageKey);
  };

  const startEdit = (link: Link) => {
    setValues(editValuesFrom(link));
    setErrors({});
    setActionError(null);
    setSaved(false);
    setMode('edit');
  };

  const save = async (link: Link) => {
    const result = validateEdit(link, values);
    if (!result.ok) {
      setErrors(result.errors);
      setActionError(result.nothingChanged ? 'linkDetail.error.nothingChanged' : null);
      return;
    }
    const fingerprint = JSON.stringify(result.body);
    if (editAttempt.current?.fingerprint !== fingerprint) {
      editAttempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setActionError(null);
    const outcome = await updateLink(client, link.id, result.body, editAttempt.current.key);
    setBusy(false);
    if (outcome.ok) {
      setLoad({ kind: 'ready', link: outcome.link });
      setMode('view');
      setSaved(true);
      editAttempt.current = null;
    } else {
      fail(outcome);
    }
  };

  const confirmDisable = async (link: Link) => {
    disableKey.current ??= newIdempotencyKey();
    setBusy(true);
    setActionError(null);
    const outcome = await disableLink(client, link.id, disableKey.current);
    setBusy(false);
    if (outcome.ok) {
      setLoad({ kind: 'ready', link: outcome.link });
      setMode('view');
      setSaved(false);
      disableKey.current = null;
    } else {
      fail(outcome);
    }
  };

  const errorText = (field: EditField): string | undefined => {
    const error = errors[field];
    return error ? t(`createLink.error.${error}` as MessageKey) : undefined;
  };

  const setField = (field: EditField) => (text: string) => {
    setValues((current) => ({ ...current, [field]: text }));
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    setActionError(null);
  };

  const blurField = (field: EditField) => () =>
    setErrors((current) => ({ ...current, [field]: validateEditField(field, values) }));

  return (
    <Screen>
      <SimulationNotice />
      <Button
        label={t('linkDetail.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-links-list"
      />

      {load.kind === 'loading' ? (
        <View
          testID="link-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('linkDetail.loading')}</Text>
        </View>
      ) : null}

      {load.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="link-error" text={t(load.messageKey)} />
          <Button
            label={t('links.action.retry')}
            variant="secondary"
            onPress={() => void loadLink()}
            testID="retry-link"
          />
        </View>
      ) : null}

      {load.kind === 'ready' ? (
        <>
          <Text variant="title-l">{load.link.title}</Text>
          <LinkStatusChip link={load.link} />

          {saved ? (
            <View accessibilityRole="alert" testID="link-saved">
              <Text tone="secondary">{t('linkDetail.saved')}</Text>
            </View>
          ) : null}
          {load.link.status === 'DISABLED' ? (
            <Text tone="secondary" testID="link-disabled-note">
              {t('linkDetail.disabledNote')}
            </Text>
          ) : null}

          {mode === 'edit' ? (
            <>
              <TextField
                label={t('createLink.field.title')}
                value={values.title}
                onChangeText={setField('title')}
                onBlur={blurField('title')}
                error={errorText('title')}
                maxLength={120}
                testID="edit-title"
              />
              <TextField
                label={t('createLink.field.price')}
                hint={t('createLink.field.price.hint')}
                value={values.price}
                onChangeText={setField('price')}
                onBlur={blurField('price')}
                error={errorText('price')}
                suffix="€"
                keyboardType="decimal-pad"
                testID="edit-price"
              />
              <TextField
                label={t('createLink.field.shipping')}
                hint={t('createLink.field.shipping.hint')}
                value={values.shipping}
                onChangeText={setField('shipping')}
                onBlur={blurField('shipping')}
                error={errorText('shipping')}
                suffix="€"
                keyboardType="decimal-pad"
                testID="edit-shipping"
              />
              {actionError ? <Alert testID="link-action-error" text={t(actionError)} /> : null}
              <Button
                label={t('linkDetail.action.save')}
                onPress={() => void save(load.link)}
                loading={busy}
                testID="save-link"
              />
              <Button
                label={t('linkDetail.action.cancel')}
                variant="quiet"
                onPress={() => {
                  setMode('view');
                  setActionError(null);
                }}
                testID="cancel-edit"
              />
            </>
          ) : (
            <>
              <Facts link={load.link} />
              {mode === 'confirmDisable' ? (
                <View
                  testID="disable-confirm"
                  accessibilityRole="alert"
                  style={{
                    gap: space.s3,
                    padding: space.s4,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: color.danger,
                    backgroundColor: color.surfaceRaised,
                  }}
                >
                  <Text variant="heading">
                    {t('linkDetail.disable.title', { title: load.link.title })}
                  </Text>
                  <Text tone="secondary">{t('linkDetail.disable.body')}</Text>
                  {actionError ? <Alert testID="link-action-error" text={t(actionError)} /> : null}
                  <Button
                    label={t('linkDetail.disable.confirm')}
                    variant="danger"
                    onPress={() => void confirmDisable(load.link)}
                    loading={busy}
                    testID="confirm-disable"
                  />
                  <Button
                    label={t('linkDetail.disable.keep')}
                    variant="secondary"
                    onPress={() => {
                      setMode('view');
                      setActionError(null);
                    }}
                    testID="keep-link"
                  />
                </View>
              ) : canChange(load.link) ? (
                <>
                  <Button
                    label={t('linkDetail.action.edit')}
                    onPress={() => startEdit(load.link)}
                    testID="edit-link"
                  />
                  <Button
                    label={t('linkDetail.action.disable')}
                    variant="secondary"
                    onPress={() => {
                      setActionError(null);
                      setSaved(false);
                      setMode('confirmDisable');
                    }}
                    testID="disable-link"
                  />
                </>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </Screen>
  );
}

/** Edit and disable only make sense while buyers can still use the link. The server has the last word. */
function canChange(link: Link): boolean {
  return link.status === 'ACTIVE' || link.status === 'PAUSED';
}

function LinkStatusChip({ link }: { link: Link }) {
  const { t } = useI18n();
  const look = linkStatusLook(link.status);
  return (
    <StatusChip label={t(look.labelKey)} tone={look.tone} glyph={look.glyph} testID="link-status" />
  );
}

function Facts({ link }: { link: Link }) {
  const { t, lang } = useI18n();
  return (
    <View
      testID="link-facts"
      style={{
        gap: space.s2,
        padding: space.s4,
        borderRadius: radius.lg,
        backgroundColor: color.surface,
      }}
    >
      <Fact label={t('linkDetail.price')} value={formatEuro(link.amount_minor, lang)} />
      <Fact label={t('linkDetail.shipping')} value={formatEuro(link.shipping_minor, lang)} />
      <Fact label={t('linkDetail.available')} value={String(link.quantity_available)} />
      <Fact label={t('linkDetail.expires')} value={formatDate(link.expires_at, lang)} />
      <ShareLinkCard url={link.share_url} title={link.title} />
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

function Alert({ text, testID }: { text: string; testID: string }) {
  return (
    <View
      accessibilityRole="alert"
      style={{
        padding: space.s3,
        borderRadius: radius.md,
        backgroundColor: color.dangerBackground,
      }}
    >
      <Text tone="danger" testID={testID}>
        {text}
      </Text>
    </View>
  );
}
