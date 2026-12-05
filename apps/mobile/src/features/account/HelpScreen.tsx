import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, ChipTabs, Screen, Text, TextField, color, radius, size, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import { createSupportRequest, type SupportRequest, type SupportTopic } from './account-api';
import { Alert, BackButton, Card } from './ui';

const FAQ = ['protect', 'simulation', 'paid', 'fees', 'problem', 'code'] as const;
const TOPICS: SupportTopic[] = ['PAYMENT', 'ORDER', 'ACCOUNT', 'VERIFICATION', 'OTHER'];
const MESSAGE_MAX = 2000;
const CONTACT_MAX = 120;

/**
 * SC-48 Help and support: short answers (always available, they are part of the app)
 * and a contact form that creates a support request and shows its reference.
 */
export function HelpScreen({ onBack }: { onBack?: () => void }) {
  const client = useApi();
  const { signOut } = useSession();
  const { t, lang } = useI18n();
  const [open, setOpen] = useState<string | null>(null);
  const [topic, setTopic] = useState<SupportTopic>('OTHER');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [messageError, setMessageError] = useState<MessageKey | null>(null);
  const [contactError, setContactError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState<MessageKey | null>(null);
  const [sent, setSent] = useState<SupportRequest | null>(null);
  // Same payload sent again reuses its key, so a retry never opens a second request.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const checkMessage = (value: string): MessageKey | null => {
    if (value.trim() === '') return 'account.help.error.messageRequired';
    if (value.length > MESSAGE_MAX) return 'account.help.error.messageTooLong';
    return null;
  };
  const checkContact = (value: string): MessageKey | null =>
    value.length > CONTACT_MAX ? 'account.help.error.contactTooLong' : null;

  const send = async () => {
    const problem = checkMessage(message);
    const contactProblem = checkContact(contact);
    setMessageError(problem);
    setContactError(contactProblem);
    if (problem || contactProblem) return;

    const body = {
      topic,
      message: message.trim(),
      contact: contact.trim() === '' ? null : contact.trim(),
    };
    const fingerprint = JSON.stringify(body);
    if (attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    setBusy(true);
    setSendError(null);
    const result = await createSupportRequest(client, lang, body, attempt.current.key);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setSendError(result.messageKey);
      return;
    }
    attempt.current = null;
    setSent(result.value);
  };

  const writeAnother = () => {
    setSent(null);
    setMessage('');
    setContact('');
    setTopic('OTHER');
  };

  return (
    <Screen>
      <BackButton onBack={onBack} />
      <Text variant="title-l" accessibilityRole="header">
        {t('account.help.title')}
      </Text>

      <Card title={t('account.help.faq.title')} testID="faq-card">
        {FAQ.map((id) => {
          const expanded = open === id;
          return (
            <View key={id} style={{ gap: space.s2 }}>
              <Pressable
                testID={`faq-${id}`}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                aria-expanded={expanded}
                onPress={() => setOpen(expanded ? null : id)}
                style={{
                  minHeight: size.targetMin,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: space.s3,
                }}
              >
                <Text variant="label" style={{ flex: 1 }}>
                  {t(`account.help.faq.${id}.q` as MessageKey)}
                </Text>
                <Text aria-hidden>{expanded ? '−' : '+'}</Text>
              </Pressable>
              {expanded ? (
                <Text tone="secondary" testID={`faq-${id}-answer`}>
                  {t(`account.help.faq.${id}.a` as MessageKey)}
                </Text>
              ) : null}
            </View>
          );
        })}
      </Card>

      <Card title={t('account.help.contact.title')} testID="contact-card">
        {sent ? (
          <View
            testID="support-sent"
            accessibilityRole="alert"
            style={{
              gap: space.s2,
              padding: space.s3,
              borderRadius: radius.md,
              backgroundColor: color.surface,
            }}
          >
            <Text variant="heading">✓ {t('account.help.sent.title')}</Text>
            <Text testID="support-reference">
              {t('account.help.sent.body', { reference: sent.reference })}
            </Text>
            <Button
              label={t('account.help.action.another')}
              variant="secondary"
              onPress={writeAnother}
              testID="support-another"
            />
          </View>
        ) : (
          <>
            <Text variant="label">{t('account.help.contact.topic')}</Text>
            <ChipTabs
              testID="support-topic"
              accessibilityLabel={t('account.help.contact.topic')}
              active={topic}
              onSelect={(key) => setTopic(key as SupportTopic)}
              items={TOPICS.map((key) => ({
                key,
                label: t(`account.help.topic.${key}` as MessageKey),
              }))}
            />
            <TextField
              label={t('account.help.field.message')}
              hint={t('account.help.field.message.hint')}
              value={message}
              multiline
              onChangeText={(text) => {
                setMessage(text);
                // Clears as soon as the value is valid.
                if (messageError && checkMessage(text) === null) setMessageError(null);
              }}
              onBlur={() => setMessageError(checkMessage(message))}
              error={messageError ? t(messageError) : undefined}
              testID="support-message"
            />
            <TextField
              label={t('account.help.field.contact')}
              hint={t('account.help.field.contact.hint')}
              value={contact}
              onChangeText={(text) => {
                setContact(text);
                if (contactError && checkContact(text) === null) setContactError(null);
              }}
              onBlur={() => setContactError(checkContact(contact))}
              error={contactError ? t(contactError) : undefined}
              testID="support-contact"
            />
            {sendError ? <Alert testID="support-error" text={t(sendError)} /> : null}
            <Button
              label={t('account.help.action.send')}
              loading={busy}
              onPress={() => void send()}
              testID="support-send"
            />
          </>
        )}
      </Card>
    </Screen>
  );
}
