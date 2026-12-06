import { Text } from 'react-native';

type IconProps = {
  name: string;
  size?: number;
  color?: string;
  testID?: string;
};

function MockIcon({ name, testID }: IconProps) {
  return <Text testID={testID}>{name}</Text>;
}

export const Ionicons = MockIcon;
export const MaterialIcons = MockIcon;
export const MaterialCommunityIcons = MockIcon;
export const Feather = MockIcon;
export const FontAwesome = MockIcon;
export const FontAwesome5 = MockIcon;
export const FontAwesome6 = MockIcon;
export const AntDesign = MockIcon;
export const Entypo = MockIcon;
export const EvilIcons = MockIcon;
export const Fontisto = MockIcon;
export const Foundation = MockIcon;
export const Octicons = MockIcon;
export const SimpleLineIcons = MockIcon;
export const Zocial = MockIcon;
