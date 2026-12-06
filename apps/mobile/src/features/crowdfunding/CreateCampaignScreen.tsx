import { useRef, useState } from 'react';
import { View } from 'react-native';
import { FEE_RATE_PERCENT, MIN_FEE_MINOR, computeFee } from '@wassla/domain';
import { Button, ChipTabs, Screen, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatEuro, parseMoneyInput } from '../../lib/money-input';
import {
  canPickPhotos,
  defaultPhotoPicker,
  uploadPhoto,
  type PhotoPicker,
  type PickedPhoto,
} from '../../lib/uploads';
import { Alert, Card, Row } from '../buyer/BuyerBits';
import { createCampaign, type Campaign } from './campaign-api';
import {
  MAX_REWARD,
  MAX_STORY,
  MAX_TITLE,
  MIN_GOAL_MINOR,
  dateInDays,
  emptyCampaign,
  validateCampaign,
  validateCampaignField,
  type CampaignError,
  type CampaignField,
  type CampaignValues,
} from './validate';

type Status =
  { kind: 'editing' } | { kind: 'submitting' } | { kind: 'failed'; messageKey: MessageKey };

type Cover =
  | { kind: 'none' }
  | { kind: 'uploading' }
  | { kind: 'done' }
  | { kind: 'failed'; messageKey: MessageKey };

const SHORTCUT_DAYS = [14, 30, 60] as const;

