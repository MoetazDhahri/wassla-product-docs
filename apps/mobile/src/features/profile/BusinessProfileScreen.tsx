import { useCallback, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { Button, Screen, Text, TextField, space } from '@wassla/ui';
import { useApi } from '../../api/ApiProvider';
import { useSession } from '../../auth/SessionProvider';
import { useI18n } from '../../i18n/I18nProvider';
import type { MessageKey } from '../../i18n/messages';
import { newIdempotencyKey } from '../../lib/idempotency';
import {
  canPickPhotos,
  checkPhoto,
  defaultPhotoPicker,
  uploadPhoto,
  type PhotoPicker,
  type PickedPhoto,
  type PutFile,
} from '../../lib/uploads';
import { useResource } from '../../lib/useResource';
import { Alert, BlockError, Card, Loading, Note } from '../verification/ui';
import { ActivityChooser } from './ActivityChooser';
import { ChoiceList } from './ChoiceList';
import {
  fetchBusinessProfile,
  saveBusinessProfile,
  type BusinessProfile,
  type BusinessProfileUpdate,
} from './profile-api';
import { WILAYAS, isAllowedActivity, wilayaKey } from './profile-options';

/**
 * SC-45 Profile and business: name, activity, wilaya, business name and business photo, from
 * `GET` and `PATCH /v1/me/business`. The contract has no phone, pickup address or link-policy text
 * on the seller, so those are not shown, and a phone change (OTP) has no call to make.
 */
export function BusinessProfileScreen({
  pickPhoto = defaultPhotoPicker,
  putFile,
}: {
  pickPhoto?: PhotoPicker;
  putFile?: PutFile;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const business = useResource(
    useCallback(() => fetchBusinessProfile(client, lang), [client, lang]),
  );
  const [saved, setSaved] = useState(false);

  return (
    <Screen>
      <Text variant="title-l" accessibilityRole="header">
        {t('verification.business.title')}
      </Text>
      {saved ? <Note text={t('verification.profile.saved')} testID="business-saved" /> : null}
      {business.state.kind === 'loading' ? (
        <Loading testID="business-loading" text={t('verification.loading')} />
      ) : null}
      {business.state.kind === 'failed' ? (
        <BlockError
          testID="business"
          messageKey={business.state.messageKey}
          onRetry={() => void business.reload()}
        />
      ) : null}
      {business.state.kind === 'ready' ? (
        <BusinessForm
          // A saved profile replaces the form, so it shows the server's answer.
          key={JSON.stringify(business.state.value)}
          profile={business.state.value}
          pickPhoto={pickPhoto}
          putFile={putFile}
          onSaved={(value) => {
            business.set(value);
            setSaved(true);
          }}
        />
      ) : null}
    </Screen>
  );
}

function BusinessForm({
  profile,
  pickPhoto,
  putFile,
  onSaved,
}: {
  profile: BusinessProfile;
  pickPhoto: PhotoPicker;
  putFile: PutFile | undefined;
  onSaved: (profile: BusinessProfile) => void;
}) {
  const client = useApi();
  const { t, lang } = useI18n();
  const { signOut } = useSession();
  const [name, setName] = useState(profile.display_name);
  const [activity, setActivity] = useState('');
  const [wilaya, setWilaya] = useState(
    (WILAYAS as readonly string[]).includes(profile.wilaya) ? profile.wilaya : '',
  );
  const [businessName, setBusinessName] = useState(profile.business_name ?? '');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [photoProblem, setPhotoProblem] = useState<MessageKey | null>(null);
  const [nameError, setNameError] = useState<MessageKey | null>(null);
  const [activityError, setActivityError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState<MessageKey | null>(null);
  const photoAttempt = useRef<{ key: string; uploadId: string | null }>({
    key: newIdempotencyKey(),
    uploadId: null,
  });
  const patchAttempt = useRef<{ fingerprint: string; key: string } | null>(null);

  const photoAvailable = pickPhoto !== defaultPhotoPicker || canPickPhotos;
  const originalBusinessName = profile.business_name ?? '';
  const wilayaChanged = wilaya !== '' && wilaya !== profile.wilaya;
  const dirty =
    name.trim() !== profile.display_name ||
    activity !== '' ||
    wilayaChanged ||
    businessName.trim() !== originalBusinessName ||
    photo !== null;

  const checkName = (value: string) => {
    const trimmed = value.trim();
    if (trimmed === '' || trimmed.length > 80) {
      setNameError('verification.profile.error.nameRequired');
      return false;
    }
    setNameError(null);
    return true;
  };

  const choosePhoto = async () => {
    setPhotoProblem(null);
    const picked = await pickPhoto();
    if (!picked) return;
    const verdict = checkPhoto(picked);
    if (verdict !== 'ok') {
      setPhotoProblem(verdict === 'type' ? 'upload.error.type' : 'upload.error.size');
      return;
    }
    photoAttempt.current = { key: newIdempotencyKey(), uploadId: null };
    setPhoto(picked);
  };

  const save = async () => {
    const okName = checkName(name);
    const okActivity = activity === '' || isAllowedActivity(activity);
    setActivityError(okActivity ? null : 'verification.profile.error.activityProhibited');
    if (!okName || !okActivity) return;

    setBusy(true);
    setSaveError(null);
    if (photo && !photoAttempt.current.uploadId) {
      const uploaded = await uploadPhoto(client, photo, 'business_photo', {
        key: photoAttempt.current.key,
        ...(putFile ? { put: putFile } : {}),
      });
      if (!uploaded.ok) {
        setBusy(false);
        setSaveError(uploaded.messageKey);
        return;
      }
      photoAttempt.current.uploadId = uploaded.uploadId;
    }

    const body: BusinessProfileUpdate = {};
    if (name.trim() !== profile.display_name) body.display_name = name.trim();
    if (activity !== '') body.activity = activity;
    if (wilayaChanged) body.wilaya = wilaya;
    if (businessName.trim() !== originalBusinessName) {
      body.business_name = businessName.trim() === '' ? null : businessName.trim();
    }
    if (photo && photoAttempt.current.uploadId) {
      body.photo_upload_id = photoAttempt.current.uploadId;
    }
    const fingerprint = JSON.stringify(body);
    if (patchAttempt.current?.fingerprint !== fingerprint) {
      patchAttempt.current = { fingerprint, key: newIdempotencyKey() };
    }
    const result = await saveBusinessProfile(client, body, patchAttempt.current.key, lang);
    setBusy(false);
    if (!result.ok) {
      if (result.unauthenticated) signOut();
      else setSaveError(result.messageKey);
      return;
    }
    patchAttempt.current = null;
    onSaved(result.value);
  };

  return (
    <>
      {saveError ? <Alert testID="business-save-error" text={t(saveError)} /> : null}
      <Card testID="business-card">
        <TextField
          label={t('verification.profile.field.displayName')}
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (nameError && text.trim() !== '') setNameError(null);
          }}
          onBlur={() => checkName(name)}
          error={nameError ? t(nameError) : undefined}
          maxLength={80}
          testID="field-display-name"
        />
        <ActivityChooser
          value={activity}
          onChange={(key) => {
            setActivity(key);
            setActivityError(null);
          }}
          error={activityError ? t(activityError) : undefined}
          unknownLabel={profile.activity}
        />
        <ChoiceList
          testID="wilaya"
          label={t('verification.profile.wilaya')}
          collapsed
          openLabel={t('verification.profile.wilaya.choose')}
          currentLabel={profile.wilaya}
          items={WILAYAS.map((key) => {
            const messageKey = wilayaKey(key);
            return { key, label: messageKey ? t(messageKey) : key };
          })}
          value={wilaya}
          onSelect={setWilaya}
        />
        <TextField
          label={t('verification.business.field.businessName')}
          hint={t('verification.business.field.businessName.hint')}
          value={businessName}
          onChangeText={setBusinessName}
          maxLength={80}
          testID="field-business-name"
        />
        <View style={{ gap: space.s2 }}>
          <Text variant="heading">{t('verification.business.photo.title')}</Text>
          <Text variant="caption" tone="muted">
            {t('verification.business.photo.hint')}
          </Text>
          {photo?.previewUri ? (
            <Image
              source={{ uri: photo.previewUri }}
              accessibilityLabel={t('verification.capture.previewLabel')}
              style={{ width: 120, height: 120 }}
              testID="business-photo-preview"
            />
          ) : profile.photo_url ? (
            <Image
              source={{ uri: profile.photo_url }}
              accessibilityLabel={t('verification.business.photo.title')}
              style={{ width: 120, height: 120 }}
              testID="business-photo-current"
            />
          ) : null}
          {photo ? (
            <Note text={t('verification.business.photo.added')} testID="business-photo-added" />
          ) : null}
          {photoProblem ? <Alert testID="business-photo-problem" text={t(photoProblem)} /> : null}
          {photoAvailable ? (
            <Button
              label={t(photo || profile.photo_url ? 'upload.action.retake' : 'upload.action.take')}
              variant="secondary"
              onPress={() => void choosePhoto()}
              testID="business-photo-pick"
            />
          ) : (
            <Note text={t('upload.unavailable')} testID="business-photo-unavailable" />
          )}
        </View>
      </Card>
      <Button
        label={t('verification.business.save')}
        loading={busy}
        disabled={!dirty}
        onPress={() => void save()}
        testID="save-business"
      />
    </>
  );
}
