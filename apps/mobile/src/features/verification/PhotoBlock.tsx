import { Image, View } from 'react-native';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { Alert, Note } from './ui';
import type { KycDocument } from './useKycDocument';

/**
 * The capture area shared by the verification screens: a frame (a card rectangle or a face oval),
 * the review of the photo taken, and the buttons for each step. There is no camera package, so
 * "Take photo" and "Upload from gallery" both ask the `pickPhoto` of the screen.
 */
export function PhotoBlock({
  doc,
  testID,
  shape = 'card',
  allowGallery = true,
  useLabel = 'verification.capture.use',
  showUse = true,
}: {
  doc: KycDocument;
  testID: string;
  shape?: 'card' | 'oval';
  allowGallery?: boolean;
  useLabel?: MessageKey;
  /** False when the screen sends the photo with its own button. */
  showUse?: boolean;
}) {
  const { t } = useI18n();
  const oval = shape === 'oval';
  const sending = doc.phase === 'sending';

  if (!doc.available) {
    return <Note text={t('upload.unavailable')} testID={`${testID}-unavailable`} />;
  }

  return (
    <View style={{ gap: space.s3 }}>
      <View
        testID={`${testID}-frame`}
        accessibilityRole="image"
        accessibilityLabel={
          doc.photo ? t('verification.capture.previewLabel') : t('verification.selfie.guide')
        }
        style={{
          alignSelf: 'center',
          width: oval ? 200 : '100%',
          height: oval ? 260 : 200,
          maxWidth: '100%',
          borderRadius: oval ? radius.full : radius.lg,
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: color.borderControl,
          backgroundColor: color.surface,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {doc.photo?.previewUri ? (
          <Image
            testID={`${testID}-preview`}
            source={{ uri: doc.photo.previewUri }}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
        ) : doc.photo ? (
          <Text tone="secondary" testID={`${testID}-preview`}>
            ✓
          </Text>
        ) : null}
      </View>

      {doc.problem ? <Alert testID={`${testID}-problem`} text={t(doc.problem)} /> : null}

      {doc.phase === 'idle' ? (
        <View style={{ gap: space.s2 }}>
          <Button
            label={t('upload.action.take')}
            onPress={() => void doc.pick()}
            testID={`${testID}-take`}
          />
          {allowGallery ? (
            <Button
              label={t('upload.action.gallery')}
              variant="secondary"
              onPress={() => void doc.pick()}
              testID={`${testID}-gallery`}
            />
          ) : null}
        </View>
      ) : null}

      {doc.phase === 'picked' || sending ? (
        <View style={{ gap: space.s2 }}>
          <Text tone="secondary">{t('verification.capture.review')}</Text>
          {sending ? (
            <Text tone="secondary" testID={`${testID}-sending`}>
              {t('upload.status.uploading')}
            </Text>
          ) : null}
          {showUse ? (
            <Button
              label={t(useLabel)}
              loading={sending}
              onPress={() => void doc.send()}
              testID={`${testID}-use`}
            />
          ) : null}
          <Button
            label={t('upload.action.retake')}
            variant="secondary"
            disabled={sending}
            onPress={() => {
              doc.retake();
              void doc.pick();
            }}
            testID={`${testID}-retake`}
          />
        </View>
      ) : null}

      {doc.phase === 'sent' ? (
        <Text tone="secondary" accessibilityRole="alert" testID={`${testID}-sent`}>
          {'✓ '}
          {t('verification.capture.sent')}
        </Text>
      ) : null}
    </View>
  );
}
