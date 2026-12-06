import { Platform, type TextStyle } from 'react-native';
import { Text, type TextProps } from '@wassla/ui';

/**
 * Latin identifiers — order references, share URLs, phone numbers — read left
 * to right even inside an Arabic paragraph. Without an explicit direction the
 * bidi algorithm is free to move a neutral character (a leading "+", a hyphen
 * at either end) to the other side, and the identifier looks wrong.
 *
 * `unicodeBidi: isolate` is the CSS half of the same idea; React Native has no
 * equivalent on device, so it is applied only where the renderer understands it.
 */
const ISOLATED: TextStyle = {
  direction: 'ltr',
  writingDirection: 'ltr',
  ...(Platform.OS === 'web' ? ({ unicodeBidi: 'isolate' } as TextStyle) : {}),
};

/** A piece of machine text that must not be mirrored by the surrounding text. */
export function Identifier({ style, ...rest }: TextProps) {
  return <Text {...rest} style={[ISOLATED, style]} />;
}
