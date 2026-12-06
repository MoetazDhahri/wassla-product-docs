import type { ReactNode } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { Button, Text, color, radius, size, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { PhotoUploads } from './usePhotoUploads';

export function Loading({ testID, text }: { testID: string; text: string }) {
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      style={{ flexDirection: 'row', gap: space.s2, alignItems: 'center' }}
    >
      <ActivityIndicator color={color.actionPrimary} />
      <Text tone="secondary">{text}</Text>
    </View>
  );
}

export function Alert({ testID, text }: { testID: string; text: string }) {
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

/** A message with a retry button, for a screen or block that failed to load. */
export function FailedBlock({
  testID,
  retryTestID,
  text,
  onRetry,
  onBack,
  backLabel,
}: {
  testID: string;
  retryTestID: string;
  text: string;
  onRetry: () => void;
  onBack?: () => void;
  backLabel?: string;
}) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.s3 }}>
      <Alert testID={testID} text={text} />
      <Button
        label={t('fulfilment.action.retry')}
        variant="secondary"
        onPress={onRetry}
        testID={retryTestID}
      />
      {onBack && backLabel ? (
        <Button label={backLabel} variant="quiet" onPress={onBack} testID={`${retryTestID}-back`} />
      ) : null}
    </View>
  );
}

export function Card({
  title,
  testID,
  tone = 'plain',
  children,
}: {
  title?: string;
  testID?: string;
  tone?: 'plain' | 'notice';
  children: ReactNode;
}) {
  return (
    <View
      testID={testID}
      style={{
        gap: space.s2,
        padding: space.s4,
        borderRadius: radius.lg,
        backgroundColor: tone === 'notice' ? color.actionSubtle : color.surface,
      }}
    >
      {title ? <Text variant="heading">{title}</Text> : null}
      {children}
    </View>
  );
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s3 }}>
      <Text tone="secondary">{label}</Text>
      <Text style={{ flexShrink: 1 }}>{value}</Text>
    </View>
  );
}

/**
 * Photos for one slot or a small gallery: thumbnail, status in words with a glyph, "Upload again"
 * for a failed upload (the photo stays), "Remove photo", and the add button.
 */
export function PhotoField({
  label,
  hint,
  uploads,
  testID,
}: {
  label: string;
  hint?: string;
  uploads: PhotoUploads;
  testID: string;
}) {
  const { t } = useI18n();
  const hasPhoto = uploads.items.length > 0;
  const full = uploads.max > 1 && uploads.items.length >= uploads.max;
  return (
    <View testID={testID} style={{ gap: space.s2 }}>
      <Text variant="label">{label}</Text>
      {hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}

      {uploads.items.map((item, index) => (
        <View
          key={item.id}
          testID={`${testID}-${item.id}`}
          style={{
            flexDirection: 'row',
            gap: space.s3,
            alignItems: 'center',
            padding: space.s2,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: item.status === 'failed' ? color.danger : color.borderSubtle,
            backgroundColor: color.surfaceRaised,
          }}
        >
          {item.photo.previewUri ? (
            <Image
              source={{ uri: item.photo.previewUri }}
              accessibilityLabel={t('fulfilment.photo.alt', { n: index + 1 })}
              style={{ width: 64, height: 64, borderRadius: radius.sm }}
            />
          ) : null}
          <View style={{ flex: 1, gap: space.s1 }}>
            <Text testID={`${testID}-${item.id}-status`}>
              {item.status === 'done'
                ? `✓ ${t('upload.status.done')}`
                : item.status === 'uploading'
                  ? `◷ ${t('upload.status.uploading')}`
                  : `! ${t(item.messageKey ?? 'upload.error.generic')}`}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 }}>
              {item.status === 'failed' ? (
                <Button
                  label={t('fulfilment.photo.retry')}
                  variant="secondary"
                  onPress={() => void uploads.retry(item.id)}
                  testID={`${testID}-retry`}
                />
              ) : null}
              <Button
                label={t('upload.action.remove')}
                variant="quiet"
                onPress={() => uploads.remove(item.id)}
                testID={`${testID}-remove`}
              />
            </View>
          </View>
        </View>
      ))}

      {!uploads.canPick ? (
        <Text tone="secondary" testID={`${testID}-unavailable`}>
          {t('upload.unavailable')}
        </Text>
      ) : full ? null : (
        <View style={{ minHeight: size.targetMin }}>
          <Button
            label={
              hasPhoto && uploads.max === 1 ? t('upload.action.retake') : t('upload.action.take')
            }
            variant="secondary"
            onPress={() => void uploads.add()}
            testID={`${testID}-add`}
          />
        </View>
      )}
    </View>
  );
}
