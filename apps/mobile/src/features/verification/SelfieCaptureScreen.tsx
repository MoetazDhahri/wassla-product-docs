import { View } from 'react-native';
import { Button, Screen, Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { PhotoPicker, PutFile } from '../../lib/uploads';
import { PhotoBlock } from './PhotoBlock';
import { Bullets, Card, Note } from './ui';
import { useKycDocument } from './useKycDocument';

/**
 * SC-07 Selfie capture: a photo of the face for matching with the ID. The selfie must be taken in
 * the app, so there is no gallery button. The liveness method is decided by P2 [CONFIRM].
 */
export function SelfieCaptureScreen({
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
  const { t } = useI18n();
  const doc = useKycDocument('SELFIE', pickPhoto, putFile);

  return (
    <Screen>
      <Text variant="title-l" accessibilityRole="header">
        {t('verification.selfie.title')}
      </Text>
      <Text tone="secondary">{t('verification.selfie.intro')}</Text>

      <Card testID="selfie-card">
        <Bullets
          keys={[
            'verification.selfie.hint.light',
            'verification.selfie.hint.glasses',
            'verification.selfie.hint.oval',
          ]}
        />
        <PhotoBlock doc={doc} testID="selfie" shape="oval" allowGallery={false} />
      </Card>

      {doc.phase === 'sent' ? (
        <View style={{ gap: space.s3 }}>
          <Note text={t('verification.selfie.done')} testID="selfie-done" />
          <Button
            label={t('verification.action.toHub')}
            onPress={() => onDone?.()}
            testID="selfie-next"
          />
        </View>
      ) : (
        <Button
          label={t('verification.action.toHub')}
          variant="quiet"
          onPress={() => onBack?.()}
          testID="selfie-back-to-hub"
        />
      )}
    </Screen>
  );
}
