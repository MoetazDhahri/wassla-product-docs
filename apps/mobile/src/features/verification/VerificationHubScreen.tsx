import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, StatusChip, Text, color, radius, space, type ChipTone } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate, formatEuro } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import {
  fetchIsSimulation,
  fetchKycStatus,
  fetchLimits,
  submitKyc,
  type KycChecklistItem,
  type KycDocumentKind,
  type KycLevel,
  type KycStatus,
  type Limits,
} from './kyc-api';
import { LEVEL_LIMITS } from './level-limits';
import { rejectMessage } from './reject-reason';
import { Alert, BlockError, Card, Fact, Loading, Note } from './ui';

export type VerificationStep = 'id' | 'selfie' | 'bank' | 'proof';

/** Which screen collects each kind of document. */
export function stepForKind(kind: KycDocumentKind): VerificationStep {
  if (kind === 'ID_FRONT' || kind === 'ID_BACK') return 'id';
  if (kind === 'SELFIE') return 'selfie';
  if (kind === 'RIB') return 'bank';
  return 'proof';
}

const LEVELS: readonly string[] = ['L0', 'L1', 'L2', 'L3'];
const KINDS: readonly string[] = [
  'ID_FRONT',
  'ID_BACK',
  'SELFIE',
  'RIB',
  'COMPANY_DOCUMENT',
  'ACTIVITY_PROOF',
];
const STATES: readonly string[] = ['MISSING', 'UPLOADED', 'ACCEPTED', 'REJECTED'];
const REVIEWS: readonly string[] = [
  'NOT_STARTED',
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
];

/** An unknown value from the server becomes a neutral label, never a crash. */
function known(prefix: string, value: string, list: readonly string[], fallback: string) {
  return (list.includes(value) ? `${prefix}.${value}` : fallback) as MessageKey;
}

const STATE_LOOK: Record<string, { tone: ChipTone; glyph: string }> = {
  MISSING: { tone: 'neutral', glyph: '○' },
  UPLOADED: { tone: 'warning', glyph: '…' },
  ACCEPTED: { tone: 'success', glyph: '✓' },
  REJECTED: { tone: 'danger', glyph: '!' },
};

/**
 * SC-05 Verification hub: level, limits now and at the next level, what the next level needs and
 * the review status. The status and the limits load separately, so one failing leaves the other.
 */
export function VerificationHubScreen({
  onOpenStep,
  onBack,
}: {
  /** Opens the screen that collects a document. `kind` lets the ID screen start at the back. */
  onOpenStep?: (step: VerificationStep, kind?: KycDocumentKind) => void;
  onBack?: () => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const { signOut } = useSession();
  const status = useResource(useCallback(() => fetchKycStatus(client, lang), [client, lang]));
  const limits = useResource(useCallback(() => fetchLimits(client), [client]));
  const [simulation, setSimulation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const submitKey = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchIsSimulation(client).then((value) => {
      if (alive) setSimulation(value);
    });
    return () => {
      alive = false;
    };
  }, [client]);

  const send = async () => {
    submitKey.current ??= newIdempotencyKey();
    setBusy(true);
    setSubmitError(null);
    const result = await submitKyc(client, submitKey.current, lang);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setSubmitError(result.messageKey);
      return;
    }
    submitKey.current = null;
    status.set(result.value);
  };

  return (
    <Screen>
      <Text variant="title-l" accessibilityRole="header">
        {t('verification.hub.title')}
      </Text>
      <Text tone="secondary">{t('verification.hub.intro')}</Text>
      {simulation ? <Note text={t('verification.review.sandbox')} testID="hub-sandbox" /> : null}

      {status.state.kind === 'loading' ? (
        <Loading testID="status-loading" text={t('verification.loading')} />
      ) : null}
      {status.state.kind === 'failed' ? (
        <BlockError
          testID="status"
          messageKey={status.state.messageKey}
          onRetry={() => void status.reload()}
        />
      ) : null}

      {status.state.kind === 'ready' ? (
        <StatusBlocks
          status={status.state.value}
          busy={busy}
          submitError={submitError}
          onSubmit={() => void send()}
          onOpenStep={onOpenStep}
        />
      ) : null}

      <Card title={t('verification.limits.title')} testID="limits-card">
        {limits.state.kind === 'loading' ? (
          <Loading testID="limits-loading" text={t('verification.loading')} />
        ) : null}
        {limits.state.kind === 'failed' ? (
          <BlockError
            testID="limits"
            messageKey={limits.state.messageKey}
            onRetry={() => void limits.reload()}
          />
        ) : null}
        {limits.state.kind === 'ready' ? (
          <LimitsBody
            limits={limits.state.value}
            nextLevel={status.state.kind === 'ready' ? status.state.value.next_level : undefined}
            lang={lang}
          />
        ) : null}
      </Card>

      {onBack ? (
        <Button
          label={t('verification.action.back')}
          variant="quiet"
          onPress={onBack}
          testID="hub-back"
        />
      ) : null}
    </Screen>
  );
}

