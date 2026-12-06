import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { messages, type MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDateTime, formatMoney } from '../../lib/money-input';
import { Alert, Fact, FailedBlock, Loading, Notice, Panel, useNow } from '../cards/bits';
import { StepUpSheet, type BiometricSigner } from '../cards/StepUpSheet';
import type { ApiFailure } from '../cards/api-result';
import {
  confirmProposal,
  fetchCategories,
  fetchProposal,
  rejectProposal,
  updateProposal,
  type BookCategory,
  type Proposal,
} from './assistant-api';
import {
  confirmVerbKey,
  draftKindKey,
  draftQuestion,
  formFromParameters,
  isDirty,
  isEditable,
  isLowConfidence,
  parametersFromForm,
  questionAmount,
  validateField,
  type DraftErrors,
  type DraftForm,
} from './draft-fields';

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; proposal: Proposal }
  | { kind: 'failed'; messageKey: MessageKey };

/**
 * Review and confirm a draft (SC-37): the gate in front of anything the assistant or a voice note
 * prepared. Every understood field can be edited, low-confidence fields are marked, a question
 * comes first when confidence is under 0.80 or an amount is above 1,000 TND, and the button names
 * the result. Nothing is saved until the seller taps it (BR-AI-01, BR-AI-03).
 */
