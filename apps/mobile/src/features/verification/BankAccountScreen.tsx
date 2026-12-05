import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, TextField, space, type ChipTone } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDate } from '../../lib/money-input';
import type { PhotoPicker, PutFile } from '../../lib/uploads';
import { useResource } from '../../lib/useResource';
import { fetchProfile } from '../settings/settings-api';
import { fetchKycStatus, fetchPayoutAccounts, type PayoutAccount } from './kyc-api';
import { PhotoBlock } from './PhotoBlock';
import { rejectMessage } from './reject-reason';
import { formatRib, holderLooksLikeProfile, isValidRib } from './rib';
import { Alert, BlockError, Card, Loading, Note } from './ui';
import { useKycDocument } from './useKycDocument';

const STATUS_LOOK: Record<string, { key: MessageKey; tone: ChipTone; glyph: string }> = {
  VERIFIED: { key: 'verification.bank.status.VERIFIED', tone: 'success', glyph: '✓' },
  PENDING: { key: 'verification.bank.status.PENDING', tone: 'warning', glyph: '…' },
  REJECTED: { key: 'verification.bank.status.REJECTED', tone: 'danger', glyph: '!' },
};

/**
 * SC-08 Bank account (RIB). The contract only takes the RIB as a document photo
 * (`POST /v1/kyc/documents`, kind RIB); it has no call that stores a typed number or holder name.
 * The two fields therefore only help the seller catch a typo or a different name before sending
 * the photo, and the photo is what is saved. Accounts already on file are read from
 * `GET /v1/kyc/payout-accounts`.
 */
