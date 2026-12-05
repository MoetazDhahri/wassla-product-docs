import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, ChipTabs, Screen, StatusChip, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { formatDate, formatMoney } from '../../lib/money-input';
import {
  canPickPhotos,
  defaultPhotoPicker,
  uploadPhoto,
  type PhotoPicker,
} from '../../lib/uploads';
import { useResource } from '../../lib/useResource';
import { fetchCounterparties, type Counterparty } from '../customers/customers-api';
import { amountToText, parseAmount } from './amount';
import { Alert, Card, ConfirmPanel, ErrorBlock, Fact, Loading } from './bits';
import {
  attachEvidence,
  createEntry,
  fetchCategories,
  fetchEntry,
  updateEntry,
  voidEntry,
  type BookEntry,
  type Currency,
  type UpdateEntryBody,
} from './books-api';
import {
  FROZEN_CATEGORIES,
  categoriesFor,
  categoryLabelKey,
  type Category,
  type EntryKind,
} from './categories';
import { KeyedAttempt } from './core';
import { dayInstant, tunisToday } from './dates';
import { defaultEntryQueue, type CreateEntryBody, type EntryQueue } from './entry-queue';
import {
  validateEntry,
  validateEntryField,
  type EntryErrors,
  type EntryField,
  type EntryValues,
} from './entry-validate';
import { gradeLook, sourceLabelKey } from './look';
import { systemNow } from '../../lib/clock';

const KINDS: EntryKind[] = ['income', 'expense'];
const CURRENCIES: Currency[] = ['EUR', 'TND'];
const MAX_EVIDENCE = 3;

/**
 * Entry form and detail (SC-29). `entryId` is `new` to add an entry. Entries from released orders
 * and settled card purchases are read-only. Adding is queueable: with no internet the entry waits
 * on the phone and is sent later.
 */
export function EntryScreen({
  entryId,
  onBack,
  pickPhoto,
  queue = defaultEntryQueue,
  now = systemNow,
  initialKind = 'income',
  defaultCurrency = 'EUR',
}: {
  entryId: string;
  onBack: () => void;
  pickPhoto?: PhotoPicker;
  queue?: EntryQueue;
  now?: () => Date;
  initialKind?: EntryKind;
  defaultCurrency?: Currency;
}) {
  const { t } = useI18n();
  const client = useApi();
  const { lang } = useI18n();
  const creating = entryId === 'new';
  const loaded = useResource<BookEntry | null>(
    useCallback(
      async () =>
        creating ? { ok: true as const, value: null } : fetchEntry(client, lang, entryId),
      [client, lang, entryId, creating],
    ),
  );

  return (
    <Screen>
      <Button
        label={t('books.action.back')}
        variant="quiet"
        onPress={onBack}
        testID="back-to-books"
      />
      {loaded.state.kind === 'loading' ? (
        <Loading testID="entry-loading" text={t('books.loading')} />
      ) : null}
      {loaded.state.kind === 'failed' ? (
        <ErrorBlock
          messageKey={loaded.state.messageKey}
          onRetry={() => void loaded.reload()}
          testID="entry-error"
          retryTestID="retry-entry"
        />
      ) : null}
      {loaded.state.kind === 'ready' &&
      loaded.state.value !== null &&
      (loaded.state.value.read_only || loaded.state.value.status === 'VOIDED') ? (
        <ReadOnlyEntry entry={loaded.state.value} />
      ) : null}
      {loaded.state.kind === 'ready' &&
      (loaded.state.value === null ||
        (!loaded.state.value.read_only && loaded.state.value.status !== 'VOIDED')) ? (
        <EntryForm
          initial={loaded.state.value}
          onBack={onBack}
          onReload={() => void loaded.reload()}
          pickPhoto={pickPhoto}
          queue={queue}
          now={now}
          initialKind={initialKind}
          defaultCurrency={defaultCurrency}
        />
      ) : null}
    </Screen>
  );
}