export function DraftReviewScreen({
  proposalId,
  heard,
  onClose,
  onOpenResult,
  signBiometric,
}: {
  proposalId: string;
  /** What the assistant heard or read, when the draft came from a voice note. */
  heard?: string;
  /** Leaves the screen: after cancel, or when there is nothing left to do here. */
  onClose: () => void;
  /** Opens the thing that was just saved (a link, an entry). */
  onOpenResult?: (result: NonNullable<Proposal['result']>) => void;
  signBiometric?: BiometricSigner;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const now = useNow(30_000);

  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [form, setForm] = useState<DraftForm>({});
  const [errors, setErrors] = useState<DraftErrors>({});
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null);
  const [categories, setCategories] = useState<BookCategory[] | null>(null);
  const [busy, setBusy] = useState<'update' | 'confirm' | 'reject' | null>(null);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [expiredByServer, setExpiredByServer] = useState(false);
  const [needsStepUp, setNeedsStepUp] = useState(false);
  const alive = useRef(true);
  const updateAttempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const confirmAttempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const rejectKey = useRef(newIdempotencyKey());

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const show = useCallback((proposal: Proposal) => {
    setLoad({ kind: 'ready', proposal });
    setForm(formFromParameters(proposal.parameters));
    setErrors({});
    setAnswer(null);
  }, []);

  const reload = useCallback(async () => {
    setLoad({ kind: 'loading' });
    const result = await fetchProposal(client, lang, proposalId);
    if (!alive.current) return;
    if (result.ok) show(result.value);
    else if (result.unauthenticated) signOut();
    else setLoad({ kind: 'failed', messageKey: result.messageKey });
  }, [client, lang, proposalId, show, signOut]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const isEntry = load.kind === 'ready' && load.proposal.parameters.kind === 'record_entry';
  useEffect(() => {
    if (!isEntry) return;
    void fetchCategories(client, lang).then((result) => {
      if (alive.current && result.ok) setCategories(result.value);
    });
  }, [isEntry, client, lang]);

  const fail = (failure: ApiFailure, fallback?: MessageKey) => {
    if (failure.unauthenticated) {
      signOut();
      return;
    }
    if (failure.code === 'step_up_required') {
      setNeedsStepUp(true);
      return;
    }
    if (failure.status === 409) {
      setExpiredByServer(true);
      return;
    }
    if (failure.status === 422) {
      setProblem('cards.draft.error.rule');
      return;
    }
    setProblem(fallback && !failure.offline ? fallback : failure.messageKey);
  };

  if (load.kind === 'loading') {
    return (
      <Screen>
        <Text variant="title-l">{t('cards.draft.title')}</Text>
        <Loading testID="draft-loading" text={t('cards.draft.loading')} />
      </Screen>
    );
  }
  if (load.kind === 'failed') {
    return (
      <Screen>
        <Text variant="title-l">{t('cards.draft.title')}</Text>
        <FailedBlock
          messageKey={load.messageKey}
          onRetry={() => void reload()}
          testID="draft-error"
        />
        <Button
          label={t('cards.draft.action.close')}
          variant="quiet"
          onPress={onClose}
          testID="draft-close"
        />
      </Screen>
    );
  }

  const proposal = load.proposal;
  const parameters = proposal.parameters;
  const expired =
    expiredByServer ||
    proposal.status === 'EXPIRED' ||
    (proposal.status === 'PENDING' && new Date(proposal.expires_at).getTime() <= now);

  // The draft already has an outcome: say it and offer the way out.
  if (proposal.status !== 'PENDING' || expired) {
    const key: MessageKey = expired
      ? 'cards.draft.state.expired'
      : proposal.status === 'EXECUTED'
        ? 'cards.draft.state.executed'
        : proposal.status === 'REJECTED'
          ? 'cards.draft.state.rejected'
          : 'cards.draft.state.failed';
    const saved = proposal.status === 'EXECUTED' && !expired;
    const statusKey: MessageKey = expired
      ? 'cards.draft.status.EXPIRED'
      : proposal.status === 'EXECUTED'
        ? 'cards.draft.status.EXECUTED'
        : proposal.status === 'REJECTED'
          ? 'cards.draft.status.REJECTED'
          : 'cards.draft.status.FAILED';
    return (
      <Screen>
        <Text variant="title-l">{t('cards.draft.title')}</Text>
        <Panel testID="draft-outcome">
          <StatusChip
            label={t(statusKey)}
            tone={saved ? 'success' : proposal.status === 'FAILED' ? 'danger' : 'neutral'}
            glyph={saved ? '✓' : proposal.status === 'FAILED' ? '!' : '○'}
          />
          <Text testID="draft-outcome-text">{t(key)}</Text>
        </Panel>
        {saved && proposal.result && onOpenResult ? (
          <Button
            label={t('cards.draft.action.openResult')}
            onPress={() => onOpenResult(proposal.result!)}
            testID="draft-open-result"
          />
        ) : null}
        <Button
          label={t('cards.draft.action.close')}
          variant={saved ? 'secondary' : 'primary'}
          onPress={onClose}
          testID="draft-close"
        />
      </Screen>
    );
  }

  const editable = isEditable(parameters);
  const dirty = editable && isDirty(parameters, form);
  const question = draftQuestion(proposal);
  const asked = question ? questionAmount(parameters) : null;
  const formValid = parametersFromForm(parameters, form).ok;
  const verb = t(confirmVerbKey(parameters));
  const blockedByQuestion = question !== null && answer !== 'yes';

  const setField = (field: string, value: string) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    // Blur-first: an error clears as soon as the value is valid.
    if (errors[field] && validateField(parameters, field, value) === null) {
      setErrors((previous) => {
        const next = { ...previous };
        delete next[field];
        return next;
      });
    }
  };
  const blurField = (field: string) => {
    const message = validateField(parameters, field, form[field] ?? '');
    setErrors((previous) => {
      const next = { ...previous };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });
  };

  const update = async () => {
    const built = parametersFromForm(parameters, form);
    if (!built.ok) {
      setErrors(built.errors);
      return;
    }
    const fingerprint = JSON.stringify(built.parameters);
    if (updateAttempt.current?.fingerprint !== fingerprint) {
      updateAttempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy('update');
    setProblem(null);
    const result = await updateProposal(
      client,
      lang,
      proposal.id,
      built.parameters,
      updateAttempt.current.key,
    );
    if (!alive.current) return;
    setBusy(null);
    if (!result.ok) {
      fail(result);
      return;
    }
    updateAttempt.current = null;
    // The server recomputed fee and net: what it holds is what the screen shows.
    show(result.value);
  };

  const confirm = async (grant?: string) => {
    const fingerprint = `${proposal.id}|${grant ?? ''}`;
    if (confirmAttempt.current?.fingerprint !== fingerprint) {
      confirmAttempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy('confirm');
    setProblem(null);
    setNeedsStepUp(false);
    const result = await confirmProposal(
      client,
      lang,
      proposal.id,
      confirmAttempt.current.key,
      grant,
    );
    if (!alive.current) return;
    setBusy(null);
    if (!result.ok) {
      fail(result);
      return;
    }
    confirmAttempt.current = null;
    setLoad({ kind: 'ready', proposal: result.value });
  };

  const onConfirmPress = () => {
    if (proposal.requires_step_up) setNeedsStepUp(true);
    else void confirm();
  };

  const cancel = async () => {
    setBusy('reject');
    setProblem(null);
    const result = await rejectProposal(client, lang, proposal.id, rejectKey.current);
    if (!alive.current) return;
    setBusy(null);
    if (!result.ok) {
      if (result.status === 409) setExpiredByServer(true);
      else fail(result);
      return;
    }
    onClose();
  };

  const categoryLabel = (category: BookCategory): string =>
    (messages[lang] as Record<string, string>)[category.label_key] ?? category.code;

  return (
    <Screen>
      <Text variant="title-l">{t('cards.draft.title')}</Text>
      <Text tone="secondary">{t(draftKindKey(parameters))}</Text>

      {heard ? (
        <Panel title={t('cards.draft.heard')} testID="draft-heard">
          <Text>{heard}</Text>
        </Panel>
      ) : null}

      {needsStepUp ? (
        <StepUpSheet
          purpose="assistant_confirm"
          onGranted={(grant) => void confirm(grant)}
          onCancel={() => setNeedsStepUp(false)}
          {...(signBiometric ? { signBiometric } : {})}
        />
      ) : null}

      <Panel testID="draft-fields">
        {parameters.kind === 'create_link' ? (
          <>
            <Field
              proposal={proposal}
              name="title"
              param="title"
              label={t('cards.draft.field.title')}
              value={form['title'] ?? ''}
              error={errors['title']}
              onChange={(v) => setField('title', v)}
              onBlur={() => blurField('title')}
            />
            <Field
              proposal={proposal}
              name="amount"
              param="amount_minor"
              label={t('cards.draft.field.amount')}
              suffix={parameters.currency === 'EUR' ? '€' : 'DT'}
              keyboardType="decimal-pad"
              value={form['amount'] ?? ''}
              error={errors['amount']}
              onChange={(v) => setField('amount', v)}
              onBlur={() => blurField('amount')}
            />
            <Field
              proposal={proposal}
              name="shipping"
              param="shipping_minor"
              label={t('cards.draft.field.shipping')}
              suffix={parameters.currency === 'EUR' ? '€' : 'DT'}
              keyboardType="decimal-pad"
              value={form['shipping'] ?? ''}
              error={errors['shipping']}
              onChange={(v) => setField('shipping', v)}
              onBlur={() => blurField('shipping')}
            />
            <Field
              proposal={proposal}
              name="quantity"
              param="quantity"
              label={t('cards.draft.field.quantity')}
              keyboardType="number-pad"
              value={form['quantity'] ?? ''}
              error={errors['quantity']}
              onChange={(v) => setField('quantity', v)}
              onBlur={() => blurField('quantity')}
            />
            <Fact
              testID="draft-fee"
              label={t('cards.draft.fee')}
              value={formatMoney(parameters.fee_minor, parameters.currency, lang)}
            />
            <Fact
              testID="draft-net"
              label={t('cards.draft.youReceive')}
              value={formatMoney(parameters.net_minor, parameters.currency, lang)}
            />
          </>
        ) : null}

        {parameters.kind === 'record_entry' ? (
          <>
            <View style={{ gap: space.s1 }}>
              <Text variant="label">{t('cards.draft.field.entryKind')}</Text>
              <ChipTabs
                testID="draft-entry-kind"
                accessibilityLabel={t('cards.draft.field.entryKind')}
                active={form['entryKind'] ?? 'income'}
                onSelect={(key) => setField('entryKind', key)}
                items={[
                  { key: 'income', label: t('cards.draft.entry.income') },
                  { key: 'expense', label: t('cards.draft.entry.expense') },
                ]}
              />
            </View>
            <Field
              proposal={proposal}
              name="amount"
              param="amount_minor"
              label={t('cards.draft.field.amount')}
              suffix={parameters.currency === 'EUR' ? '€' : 'DT'}
              keyboardType="decimal-pad"
              value={form['amount'] ?? ''}
              error={errors['amount']}
              onChange={(v) => setField('amount', v)}
              onBlur={() => blurField('amount')}
            />
            <View style={{ gap: space.s1 }}>
              <Text variant="label">{t('cards.draft.field.category')}</Text>
              <Mark proposal={proposal} param="category_code" />
              {categories ? (
                <ChipTabs
                  testID="draft-category"
                  accessibilityLabel={t('cards.draft.field.category')}
                  active={form['category'] ?? ''}
                  onSelect={(key) => setField('category', key)}
                  items={categories
                    .filter(
                      (c) => c.kind === (form['entryKind'] === 'expense' ? 'expense' : 'income'),
                    )
                    .map((c) => ({ key: c.code, label: categoryLabel(c) }))}
                />
              ) : (
                <Text testID="draft-category-code">{form['category']}</Text>
              )}
              {errors['category'] ? (
                <Text variant="caption" tone="danger">
                  {t(errors['category'])}
                </Text>
              ) : null}
            </View>
            <Field
              proposal={proposal}
              name="date"
              param="occurred_on"
              label={t('cards.draft.field.date')}
              hint={t('cards.draft.field.date.hint')}
              value={form['date'] ?? ''}
              error={errors['date']}
              onChange={(v) => setField('date', v)}
              onBlur={() => blurField('date')}
            />
            <Field
              proposal={proposal}
              name="counterparty"
              param="counterparty_name"
              label={t('cards.draft.field.counterparty')}
              value={form['counterparty'] ?? ''}
              error={errors['counterparty']}
              onChange={(v) => setField('counterparty', v)}
              onBlur={() => blurField('counterparty')}
            />
            <Field
              proposal={proposal}
              name="note"
              param="note"
              label={t('cards.draft.field.note')}
              value={form['note'] ?? ''}
              error={errors['note']}
              onChange={(v) => setField('note', v)}
              onBlur={() => blurField('note')}
            />
            {parameters.duplicate_candidate_id ? (
              <Notice testID="draft-duplicate" text={t('cards.draft.duplicate')} />
            ) : null}
          </>
        ) : null}

        {parameters.kind === 'bill_payment' ? (
          <>
            <Fact label={t('cards.draft.field.biller')} value={parameters.biller_name} />
            <Fact
              label={t('cards.draft.field.amount')}
              value={formatMoney(parameters.amount_minor, parameters.currency, lang)}
            />
          </>
        ) : null}

        {parameters.kind === 'biller_change' ? (
          <>
            <Fact label={t('cards.draft.field.biller')} value={parameters.biller_name} />
            <Fact label={t('cards.draft.field.account')} value={parameters.account_ref_masked} />
          </>
        ) : null}

        <Text variant="caption" tone="muted">
          {t('cards.draft.expires', { time: formatDateTime(proposal.expires_at, lang) })}
        </Text>
      </Panel>

      {question ? (
        <Panel testID="draft-question">
          <Text variant="heading">
            {asked
              ? t(
                  question.reason === 'high_value'
                    ? 'cards.draft.question.highValue'
                    : 'cards.draft.question.lowConfidence',
                  { amount: formatMoney(asked.minor, asked.currency, lang) },
                )
              : t('cards.draft.question.generic')}
          </Text>
          <Button
            label={t('cards.draft.answer.yes')}
            variant={answer === 'yes' ? 'primary' : 'secondary'}
            onPress={() => setAnswer('yes')}
            disabled={dirty}
            testID="draft-answer-yes"
          />
          <Button
            label={t('cards.draft.answer.no')}
            variant="secondary"
            onPress={() => setAnswer('no')}
            testID="draft-answer-no"
          />
          {answer === 'no' ? (
            <Text tone="secondary" testID="draft-answer-no-hint">
              {t('cards.draft.answer.noHint')}
            </Text>
          ) : null}
        </Panel>
      ) : null}

      {problem ? <Alert testID="draft-problem" text={t(problem)} /> : null}

      {dirty ? (
        <>
          <Notice text={t('cards.draft.dirty')} testID="draft-dirty" />
          <Button
            label={t('cards.draft.action.update')}
            onPress={() => void update()}
            loading={busy === 'update'}
            disabled={!formValid && Object.keys(errors).length > 0}
            testID="draft-update"
          />
        </>
      ) : null}

      <Button
        label={verb}
        onPress={onConfirmPress}
        disabled={dirty || blockedByQuestion || needsStepUp}
        loading={busy === 'confirm'}
        testID="draft-confirm"
      />
      {blockedByQuestion && !dirty ? (
        <Text variant="caption" tone="muted">
          {t('cards.draft.answerFirst')}
        </Text>
      ) : null}
      <Button
        label={t('cards.draft.action.cancel')}
        variant="quiet"
        onPress={() => void cancel()}
        loading={busy === 'reject'}
        testID="draft-cancel"
      />
    </Screen>
  );
}

/** "Check this": a low-confidence field is marked in words and a symbol, never colour alone. */
function Mark({ proposal, param }: { proposal: Proposal; param: string }) {
  const { t } = useI18n();
  if (!isLowConfidence(proposal, param)) return null;
  return (
    <StatusChip
      label={t('cards.draft.checkThis')}
      tone="warning"
      glyph="?"
      testID={`mark-${param}`}
    />
  );
}

function Field({
  proposal,
  name,
  param,
  label,
  hint,
  suffix,
  keyboardType,
  value,
  error,
  onChange,
  onBlur,
}: {
  proposal: Proposal;
  name: string;
  param: string;
  label: string;
  hint?: string;
  suffix?: string;
  keyboardType?: 'decimal-pad' | 'number-pad';
  value: string;
  error: MessageKey | undefined;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s1 }}>
      <Mark proposal={proposal} param={param} />
      <TextField
        label={label}
        value={value}
        onChangeText={onChange}
        onBlur={onBlur}
        error={error ? t(error) : undefined}
        testID={`draft-field-${name}`}
        {...(hint ? { hint } : {})}
        {...(suffix ? { suffix } : {})}
        {...(keyboardType ? { keyboardType } : {})}
      />
    </View>
  );
}
