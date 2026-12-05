import { useMemo, useState } from 'react';
import { Linking, Share, View } from 'react-native';
import qrcode from 'qrcode-generator';
import { Button, Text, color, radius, space } from '@wassla/ui';
import { Identifier } from '../../components/Identifier';
import { useI18n } from '../../i18n/I18nProvider';
import { buildShareMessage, whatsappHref } from './share';

const QR_MODULES = 4;
const QR_QUIET = 2;

/** Copy, WhatsApp, native share and a scannable QR for one payment link. */
export function ShareLinkCard({ url, title }: { url: string; title: string }) {
  const { t, lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);

  const matrix = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const count = qr.getModuleCount();
    const rows: boolean[][] = [];
    for (let row = 0; row < count; row += 1) {
      const cells: boolean[] = [];
      for (let column = 0; column < count; column += 1) {
        cells.push(qr.isDark(row, column));
      }
      rows.push(cells);
    }
    return rows;
  }, [url]);

  const copy = async () => {
    try {
      const clipboard = await import('expo-clipboard');
      await clipboard.setStringAsync(url);
      setCopied(true);
      setShareFailed(false);
    } catch {
      setShareFailed(true);
    }
  };

  const whatsapp = async () => {
    setShareFailed(false);
    const href = whatsappHref(lang, title, url);
    try {
      if (await Linking.canOpenURL(href)) {
        await Linking.openURL(href);
        return;
      }
      await Share.share({ message: buildShareMessage(lang, title, url) });
    } catch {
      setShareFailed(true);
    }
  };

  const more = async () => {
    setShareFailed(false);
    try {
      await Share.share({ message: buildShareMessage(lang, title, url) });
    } catch {
      setShareFailed(true);
    }
  };

  const size = matrix.length * QR_MODULES + QR_QUIET * 2 * QR_MODULES;

  return (
    <View
      testID="share-card"
      style={{
        gap: space.s3,
        padding: space.s4,
        borderRadius: radius.lg,
        backgroundColor: color.surface,
      }}
    >
      <View style={{ gap: space.s1 }}>
        <Text variant="heading">{t('linkDetail.share')}</Text>
        <Identifier tone="secondary" selectable testID="link-share-url">
          {url}
        </Identifier>
      </View>

      <View style={{ alignItems: 'center', gap: space.s2 }}>
        <View
          testID="share-qr"
          accessible
          accessibilityLabel={t('share.qr')}
          style={{
            width: size,
            height: size,
            padding: QR_QUIET * QR_MODULES,
            backgroundColor: color.canvas,
          }}
        >
          {matrix.map((row, rowIndex) => (
            <View key={`r-${rowIndex}`} style={{ flexDirection: 'row' }}>
              {row.map((dark, columnIndex) => (
                <View
                  key={`c-${columnIndex}`}
                  style={{
                    width: QR_MODULES,
                    height: QR_MODULES,
                    backgroundColor: dark ? '#111111' : color.canvas,
                  }}
                />
              ))}
            </View>
          ))}
        </View>
        <Text tone="muted" variant="caption">
          {t('share.qr')}
        </Text>
      </View>

      {copied ? (
        <Text testID="share-copied" tone="secondary" accessibilityRole="alert">
          {t('share.copied')}
        </Text>
      ) : null}
      {shareFailed ? (
        <Text testID="share-error" tone="danger" accessibilityRole="alert">
          {t('share.error')}
        </Text>
      ) : null}

      <Button
        label={copied ? t('share.copied') : t('share.copy')}
        variant="secondary"
        onPress={() => void copy()}
        testID="share-copy"
      />
      <Button label={t('share.whatsapp')} onPress={() => void whatsapp()} testID="share-whatsapp" />
      <Button
        label={t('share.more')}
        variant="quiet"
        onPress={() => void more()}
        testID="share-more"
      />
    </View>
  );
}