function ReadOnlyEntry({ entry }: { entry: BookEntry }) {
  const { t, lang } = useI18n();
  const grade = gradeLook(entry.evidence_grade);
  const voided = entry.status === 'VOIDED';
  return (
    <>
      <Text variant="title-l">{t('books.entry.detailTitle')}</Text>
      <View testID="entry-readonly" accessibilityRole="alert">
        <Text tone="secondary">
          {t(voided ? 'books.entry.voidedNote' : 'books.entry.readOnly')}
        </Text>
      </View>
      <Card testID="entry-summary">
        <Fact
          label={t('books.entry.field.kind')}
          value={t(entry.kind === 'income' ? 'books.kind.income' : 'books.kind.expense')}
        />
        <Fact
          label={t('books.entry.field.amount')}
          value={formatMoney(entry.amount_minor, entry.currency, lang)}
        />
        <Fact
          label={t('books.entry.field.category')}
          value={t(categoryLabelKey(entry.category_code))}
        />
        <Fact
          label={t('books.entry.field.date')}
          value={formatDate(dayInstant(entry.occurred_on), lang)}
        />
        {entry.title ? <Fact label={t('books.entry.field.title')} value={entry.title} /> : null}
        {entry.note ? <Fact label={t('books.entry.field.note')} value={entry.note} /> : null}
        <Fact label={t('books.entry.field.source')} value={t(sourceLabelKey(entry.source))} />
        <StatusChip
          label={t(grade.labelKey)}
          tone={grade.tone}
          glyph={grade.glyph}
          testID="entry-grade"
        />
        <Text variant="caption" tone="muted">
          {t(`books.grade.hint.${entry.evidence_grade}` as MessageKey)}
        </Text>
      </Card>
    </>
  );
}

type PhotoState =
  | { status: 'idle' }
  | { status: 'uploading' }
  | { status: 'done'; uploadId: string | null }
  | { status: 'error'; messageKey: MessageKey };

function useCategories(): Category[] {
  const client = useApi();
  const { lang } = useI18n();
  const [list, setList] = useState<Category[]>([...FROZEN_CATEGORIES]);
  useEffect(() => {
    let live = true;
    void fetchCategories(client, lang).then((result) => {
      if (live && result.ok && result.value.length > 0) setList(result.value);
    });
    return () => {
      live = false;
    };
  }, [client, lang]);
  return list;
}

/** Customers (for a sale) or suppliers (for an expense) the seller can pick. Best effort. */
function usePeople(kind: EntryKind): Counterparty[] {
  const client = useApi();
  const { lang } = useI18n();
  const [list, setList] = useState<Counterparty[]>([]);
  useEffect(() => {
    let live = true;
    void fetchCounterparties(client, lang, kind === 'income' ? 'customer' : 'supplier').then(
      (result) => {
        if (live) setList(result.ok ? result.items : []);
      },
    );
    return () => {
      live = false;
    };
  }, [client, lang, kind]);
  return list;
}