function StatusBlocks({
  status,
  busy,
  submitError,
  onSubmit,
  onOpenStep,
}: {
  status: KycStatus;
  busy: boolean;
  submitError: MessageKey | null;
  onSubmit: () => void;
  onOpenStep: ((step: VerificationStep, kind?: KycDocumentKind) => void) | undefined;
}) {
  const { t, lang } = useI18n();
  const levelKnown = LEVELS.includes(status.level);
  const nextTodo = status.checklist.find((i) => i.state === 'MISSING' || i.state === 'REJECTED');
  const allAdded =
    status.checklist.length > 0 &&
    status.checklist.every((i) => i.state === 'UPLOADED' || i.state === 'ACCEPTED');
  const canSubmit = allAdded && ['NOT_STARTED', 'DRAFT', 'REJECTED'].includes(status.review_status);
  const reviewKey = known(
    'verification.review',
    status.review_status,
    REVIEWS,
    'verification.review.unknown',
  );
  const reviewTone: ChipTone =
    status.review_status === 'APPROVED'
      ? 'success'
      : status.review_status === 'REJECTED'
        ? 'danger'
        : status.review_status === 'SUBMITTED' || status.review_status === 'UNDER_REVIEW'
          ? 'warning'
          : 'neutral';

  return (
    <>
      <Card testID="level-card">
        <Text tone="secondary">{t('verification.hub.yourLevel')}</Text>
        <Text variant="title" testID="hub-level">
          {levelKnown
            ? t('verification.level.name', { level: status.level.replace('L', '') })
            : t('verification.level.unknown')}
        </Text>
        {levelKnown ? (
          <Text tone="secondary">{t(`verification.level.${status.level}` as MessageKey)}</Text>
        ) : null}
      </Card>

      <Card title={t('verification.review.title')} testID="review-card">
        <StatusChip
          label={t(reviewKey)}
          tone={reviewTone}
          glyph={reviewTone === 'success' ? '✓' : reviewTone === 'danger' ? '!' : '…'}
          testID="review-status"
        />
        {status.submitted_at ? (
          <Text variant="caption" tone="muted">
            {t('verification.review.sentAt', { date: formatDate(status.submitted_at, lang) })}
          </Text>
        ) : null}
      </Card>

      <Card
        title={
          status.next_level
            ? t('verification.checklist.title', { level: status.next_level.replace('L', '') })
            : t('verification.limits.top')
        }
        testID="checklist-card"
      >
        {status.checklist.length === 0 ? (
          <Text tone="secondary" testID="checklist-empty">
            {t('verification.checklist.empty')}
          </Text>
        ) : (
          status.checklist.map((item) => (
            <ChecklistRow key={item.kind} item={item} onOpenStep={onOpenStep} />
          ))
        )}
        {submitError ? <Alert testID="submit-error" text={t(submitError)} /> : null}
        {nextTodo ? (
          <Button
            label={t('verification.action.continue')}
            onPress={() => onOpenStep?.(stepForKind(nextTodo.kind), nextTodo.kind)}
            testID="continue-verification"
          />
        ) : canSubmit ? (
          <Button
            label={t('verification.action.submit')}
            loading={busy}
            onPress={onSubmit}
            testID="submit-kyc"
          />
        ) : null}
      </Card>
    </>
  );
}

