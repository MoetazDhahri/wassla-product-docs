import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Share, View } from 'react-native';
import { Button, Screen, StatusChip, Text, TextField, color, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { Alert, Card } from '../buyer/BuyerBits';
import { campaignShareUrl } from './backer-session';
import { CampaignProgress } from './CampaignProgress';
import {
  activateCampaign,
  cancelCampaign,
  declareDelivery,
  fetchCampaign,
  type Campaign,
  type Failure,
} from './campaign-api';
import { campaignStateLook, isKnownState } from './progress';
import { MAX_NOTE, MAX_TRACKING, validateDelivery, type DeliveryError } from './validate';

type Busy = { kind: 'idle' } | { kind: 'busy' } | { kind: 'failed'; messageKey: MessageKey };

/** One campaign: progress, state, share link, and the actions that state allows. */
export function CampaignDetailScreen({
  campaignId,
  onBack,
  onOpenContract,
  onShare,
  now,
}: {
  campaignId: string;
  onBack: () => void;
  onOpenContract: (campaignId: string) => void;
  /** Hands the link to the platform share sheet. Tests pass a spy. */
  onShare?: (url: string) => void;
  now?: Date;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const campaign = useResource<Campaign>(
    useCallback(async () => {
      const result = await fetchCampaign(client, campaignId, langRef.current);
      return result.ok
        ? { ok: true as const, value: result.campaign }
        : {
            ok: false as const,
            messageKey: result.messageKey,
            unauthenticated: result.unauthenticated,
          };
    }, [client, campaignId]),
  );

  return (
    <Screen>
      <Button
        label={t('crowdfunding.detail.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-campaigns"
      />
      {campaign.state.kind === 'loading' ? (
        <View
          testID="campaign-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('crowdfunding.detail.loading')}</Text>
        </View>
      ) : null}
      {campaign.state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="campaign-error" text={t(campaign.state.messageKey)} />
          <Button
            label={t('crowdfunding.action.retry')}
            variant="secondary"
            onPress={() => void campaign.reload()}
            testID="retry-campaign"
          />
        </View>
      ) : null}
      {campaign.state.kind === 'ready' ? (
        <Detail
          campaign={campaign.state.value}
          onChanged={campaign.set}
          onReload={() => void campaign.reload()}
          onOpenContract={onOpenContract}
          onShare={onShare}
          now={now ?? new Date()}
        />
      ) : null}
    </Screen>
  );
}

function Detail({
  campaign,
  onChanged,
  onReload,
  onOpenContract,
  onShare,
  now,
}: {
  campaign: Campaign;
  onChanged: (campaign: Campaign) => void;
  onReload: () => void;
  onOpenContract: (campaignId: string) => void;
  onShare: ((url: string) => void) | undefined;
  now: Date;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const look = campaignStateLook(campaign.state);
  const [busy, setBusy] = useState<Busy>({ kind: 'idle' });
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const publishKey = useRef(newIdempotencyKey());
  const cancelKey = useRef(newIdempotencyKey());
  const shareUrl = campaignShareUrl(campaign.id);

  const run = async (call: () => Promise<{ ok: true; campaign: Campaign } | Failure>) => {
    setBusy({ kind: 'busy' });
    const result = await call();
    if (result.ok) {
      setBusy({ kind: 'idle' });
      setConfirmingCancel(false);
      onChanged(result.campaign);
      return;
    }
    if (result.unauthenticated) {
      signOut();
      return;
    }
    setBusy({ kind: 'failed', messageKey: result.messageKey });
    // Someone pledged or the campaign changed meanwhile: show the truth, keep the message.
    if (
      result.messageKey === 'crowdfunding.error.hasPledges' ||
      result.messageKey === 'crowdfunding.error.conflict'
    ) {
      setConfirmingCancel(false);
    }
  };

  const share = () => {
    if (onShare) onShare(shareUrl);
    else void Share.share({ message: shareUrl }).catch(() => undefined);
  };

  const hasPledges = campaign.pledged_minor > 0 || campaign.backer_count > 0;
  const cancellable = (campaign.state === 'DRAFT' || campaign.state === 'ACTIVE') && !hasPledges;
  const stateHelpKey = (
    isKnownState(campaign.state) ? `crowdfunding.detail.state.${campaign.state}` : null
  ) as MessageKey | null;

  return (
    <>
      <Text variant="title-l" testID="campaign-title">
        {campaign.title}
      </Text>
      <StatusChip
        label={t(look.labelKey)}
        tone={look.tone}
        glyph={look.glyph}
        testID="campaign-state"
      />
      {stateHelpKey ? (
        <Text tone="secondary" testID="campaign-state-help">
          {t(stateHelpKey, { date: formatDate(campaign.deadline, lang) })}
        </Text>
      ) : null}

      <Card testID="campaign-progress" strong>
        <CampaignProgress
          pledgedMinor={campaign.pledged_minor}
          goalMinor={campaign.goal_minor}
          currency={campaign.currency}
          backerCount={campaign.backer_count}
          deadline={campaign.deadline}
          now={now}
        />
      </Card>

      {campaign.description !== '' ? (
        <Card testID="campaign-story">
          <Text variant="heading">{t('crowdfunding.detail.story')}</Text>
          <Text tone="secondary">{campaign.description}</Text>
        </Card>
      ) : null}
      <Card testID="campaign-reward">
        <Text variant="heading">{t('crowdfunding.detail.reward')}</Text>
        <Text tone="secondary">{campaign.reward_description}</Text>
        <Text variant="caption" tone="muted">
          {t('crowdfunding.detail.deadline')}: {formatDate(campaign.deadline, lang)}
        </Text>
      </Card>

      <Card testID="campaign-share">
        <Text variant="heading">{t('crowdfunding.detail.share.title')}</Text>
        <Text tone="secondary">{t('crowdfunding.detail.share.hint')}</Text>
        <Text testID="campaign-share-url" selectable>
          {shareUrl}
        </Text>
        {campaign.state === 'DRAFT' ? (
          <Text variant="caption" tone="muted" testID="share-draft-note">
            {t('crowdfunding.detail.share.draft')}
          </Text>
        ) : (
          <Button
            label={t('crowdfunding.detail.share.action')}
            variant="secondary"
            onPress={share}
            testID="share-campaign"
          />
        )}
      </Card>

      {busy.kind === 'failed' ? <Alert testID="action-error" text={t(busy.messageKey)} /> : null}

      {campaign.state === 'DRAFT' ? (
        <Button
          label={t('crowdfunding.detail.action.publish')}
          onPress={() =>
            void run(() => activateCampaign(client, campaign.id, publishKey.current, lang))
          }
          loading={busy.kind === 'busy' && !confirmingCancel}
          testID="publish-campaign"
        />
      ) : null}

      {campaign.state === 'FUNDED' ? <DeliveryForm campaignId={campaign.id} /> : null}

      <Button
        label={t('crowdfunding.detail.action.contract')}
        variant="secondary"
        onPress={() => onOpenContract(campaign.id)}
        testID="open-contract"
      />

      {campaign.state === 'ACTIVE' && hasPledges ? (
        <Text variant="caption" tone="muted" testID="cancel-locked">
          {t('crowdfunding.detail.cancel.locked')}
        </Text>
      ) : null}

      {cancellable && !confirmingCancel ? (
        <Button
          label={t('crowdfunding.detail.action.cancel')}
          variant="quiet"
          onPress={() => setConfirmingCancel(true)}
          testID="cancel-campaign"
        />
      ) : null}

      {cancellable && confirmingCancel ? (
        <Card testID="cancel-confirm" strong>
          <Text variant="heading">
            {t('crowdfunding.detail.cancel.title', { title: campaign.title })}
          </Text>
          <Text tone="secondary">{t('crowdfunding.detail.cancel.body')}</Text>
          <Button
            label={t('crowdfunding.detail.cancel.confirm', { title: campaign.title })}
            variant="danger"
            onPress={() =>
              void run(() => cancelCampaign(client, campaign.id, cancelKey.current, lang))
            }
            loading={busy.kind === 'busy'}
            testID="confirm-cancel"
          />
          <Button
            label={t('crowdfunding.detail.cancel.keep')}
            variant="secondary"
            onPress={() => setConfirmingCancel(false)}
            testID="keep-campaign"
          />
        </Card>
      ) : null}

      {busy.kind === 'failed' && busy.messageKey === 'crowdfunding.error.hasPledges' ? (
        <Button
          label={t('crowdfunding.action.retry')}
          variant="secondary"
          onPress={onReload}
          testID="reload-campaign"
        />
      ) : null}
    </>
  );
}

/** Funded campaigns only: tell Wassla the rewards were delivered. This moves no money. */
function DeliveryForm({ campaignId }: { campaignId: string }) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [note, setNote] = useState('');
  const [tracking, setTracking] = useState('');
  const [errors, setErrors] = useState<{ note?: DeliveryError; tracking?: DeliveryError }>({});
  const [busy, setBusy] = useState<Busy>({ kind: 'idle' });
  const [done, setDone] = useState(false);
  // One key per payload: a retry of the same declaration reuses it.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  if (done) {
    return (
      <Card testID="delivery-done" strong>
        <StatusChip label={t('crowdfunding.detail.delivery.done.title')} tone="success" glyph="✓" />
        <Text tone="secondary">{t('crowdfunding.detail.delivery.done.body')}</Text>
      </Card>
    );
  }

  const submit = async () => {
    const result = validateDelivery(note, tracking);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const fingerprint = JSON.stringify(result.body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy({ kind: 'busy' });
    const outcome = await declareDelivery(
      client,
      campaignId,
      result.body,
      attempt.current.key,
      lang,
    );
    if (outcome.ok) {
      setBusy({ kind: 'idle' });
      setDone(true);
    } else if (outcome.unauthenticated) {
      signOut();
    } else {
      setBusy({ kind: 'failed', messageKey: outcome.messageKey });
    }
  };

  const errorText = (field: 'note' | 'tracking'): string | undefined => {
    const error = errors[field];
    return error
      ? t(`crowdfunding.detail.delivery.error.${error}` as MessageKey, {
          max: field === 'note' ? MAX_NOTE : MAX_TRACKING,
        })
      : undefined;
  };

  return (
    <Card testID="delivery-form" strong>
      <Text variant="heading">{t('crowdfunding.detail.delivery.title')}</Text>
      <Text tone="secondary">{t('crowdfunding.detail.delivery.intro')}</Text>
      <TextField
        label={t('crowdfunding.detail.delivery.field.note')}
        value={note}
        onChangeText={(text) => {
          setNote(text);
          if (errors.note) setErrors((current) => ({ ...current, note: undefined }));
        }}
        onBlur={() => {
          const result = validateDelivery(note, tracking);
          setErrors((current) => ({
            ...current,
            note: result.ok ? undefined : result.errors.note,
          }));
        }}
        error={errorText('note')}
        multiline
        maxLength={MAX_NOTE}
        testID="field-note"
      />
      <TextField
        label={t('crowdfunding.detail.delivery.field.tracking')}
        value={tracking}
        onChangeText={(text) => {
          setTracking(text);
          if (errors.tracking) setErrors((current) => ({ ...current, tracking: undefined }));
        }}
        error={errorText('tracking')}
        maxLength={MAX_TRACKING}
        testID="field-tracking"
      />
      {busy.kind === 'failed' ? <Alert testID="delivery-error" text={t(busy.messageKey)} /> : null}
      <Button
        label={t('crowdfunding.detail.delivery.action')}
        onPress={() => void submit()}
        loading={busy.kind === 'busy'}
        testID="declare-delivery"
      />
    </Card>
  );
}