export function BankAccountScreen({
  pickPhoto,
  putFile,
  onDone,
  onBack,
}: {
  pickPhoto?: PhotoPicker;
  putFile?: PutFile;
  onDone?: () => void;
  onBack?: () => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const accounts = useResource(
    useCallback(() => fetchPayoutAccounts(client, lang), [client, lang]),
  );
  const profile = useResource(useCallback(() => fetchProfile(client), [client]));
  const kyc = useResource(useCallback(() => fetchKycStatus(client, lang), [client, lang]));
  const doc = useKycDocument('RIB', pickPhoto, putFile);

  const [rib, setRib] = useState('');
  const [holder, setHolder] = useState('');
  const [ribError, setRibError] = useState<MessageKey | null>(null);
  const [holderError, setHolderError] = useState<MessageKey | null>(null);
  const [holderChecked, setHolderChecked] = useState(false);
  const [photoError, setPhotoError] = useState<MessageKey | null>(null);

  const profileName = profile.state.kind === 'ready' ? profile.state.value.display_name : '';
  const nameDiffers =
    holderChecked && holder.trim() !== '' && !holderLooksLikeProfile(holder, profileName);
  const ribItem =
    kyc.state.kind === 'ready'
      ? kyc.state.value.checklist.find((i) => i.kind === 'RIB')
      : undefined;

  const checkRib = (value: string): boolean => {
    if (value.trim() === '') {
      setRibError('verification.bank.error.ribEmpty');
      return false;
    }
    if (!isValidRib(value)) {
      setRibError('verification.bank.error.ribFormat');
      return false;
    }
    setRib(formatRib(value));
    setRibError(null);
    return true;
  };

  const checkHolder = (value: string): boolean => {
    if (value.trim() === '') {
      setHolderError('verification.bank.error.holderEmpty');
      return false;
    }
    setHolderError(null);
    return true;
  };

  const save = async () => {
    const okRib = checkRib(rib);
    const okHolder = checkHolder(holder);
    setHolderChecked(true);
    const okPhoto = doc.phase === 'picked' || doc.phase === 'sent';
    setPhotoError(okPhoto ? null : 'verification.bank.error.photoRequired');
    if (!okRib || !okHolder || !okPhoto) return;
    if (doc.phase === 'sent') return;
    await doc.send();
  };

  const saved = doc.phase === 'sent';

  return (
    <Screen>
      <Text variant="title-l" accessibilityRole="header">
        {t('verification.bank.title')}
      </Text>
      <Text tone="secondary">{t('verification.bank.intro')}</Text>

      <Card title={t('verification.bank.current')} testID="accounts-card">
        {accounts.state.kind === 'loading' ? (
          <Loading testID="accounts-loading" text={t('verification.loading')} />
        ) : null}
        {accounts.state.kind === 'failed' ? (
          <BlockError
            testID="accounts"
            messageKey={accounts.state.messageKey}
            onRetry={() => void accounts.reload()}
          />
        ) : null}
        {accounts.state.kind === 'ready' && accounts.state.value.length === 0 ? (
          <Text tone="secondary" testID="accounts-empty">
            {t('verification.bank.none')}
          </Text>
        ) : null}
        {accounts.state.kind === 'ready'
          ? accounts.state.value.map((account) => (
              <AccountRow key={account.id} account={account} lang={lang} />
            ))
          : null}
        <Text variant="caption" tone="muted">
          {t('verification.bank.change')}
        </Text>
      </Card>

      {ribItem?.state === 'REJECTED' ? (
        <Alert testID="rib-rejected" text={t(rejectMessage(ribItem.reject_reason_key, 'RIB'))} />
      ) : null}

      <Card testID="bank-form">
        <TextField
          label={t('verification.bank.field.rib')}
          hint={t('verification.bank.field.rib.hint')}
          value={rib}
          onChangeText={(text) => {
            setRib(text);
            if (ribError && isValidRib(text)) setRibError(null);
          }}
          onBlur={() => {
            if (rib.trim() !== '' || ribError) checkRib(rib);
          }}
          error={ribError ? t(ribError) : undefined}
          keyboardType="default"
          testID="field-rib"
        />
        <TextField
          label={t('verification.bank.field.holder')}
          hint={t('verification.bank.field.holder.hint')}
          value={holder}
          onChangeText={(text) => {
            setHolder(text);
            if (holderError && text.trim() !== '') setHolderError(null);
          }}
          onBlur={() => {
            setHolderChecked(true);
            if (holder.trim() !== '' || holderError) checkHolder(holder);
          }}
          error={holderError ? t(holderError) : undefined}
          maxLength={80}
          testID="field-holder"
        />
        {nameDiffers ? (
          <Note text={t('verification.bank.mismatch')} testID="name-mismatch" />
        ) : null}

        <View style={{ gap: space.s2 }}>
          <Text variant="heading">{t('verification.bank.photo.title')}</Text>
          <Text variant="caption" tone="muted">
            {t('verification.bank.photo.hint')}
          </Text>
          <PhotoBlock doc={doc} testID="rib" showUse={false} />
          {photoError && doc.phase === 'idle' ? (
            <Alert testID="rib-photo-error" text={t(photoError)} />
          ) : null}
        </View>

        {saved ? (
          <View style={{ gap: space.s3 }}>
            <Note text={t('verification.bank.saved')} testID="bank-saved" />
            <Button
              label={t('verification.action.toHub')}
              onPress={() => onDone?.()}
              testID="bank-done"
            />
          </View>
        ) : (
          <Button
            label={t('verification.bank.save')}
            loading={doc.phase === 'sending'}
            onPress={() => void save()}
            testID="save-bank"
          />
        )}
      </Card>

      {saved ? null : (
        <Button
          label={t('verification.action.back')}
          variant="quiet"
          onPress={() => onBack?.()}
          testID="bank-back"
        />
      )}
    </Screen>
  );
}

function AccountRow({ account, lang }: { account: PayoutAccount; lang: 'ar-TN' | 'fr' | 'en' }) {
  const { t } = useI18n();
  const look = STATUS_LOOK[account.status] ?? {
    key: 'verification.bank.status.unknown' as MessageKey,
    tone: 'neutral' as ChipTone,
    glyph: '?',
  };
  return (
    <View testID={`account-${account.id}`} style={{ gap: space.s1 }}>
      <Text>{account.bank_name}</Text>
      <Text tone="secondary">{account.holder_name}</Text>
      <Text tone="secondary">{account.iban_masked}</Text>
      <StatusChip label={t(look.key)} tone={look.tone} glyph={look.glyph} />
      {account.usable_from ? (
        <Text variant="caption" tone="muted">
          {t('verification.bank.usableFrom', { date: formatDate(account.usable_from, lang) })}
        </Text>
      ) : null}
    </View>
  );
}
