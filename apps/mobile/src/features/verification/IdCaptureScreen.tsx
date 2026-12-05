import { useState } from 'react';
import { View } from 'react-native';
import { Button, Screen, Text, space } from '@wassla/ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { PhotoPicker, PutFile } from '../../lib/uploads';
import { PhotoBlock } from './PhotoBlock';
import { Bullets, Card, Note } from './ui';
import { useKycDocument } from './useKycDocument';

export type IdSide = 'front' | 'back';

/**
 * SC-06 ID document capture: the front of the ID card, then the back. Each photo is uploaded and
 * attached to the verification file as soon as the seller says "Use this photo".
 */
export function IdCaptureScreen({
  initialSide = 'front',
  pickPhoto,
  putFile,
  onDone,
  onBack,
}: {
  /** Start at the back, for a one-tap retake of a rejected back photo. */
  initialSide?: IdSide;
  pickPhoto?: PhotoPicker;
  putFile?: PutFile;
  /** Both sides sent: the app moves on to the selfie. */
  onDone?: () => void;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  const [side, setSide] = useState<IdSide>(initialSide);
  const front = useKycDocument('ID_FRONT', pickPhoto, putFile);
  const back = useKycDocument('ID_BACK', pickPhoto, putFile);
  const doc = side === 'front' ? front : back;
  const frontOnly = initialSide === 'back';
  const finished = side === 'back' && back.phase === 'sent';

  return (
    <Screen>
      <Text variant="title-l" accessibilityRole="header">
        {t('verification.id.title')}
      </Text>
      <Text tone="secondary">{t('verification.id.intro')}</Text>

      <Card
        testID="id-card"
        title={t(side === 'front' ? 'verification.id.front.title' : 'verification.id.back.title')}
      >
        {frontOnly ? null : (
          <Text variant="caption" tone="muted" testID="id-step">
            {t('verification.id.step', { step: side === 'front' ? 1 : 2 })}
          </Text>
        )}
        <Bullets
          keys={[
            'verification.id.hint.corners',
            'verification.id.hint.light',
            'verification.id.hint.flat',
            'verification.id.hint.valid',
          ]}
        />
        <PhotoBlock key={side} doc={doc} testID={`id-${side}`} />
      </Card>

      {side === 'front' && front.phase === 'sent' ? (
        <Button
          label={t('verification.action.next')}
          onPress={() => setSide('back')}
          testID="id-to-back"
        />
      ) : null}

      {finished ? (
        <View style={{ gap: space.s3 }}>
          <Note text={t('verification.id.done')} testID="id-done" />
          <Button label={t('verification.id.next')} onPress={() => onDone?.()} testID="id-next" />
        </View>
      ) : null}

      <Button
        label={t('verification.action.toHub')}
        variant="quiet"
        onPress={() => onBack?.()}
        testID="id-back-to-hub"
      />
    </Screen>
  );
}