function EntryForm({
  initial,
  onBack,
  onReload,
  pickPhoto,
  queue,
  now,
  initialKind,
  defaultCurrency,
}: {
  initial: BookEntry | null;
  onBack: () => void;
  onReload: () => void;
  pickPhoto: PhotoPicker | undefined;
  queue: EntryQueue;
  now: () => Date;
  initialKind: EntryKind;
  defaultCurrency: Currency;
}) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const today = tunisToday(now());
  const categories = useCategories();

  const [entry, setEntry] = useState<BookEntry | null>(initial);
  const [kind, setKind] = useState<EntryKind>(initial?.kind ?? initialKind);
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? defaultCurrency);
  const [values, setValues] = useState<EntryValues>({
    amount: initial ? amountToText(initial.amount_minor, initial.currency) : '',
    category: initial?.category_code ?? (initialKind === 'income' ? 'INC-PROD' : ''),
    date: initial?.occurred_on ?? today,
    title: initial?.title ?? '',
    note: initial?.note ?? '',
  });
  const [counterparty, setCounterparty] = useState<string>(initial?.counterparty_id ?? '');
  const [errors, setErrors] = useState<EntryErrors>({});
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);
  const [queued, setQueued] = useState<{ withPhoto: boolean } | null>(null);
  const [photo, setPhoto] = useState<PhotoState>({ status: 'idle' });
  const [photoNote, setPhotoNote] = useState<MessageKey | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState(() => t('books.entry.delete.reasonDefault'));
  const [reasonError, setReasonError] = useState<MessageKey | null>(null);

  // Keys and ids that must survive a retry of the same action.
  const clientEntryId = useRef(newIdempotencyKey());
  const saveKey = useRef(new KeyedAttempt(newIdempotencyKey));
  const attachKey = useRef(new KeyedAttempt(newIdempotencyKey));
  const voidKey = useRef(new KeyedAttempt(newIdempotencyKey));

  const people = usePeople(kind);
  const kindCategories = categoriesFor(categories, kind);
  const picker = pickPhoto ?? (canPickPhotos ? defaultPhotoPicker : null);

  const setField = (field: EntryField, text: string) => {
    const next = { ...values, [field]: text };
    setValues(next);
    // An error clears as soon as the value is valid; a new one appears only on blur.
    if (errors[field] && !validateEntryField(field, next, currency, today)) {
      setErrors((current) => ({ ...current, [field]: undefined }));
    }
  };
  const blurField = (field: EntryField) => {
    const error = validateEntryField(field, values, currency, today);
    setErrors((current) => ({ ...current, [field]: error ?? undefined }));
  };

  const chooseKind = (next: EntryKind) => {
    if (next === kind) return;
    setKind(next);
    setCounterparty('');
    setValues((current) => ({ ...current, category: next === 'income' ? 'INC-PROD' : '' }));
    setErrors((current) => ({ ...current, category: undefined }));
  };

  const fail = (messageKey: MessageKey, unauthenticated: boolean) => {
    if (unauthenticated) signOut();
    else setSaveError(messageKey);
  };

  const attach = async (target: BookEntry, uploadId: string) => {
    const ids = [uploadId];
    const result = await attachEvidence(
      client,
      lang,
      target.id,
      ids,
      attachKey.current.keyFor([target.id, ids]),
    );
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      return result;
    }
    attachKey.current.clear();
    setEntry(result.value);
    return result;
  };

  const choosePhoto = async () => {
    if (!picker) return;
    const picked = await picker();
    if (!picked) return;
    setPhotoNote(null);
    setPhoto({ status: 'uploading' });
    const uploaded = await uploadPhoto(client, picked, 'books_evidence');
    if (!uploaded.ok) {
      setPhoto({ status: 'error', messageKey: uploaded.messageKey });
      return;
    }
    if (entry) {
      const attached = await attach(entry, uploaded.uploadId);
      if (attached.ok) setPhoto({ status: 'done', uploadId: null });
      else setPhoto({ status: 'error', messageKey: attached.messageKey });
    } else {
      setPhoto({ status: 'done', uploadId: uploaded.uploadId });
    }
  };

  const save = async () => {
    const found = validateEntry(values, currency, today);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const parsed = parseAmount(values.amount, currency);
    if (!parsed.ok) return;
    setSaveError(null);
    setConflict(false);
    setBusy(true);
    try {
      if (entry) await saveEdit(entry, parsed.minor);
      else await saveNew(parsed.minor);
    } finally {
      setBusy(false);
    }
  };

  const saveNew = async (amountMinor: number) => {
    const title = values.title.trim();
    const note = values.note.trim();
    const body: CreateEntryBody = {
      client_entry_id: clientEntryId.current,
      kind,
      amount_minor: amountMinor,
      currency,
      category_code: values.category,
      occurred_on: values.date,
      ...(title ? { title } : {}),
      ...(note ? { note } : {}),
      ...(counterparty ? { counterparty_id: counterparty } : {}),
    };
    const result = await createEntry(client, lang, body, saveKey.current.keyFor(body));
    if (!result.ok) {
      if (result.offline) {
        queue.add({
          clientEntryId: clientEntryId.current,
          body,
          queuedAt: new Date().toISOString(),
          rejected: false,
        });
        setQueued({ withPhoto: photo.status === 'done' && photo.uploadId !== null });
        return;
      }
      fail(result.messageKey, result.unauthenticated);
      return;
    }
    saveKey.current.clear();
    if (photo.status === 'done' && photo.uploadId) {
      const attached = await attach(result.value, photo.uploadId);
      if (!attached.ok) {
        // The entry exists now; stay here so the seller can add the photo again.
        setEntry(result.value);
        setPhoto({ status: 'idle' });
        setPhotoNote('books.error.attachAfterSave');
        return;
      }
    }
    onBack();
  };

  const saveEdit = async (current: BookEntry, amountMinor: number) => {
    const title = values.title.trim();
    const note = values.note.trim();
    const changes: UpdateEntryBody = { version: current.version };
    if (amountMinor !== current.amount_minor) changes.amount_minor = amountMinor;
    if (values.category !== current.category_code) changes.category_code = values.category;
    if (values.date !== current.occurred_on) changes.occurred_on = values.date;
    if (title !== (current.title ?? '')) changes.title = title || null;
    if (note !== (current.note ?? '')) changes.note = note || null;
    if (counterparty !== (current.counterparty_id ?? ''))
      changes.counterparty_id = counterparty || null;
    if (Object.keys(changes).length === 1) {
      onBack();
      return;
    }
    const result = await updateEntry(
      client,
      lang,
      current.id,
      changes,
      saveKey.current.keyFor([current.id, changes]),
    );
    if (!result.ok) {
      setConflict(result.code === 'version_conflict');
      fail(result.messageKey, result.unauthenticated);
      return;
    }
    saveKey.current.clear();
    onBack();
  };

  const confirmDelete = async () => {
    if (!entry) return;
    const text = reason.trim();
    if (text === '' || text.length > 200) {
      setReasonError('books.entry.delete.reasonRequired');
      return;
    }
    setReasonError(null);
    setSaveError(null);
    setBusy(true);
    const result = await voidEntry(
      client,
      lang,
      entry.id,
      text,
      voidKey.current.keyFor([entry.id, text]),
    );
    setBusy(false);
    if (!result.ok) {
      setConfirming(false);
      fail(result.messageKey, result.unauthenticated);
      return;
    }
    voidKey.current.clear();
    onBack();
  };

  if (queued) {
    return (
      <Card testID="entry-queued">
        <Text variant="title-l">{t('books.entry.queued.title')}</Text>
        <StatusChip label={t('books.waiting.chip')} tone="warning" glyph="…" />
        <Text tone="secondary">{t('books.entry.queued.body')}</Text>
        {queued.withPhoto ? <Text tone="secondary">{t('books.entry.queued.photo')}</Text> : null}
        <Button label={t('books.action.backToBooks')} onPress={onBack} testID="queued-back" />
      </Card>
    );
  }

  const grade = gradeLook(entry ? entry.evidence_grade : photo.status === 'done' ? 2 : 1);
  const gradeNumber = entry ? entry.evidence_grade : photo.status === 'done' ? 2 : 1;
  const evidenceCount = entry?.evidence_count ?? 0;
  const canAddPhoto = picker !== null && evidenceCount < MAX_EVIDENCE;
  const deleteAmount = entry ? formatMoney(entry.amount_minor, entry.currency, lang) : '';
  const deleteDate = entry ? formatDate(dayInstant(entry.occurred_on), lang) : '';

  return (
    <>
      <Text variant="title-l">{t(entry ? 'books.entry.editTitle' : 'books.entry.newTitle')}</Text>

      {saveError ? (
        <View style={{ gap: space.s2 }}>
          <Alert text={t(saveError)} testID="entry-save-error" />
          {conflict ? (
            <Button
              label={t('books.entry.reload')}
              variant="secondary"
              onPress={onReload}
              testID="entry-reload"
            />
          ) : null}
        </View>
      ) : null}

      {!entry ? (
        <ChipTabs
          testID="entry-kind"
          accessibilityLabel={t('books.entry.field.kind')}
          active={kind}
          onSelect={(key) => chooseKind(key as EntryKind)}
          items={KINDS.map((key) => ({
            key,
            label: t(key === 'income' ? 'books.kind.income' : 'books.kind.expense'),
          }))}
        />
      ) : (
        <Fact
          label={t('books.entry.field.kind')}
          value={t(entry.kind === 'income' ? 'books.kind.income' : 'books.kind.expense')}
        />
      )}

      <TextField
        label={t('books.entry.field.amount')}
        value={values.amount}
        onChangeText={(text) => setField('amount', text)}
        onBlur={() => blurField('amount')}
        keyboardType="decimal-pad"
        suffix={currency}
        hint={t('books.entry.field.amount.hint')}
        error={errors.amount ? t(errors.amount) : undefined}
        testID="entry-amount"
      />
      {!entry ? (
        <ChipTabs
          testID="entry-currency"
          accessibilityLabel={t('books.currency.label')}
          active={currency}
          onSelect={(key) => {
            setCurrency(key as Currency);
            setErrors((current) => ({ ...current, amount: undefined }));
          }}
          items={CURRENCIES.map((key) => ({ key, label: key }))}
        />
      ) : null}

      <View style={{ gap: space.s2 }}>
        <Text variant="label">{t('books.entry.field.category')}</Text>
        <ChipTabs
          testID="entry-category"
          accessibilityLabel={t('books.entry.field.category')}
          active={values.category}
          onSelect={(key) => {
            setField('category', key);
            setErrors((current) => ({ ...current, category: undefined }));
          }}
          items={kindCategories.map((category) => ({
            key: category.code,
            label: t(categoryLabelKey(category.code)),
          }))}
        />
        {errors.category ? (
          <Text variant="caption" tone="danger" aria-live="polite" testID="entry-category-error">
            {t(errors.category)}
          </Text>
        ) : null}
      </View>

      <TextField
        label={t('books.entry.field.date')}
        value={values.date}
        onChangeText={(text) => setField('date', text)}
        onBlur={() => blurField('date')}
        hint={t('books.entry.field.date.hint')}
        error={errors.date ? t(errors.date) : undefined}
        testID="entry-date"
      />
      <TextField
        label={t('books.entry.field.title')}
        value={values.title}
        onChangeText={(text) => setField('title', text)}
        onBlur={() => blurField('title')}
        maxLength={120}
        error={errors.title ? t(errors.title) : undefined}
        testID="entry-title"
      />

      <View style={{ gap: space.s2 }}>
        <Text variant="label">
          {t(kind === 'income' ? 'books.entry.field.customer' : 'books.entry.field.supplier')}
        </Text>
        <ChipTabs
          testID="entry-person"
          accessibilityLabel={t(
            kind === 'income' ? 'books.entry.field.customer' : 'books.entry.field.supplier',
          )}
          active={counterparty}
          onSelect={setCounterparty}
          items={[
            { key: '', label: t('books.entry.person.none') },
            ...people.map((person) => ({ key: person.id, label: person.name })),
          ]}
        />
      </View>

      <TextField
        label={t('books.entry.field.note')}
        value={values.note}
        onChangeText={(text) => setField('note', text)}
        onBlur={() => blurField('note')}
        multiline
        maxLength={500}
        error={errors.note ? t(errors.note) : undefined}
        testID="entry-note"
      />

      <Card title={t('books.entry.evidence.title')} testID="entry-evidence">
        <StatusChip
          label={t(grade.labelKey)}
          tone={grade.tone}
          glyph={grade.glyph}
          testID="entry-grade"
        />
        <Text variant="caption" tone="muted">
          {t(`books.grade.hint.${gradeNumber}` as MessageKey)}
        </Text>
        {entry ? (
          <Text variant="caption" tone="muted" testID="entry-evidence-count">
            {t('books.entry.evidence.count', { count: evidenceCount, max: MAX_EVIDENCE })}
          </Text>
        ) : null}
        {photo.status === 'uploading' ? (
          <Loading testID="entry-photo-uploading" text={t('upload.status.uploading')} />
        ) : null}
        {photo.status === 'done' ? (
          <Text tone="secondary" testID="entry-photo-done">
            {t(entry ? 'books.entry.evidence.attached' : 'upload.status.done')}
          </Text>
        ) : null}
        {photo.status === 'error' ? (
          <Alert text={t(photo.messageKey)} testID="entry-photo-error" />
        ) : null}
        {photoNote ? <Alert text={t(photoNote)} testID="entry-photo-note" /> : null}
        {picker === null ? (
          <Text tone="secondary" testID="entry-photo-unavailable">
            {t('upload.unavailable')}
          </Text>
        ) : (
          <Button
            label={t(
              photo.status === 'error' ? 'upload.action.retake' : 'books.entry.evidence.add',
            )}
            variant="secondary"
            disabled={!canAddPhoto || photo.status === 'uploading'}
            onPress={() => void choosePhoto()}
            testID="entry-add-photo"
          />
        )}
      </Card>

      {confirming && entry ? (
        <ConfirmPanel
          testID="entry-delete"
          title={t('books.entry.delete.title', { amount: deleteAmount, date: deleteDate })}
          body={t('books.entry.delete.body')}
          confirmLabel={t('books.entry.delete.confirm')}
          keepLabel={t('books.entry.delete.keep')}
          busy={busy}
          onKeep={() => setConfirming(false)}
          onConfirm={() => void confirmDelete()}
        >
          <TextField
            label={t('books.entry.delete.reason')}
            value={reason}
            onChangeText={(text) => {
              setReason(text);
              if (text.trim() !== '') setReasonError(null);
            }}
            maxLength={200}
            error={reasonError ? t(reasonError) : undefined}
            testID="entry-delete-reason"
          />
        </ConfirmPanel>
      ) : (
        <>
          <Button
            label={t('books.entry.save')}
            loading={busy}
            onPress={() => void save()}
            testID="entry-save"
          />
          {entry ? (
            <Button
              label={t('books.entry.delete.action')}
              variant="secondary"
              onPress={() => setConfirming(true)}
              testID="entry-delete-open"
            />
          ) : null}
        </>
      )}
    </>
  );
}
