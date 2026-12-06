import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Button, Text, color, radius, size, space } from '@wassla/ui';

/**
 * A bottom sheet for a money action: a title, the content, and a close button of at least
 * 48dp. Mount it only while it is open. The backdrop closes it too.
 */
export function Sheet({
  title,
  closeLabel,
  onClose,
  children,
  testID,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
  testID: string;
}) {
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel={closeLabel}
          accessibilityRole="button"
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            start: 0,
            end: 0,
            backgroundColor: color.textPrimary,
            opacity: 0.4,
          }}
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          aria-modal
          role="dialog"
          aria-label={title}
          style={{
            maxHeight: '90%',
            width: '100%',
            maxWidth: size.contentMaxMobile,
            alignSelf: 'center',
            backgroundColor: color.surfaceRaised,
            borderTopStartRadius: radius.lg,
            borderTopEndRadius: radius.lg,
            padding: space.s4,
            gap: space.s3,
          }}
        >
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          <ScrollView contentContainerStyle={{ gap: space.s3 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <Button label={closeLabel} variant="quiet" onPress={onClose} testID={`${testID}-close`} />
        </View>
      </View>
    </Modal>
  );
}
