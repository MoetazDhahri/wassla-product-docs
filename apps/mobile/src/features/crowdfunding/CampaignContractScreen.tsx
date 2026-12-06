import { useCallback, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { FEE_RATE_PERCENT, MIN_FEE_MINOR } from '@wassla/domain';
import { Button, Screen, StatusChip, Text, color, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { formatDate, formatDateTime, formatMoney } from '../../lib/money-input';
import { useResource } from '../../lib/useResource';
import { Alert, Card, Row } from '../buyer/BuyerBits';
import { fetchContract, type ContractEvent, type EscrowContract } from './campaign-api';
import { campaignStateLook } from './progress';

const RULES: readonly MessageKey[] = [
  'crowdfunding.contract.rule.held',
  'crowdfunding.contract.rule.deadline',
  'crowdfunding.contract.rule.delivery',
  'crowdfunding.contract.rule.fee',
  'crowdfunding.contract.rule.cancel',
];

/** The seven states a campaign can be in, in the order a campaign moves through them. */
const STATES = ['DRAFT', 'ACTIVE', 'FUNDED', 'SETTLED', 'FAILED', 'REFUNDED', 'CANCELLED'] as const;

const EVENT_LABEL: Record<string, MessageKey> = {
  'contract.created': 'crowdfunding.contract.event.created',
  'contract.activated': 'crowdfunding.contract.event.activated',
  'contract.pledge.captured': 'crowdfunding.contract.event.pledged',
  'contract.funded': 'crowdfunding.contract.event.funded',
  'contract.failed': 'crowdfunding.contract.event.failed',
  'contract.delivery.declared': 'crowdfunding.contract.event.deliveryDeclared',
  'contract.delivery.approved': 'crowdfunding.contract.event.deliveryApproved',
  'contract.settled': 'crowdfunding.contract.event.settled',
  'contract.released': 'crowdfunding.contract.event.settled',
  'contract.refunded': 'crowdfunding.contract.event.refunded',
  'contract.cancelled': 'crowdfunding.contract.event.cancelled',
};

const PARTY: Record<string, MessageKey> = {
  CREATOR: 'crowdfunding.contract.party.CREATOR',
  PLATFORM: 'crowdfunding.contract.party.PLATFORM',
  BACKER: 'crowdfunding.contract.party.BACKER',
};

const ACTOR: Record<string, MessageKey> = {
  CREATOR: 'crowdfunding.contract.actor.CREATOR',
  BACKER: 'crowdfunding.contract.actor.BACKER',
  PLATFORM: 'crowdfunding.contract.actor.PLATFORM',
  SYSTEM: 'crowdfunding.contract.actor.SYSTEM',
};

const MILESTONE: Record<string, MessageKey> = {
  PENDING: 'crowdfunding.contract.milestone.PENDING',
  APPROVED: 'crowdfunding.contract.milestone.APPROVED',
  RELEASED: 'crowdfunding.contract.milestone.RELEASED',
};

/** A value the app does not know degrades to a neutral label instead of a crash. */
export function eventLabelKey(type: string): MessageKey {
  return EVENT_LABEL[type] ?? 'crowdfunding.contract.event.unknown';
}

/**
 * The terms of a campaign in plain words (goal-or-refund rules, fee, states), plus the saved
 * terms of this campaign. It reads `GET /v1/campaigns/{id}/contract` only. It never talks to
 * the smart contract in `packages/contracts`, which is not wired to the app, the API or payments.
 */
export function CampaignContractScreen({
  campaignId,
  onBack,
}: {
  campaignId: string;
  onBack: () => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const contract = useResource<{ contract: EscrowContract; events: ContractEvent[] }>(
    useCallback(async () => {
      const result = await fetchContract(client, campaignId, langRef.current);
      return result.ok
        ? { ok: true as const, value: { contract: result.contract, events: result.events } }
        : {
            ok: false as const,
            messageKey: result.messageKey,
            unauthenticated: result.unauthenticated,
          };
    }, [client, campaignId]),
  );
  const fee = { rate: FEE_RATE_PERCENT, min: formatMoney(MIN_FEE_MINOR, 'EUR', lang) };

  return (
    <Screen>
      <Button
        label={t('crowdfunding.contract.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-campaign"
      />
      <Text variant="title-l">{t('crowdfunding.contract.title')}</Text>
      <Text tone="secondary">{t('crowdfunding.contract.intro')}</Text>
      <Card testID="contract-honest">
        <Text tone="secondary">{t('crowdfunding.contract.honest')}</Text>
      </Card>

      <Card testID="contract-rules">
        <Text variant="heading">{t('crowdfunding.contract.rules.title')}</Text>
        {RULES.map((key) => (
          <Text key={key} tone="secondary">
            {t(key, fee)}
          </Text>
        ))}
      </Card>

      <Card testID="contract-states">
        <Text variant="heading">{t('crowdfunding.contract.states.title')}</Text>
        {STATES.map((state) => (
          <Text key={state} tone="secondary">
            {t(`crowdfunding.contract.states.${state}` as MessageKey)}
          </Text>
        ))}
      </Card>

      {contract.state.kind === 'loading' ? (
        <View
          testID="contract-loading"
          accessibilityRole="progressbar"
          style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
        >
          <ActivityIndicator color={color.actionPrimary} />
          <Text tone="secondary">{t('crowdfunding.contract.loading')}</Text>
        </View>
      ) : null}
      {contract.state.kind === 'failed' ? (
        <View style={{ gap: space.s3 }}>
          <Alert testID="contract-error" text={t(contract.state.messageKey)} />
          <Button
            label={t('crowdfunding.action.retry')}
            variant="secondary"
            onPress={() => void contract.reload()}
            testID="retry-contract"
          />
        </View>
      ) : null}
      {contract.state.kind === 'ready' ? (
        <Current contract={contract.state.value.contract} events={contract.state.value.events} />
      ) : null}
    </Screen>
  );
}

function Current({ contract, events }: { contract: EscrowContract; events: ContractEvent[] }) {
  const { t, lang } = useI18n();
  const look = campaignStateLook(contract.state);
  const history = [...events].sort((a, b) => a.sequence - b.sequence);
  const money = (minor: number) => formatMoney(minor, contract.currency, lang);

  return (
    <>
      <Card testID="contract-current" strong>
        <Text variant="heading">{t('crowdfunding.contract.current.title')}</Text>
        <StatusChip
          label={t(look.labelKey)}
          tone={look.tone}
          glyph={look.glyph}
          testID="contract-state"
        />
        <Row label={t('crowdfunding.contract.row.goal')} value={money(contract.goal_minor)} />
        <Row label={t('crowdfunding.contract.row.funded')} value={money(contract.funded_minor)} />
        <Row
          label={t('crowdfunding.contract.row.fee', { rate: contract.fee_bps / 100 })}
          value={money(contract.fee_minor)}
          testID="contract-fee"
        />
        <Row
          label={t('crowdfunding.contract.row.net')}
          value={money(contract.net_minor)}
          strong
          testID="contract-net"
        />
        <Row
          label={t('crowdfunding.contract.row.deadline')}
          value={formatDate(contract.deadline, lang)}
        />
        <Row
          label={t('crowdfunding.contract.row.version')}
          value={String(contract.contract_version)}
        />
        <Row label={t('crowdfunding.contract.row.hash')} value={contract.terms_hash} />
      </Card>

      <Card testID="contract-parties">
        <Text variant="heading">{t('crowdfunding.contract.parties.title')}</Text>
        {contract.parties.map((party, index) => (
          <Row
            key={`${party.role}-${index}`}
            label={t(PARTY[party.role] ?? 'crowdfunding.contract.party.BACKER')}
            value={party.label}
          />
        ))}
      </Card>

      {contract.milestones.length > 0 ? (
        <Card testID="contract-milestones">
          <Text variant="heading">{t('crowdfunding.contract.milestone.title')}</Text>
          {contract.milestones.map((milestone) => (
            <View key={milestone.sequence} style={{ gap: space.s1 }}>
              <Row
                label={t(MILESTONE[milestone.status] ?? 'crowdfunding.contract.milestone.PENDING')}
                value={money(milestone.amount_minor)}
              />
              {milestone.approved_at ? (
                <Text variant="caption" tone="muted">
                  {formatDateTime(milestone.approved_at, lang)}
                </Text>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      {history.length > 0 ? (
        <Card testID="contract-history">
          <Text variant="heading">{t('crowdfunding.contract.history.title')}</Text>
          {history.map((event) => (
            <View key={event.sequence} testID={`event-${event.sequence}`} style={{ gap: space.s1 }}>
              <Text>{t(eventLabelKey(event.type))}</Text>
              <Text variant="caption" tone="muted">
                {formatDateTime(event.occurred_at, lang)} ·{' '}
                {t(ACTOR[event.actor_type] ?? 'crowdfunding.contract.actor.SYSTEM')}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
    </>
  );
}