/** Create campaign: title, story, goal, deadline, reward and an optional cover photo. */
export function CreateCampaignScreen({
  onCreated,
  onBack,
  pickPhoto = defaultPhotoPicker,
  now,
}: {
  /** The new campaign is a draft; the route opens its detail page. */
  onCreated: (campaign: Campaign) => void;
  onBack?: () => void;
  pickPhoto?: PhotoPicker;
  now?: Date;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const clock = now ?? new Date();
  const [values, setValues] = useState<CampaignValues>(() => emptyCampaign(clock));
  const [errors, setErrors] = useState<Partial<Record<CampaignField, CampaignError>>>({});
  const [status, setStatus] = useState<Status>({ kind: 'editing' });
  const [cover, setCover] = useState<Cover>({ kind: 'none' });
  // One key per payload: a retry of the same form reuses it, so a lost answer never makes two campaigns.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const coverKey = useRef(newIdempotencyKey());

  const minGoal = formatEuro(MIN_GOAL_MINOR, lang);
  const goal = parseMoneyInput(values.goal);
  const preview =
    goal.ok && goal.minor >= MIN_GOAL_MINOR
      ? { goal: goal.minor, fee: computeFee(goal.minor), net: goal.minor - computeFee(goal.minor) }
      : null;

  const set = (field: CampaignField) => (text: string) => {
    setValues((current) => ({ ...current, [field]: text }));
    // An error clears as soon as the seller starts fixing it.
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
  };
  const check = (field: CampaignField) => () =>
    setErrors((current) => ({
      ...current,
      [field]: validateCampaignField(field, values, clock),
    }));
  const errorText = (field: CampaignField): string | undefined => {
    const error = errors[field];
    if (!error) return undefined;
    const max = { title: MAX_TITLE, story: MAX_STORY, reward: MAX_REWARD }[field as 'title'];
    return t(`crowdfunding.create.error.${error}` as MessageKey, { min: minGoal, max: max ?? 0 });
  };

  const choosePhoto = async () => {
    let photo: PickedPhoto | null;
    try {
      photo = await pickPhoto();
    } catch {
      photo = null;
    }
    if (!photo) return;
    setCover({ kind: 'uploading' });
    const result = await uploadPhoto(client, photo, 'campaign_cover', { key: coverKey.current });
    if (result.ok) {
      setCover({ kind: 'done' });
    } else {
      setCover({ kind: 'failed', messageKey: result.messageKey });
    }
  };

  const submit = async () => {
    const result = validateCampaign(values, clock);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const fingerprint = JSON.stringify(result.body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setStatus({ kind: 'submitting' });
    const outcome = await createCampaign(client, result.body, attempt.current.key, lang);
    if (outcome.ok) {
      setStatus({ kind: 'editing' });
      onCreated(outcome.campaign);
    } else if (outcome.unauthenticated) {
      signOut();
    } else {
      setStatus({ kind: 'failed', messageKey: outcome.messageKey });
    }
  };

  const photoAvailable = canPickPhotos || pickPhoto !== defaultPhotoPicker;

  return (
    <Screen>
      {onBack ? (
        <Button
          label={t('crowdfunding.detail.back')}
          variant="quiet"
          onPress={onBack}
          testID="back-to-campaigns"
        />
      ) : null}
      <Text variant="title-l">{t('crowdfunding.create.title')}</Text>
      <Text tone="secondary">{t('crowdfunding.create.intro')}</Text>

      <TextField
        label={t('crowdfunding.create.field.title')}
        value={values.title}
        onChangeText={set('title')}
        onBlur={check('title')}
        error={errorText('title')}
        maxLength={MAX_TITLE}
        testID="field-title"
      />
      <TextField
        label={t('crowdfunding.create.field.story')}
        hint={t('crowdfunding.create.field.story.hint')}
        value={values.story}
        onChangeText={set('story')}
        onBlur={check('story')}
        error={errorText('story')}
        multiline
        maxLength={MAX_STORY}
        testID="field-story"
      />
      <TextField
        label={t('crowdfunding.create.field.goal')}
        hint={t('crowdfunding.create.field.goal.hint', { min: minGoal })}
        value={values.goal}
        onChangeText={set('goal')}
        onBlur={check('goal')}
        error={errorText('goal')}
        suffix="€"
        keyboardType="decimal-pad"
        testID="field-goal"
      />
      <TextField
        label={t('crowdfunding.create.field.deadline')}
        hint={t('crowdfunding.create.field.deadline.hint')}
        value={values.deadline}
        onChangeText={set('deadline')}
        onBlur={check('deadline')}
        error={errorText('deadline')}
        maxLength={10}
        testID="field-deadline"
      />
      <ChipTabs
        testID="deadline-shortcut"
        accessibilityLabel={t('crowdfunding.create.deadline.shortcuts')}
        items={SHORTCUT_DAYS.map((days) => ({
          key: String(days),
          label: t('crowdfunding.create.deadline.days', { days }),
        }))}
        active={
          SHORTCUT_DAYS.map(String).find(
            (days) => values.deadline === dateInDays(Number(days), clock),
          ) ?? ''
        }
        onSelect={(days) => {
          set('deadline')(dateInDays(Number(days), clock));
        }}
      />
      <TextField
        label={t('crowdfunding.create.field.reward')}
        hint={t('crowdfunding.create.field.reward.hint')}
        value={values.reward}
        onChangeText={set('reward')}
        onBlur={check('reward')}
        error={errorText('reward')}
        multiline
        maxLength={MAX_REWARD}
        testID="field-reward"
      />

      <View style={{ gap: space.s2 }}>
        <Text variant="label">{t('crowdfunding.create.cover.title')}</Text>
        {photoAvailable ? (
          <Button
            label={t(
              cover.kind === 'done'
                ? 'crowdfunding.create.cover.retake'
                : 'crowdfunding.create.cover.pick',
            )}
            variant="secondary"
            onPress={() => void choosePhoto()}
            loading={cover.kind === 'uploading'}
            testID="pick-cover"
          />
        ) : (
          <Text tone="secondary" testID="cover-unavailable">
            {t('upload.unavailable')}
          </Text>
        )}
        {cover.kind === 'uploading' ? (
          <Text tone="secondary">{t('upload.status.uploading')}</Text>
        ) : null}
        {cover.kind === 'done' ? (
          <Text tone="secondary" testID="cover-done">
            ✓ {t('upload.status.done')}
          </Text>
        ) : null}
        {cover.kind === 'failed' ? <Alert testID="cover-error" text={t(cover.messageKey)} /> : null}
        <Text variant="caption" tone="muted">
          {t('crowdfunding.create.cover.note')}
        </Text>
      </View>

      {preview ? (
        <Card testID="amounts-preview" strong>
          <Row
            label={t('crowdfunding.create.preview.goal')}
            value={formatEuro(preview.goal, lang)}
          />
          <Row
            label={t('crowdfunding.create.preview.fee', {
              rate: FEE_RATE_PERCENT,
              min: formatEuro(MIN_FEE_MINOR, lang),
            })}
            value={formatEuro(preview.fee, lang)}
          />
          <Row
            testID="preview-net"
            label={t('crowdfunding.create.preview.youReceive')}
            value={formatEuro(preview.net, lang)}
            strong
          />
        </Card>
      ) : null}

      {status.kind === 'failed' ? (
        <Alert testID="submit-error" text={t(status.messageKey)} />
      ) : null}

      <Button
        label={t('crowdfunding.create.action.create')}
        onPress={() => void submit()}
        loading={status.kind === 'submitting'}
        testID="create-campaign"
      />
    </Screen>
  );
}