function ChecklistRow({
  item,
  onOpenStep,
}: {
  item: KycChecklistItem;
  onOpenStep: ((step: VerificationStep, kind?: KycDocumentKind) => void) | undefined;
}) {
  const { t } = useI18n();
  const look = STATE_LOOK[item.state] ?? { tone: 'neutral' as const, glyph: '?' };
  const rejected = item.state === 'REJECTED';
  const todo = item.state === 'MISSING';
  return (
    <View
      testID={`checklist-${item.kind}`}
      style={{
        gap: space.s2,
        paddingBottom: space.s3,
        borderBottomWidth: 1,
        borderBottomColor: color.borderSubtle,
      }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
        <View style={{ flex: 1 }}>
          <Text>
            {t(known('verification.kind', item.kind, KINDS, 'verification.kind.unknown'))}
          </Text>
        </View>
        <StatusChip
          label={t(known('verification.state', item.state, STATES, 'verification.state.unknown'))}
          tone={look.tone}
          glyph={look.glyph}
        />
      </View>
      {rejected ? (
        <View
          style={{
            padding: space.s3,
            borderRadius: radius.md,
            backgroundColor: color.dangerBackground,
          }}
        >
          <Text tone="danger" testID={`reason-${item.kind}`}>
            {t(rejectMessage(item.reject_reason_key, item.kind))}
          </Text>
        </View>
      ) : null}
      {rejected || todo ? (
        <Button
          label={rejected ? t('upload.action.retake') : t('verification.action.add')}
          variant="secondary"
          onPress={() => onOpenStep?.(stepForKind(item.kind), item.kind)}
          testID={`open-${item.kind}`}
        />
      ) : null}
    </View>
  );
}

function LimitsBody({
  limits,
  nextLevel,
  lang,
}: {
  limits: Limits;
  nextLevel: KycLevel | null | undefined;
  lang: 'ar-TN' | 'fr' | 'en';
}) {
  const { t } = useI18n();
  const next = nextLevel ? LEVEL_LIMITS[nextLevel] : undefined;
  return (
    <>
      <Text tone="secondary">{t('verification.limits.current')}</Text>
      {limits.per_order_minor === 0 ? (
        <Text testID="limits-none">{t('verification.limits.none')}</Text>
      ) : (
        <View testID="limits-current" style={{ gap: space.s2 }}>
          <Fact
            label={t('verification.limits.perOrder')}
            value={formatEuro(limits.per_order_minor, lang)}
          />
          <Fact
            label={t('verification.limits.monthly')}
            value={formatEuro(limits.monthly_minor, lang)}
          />
          <Fact
            label={t('verification.limits.used')}
            value={formatEuro(limits.used_this_month_minor, lang)}
          />
        </View>
      )}
      {nextLevel && next ? (
        <View testID="limits-next" style={{ gap: space.s2 }}>
          <Text tone="secondary">
            {t('verification.limits.next', { level: nextLevel.replace('L', '') })}
          </Text>
          <Fact
            label={t('verification.limits.perOrder')}
            value={formatEuro(next.perOrderMinor, lang)}
          />
          <Fact
            label={t('verification.limits.monthly')}
            value={formatEuro(next.monthlyMinor, lang)}
          />
        </View>
      ) : nextLevel === null ? (
        <Text tone="secondary" testID="limits-top">
          {t('verification.limits.top')}
        </Text>
      ) : null}
    </>
  );
}
