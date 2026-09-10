import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const LOGO_MARK = require('@/assets/images/logo-mark.png');
const LOGO = require('@/assets/images/logo.png');

type BrandLogoProps = {
  size?: number;
  /** Cropped mark for chrome; full artwork for large hero placements. */
  variant?: 'mark' | 'full';
  rounded?: boolean | number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function BrandLogo({
  size = 40,
  variant = 'mark',
  rounded = false,
  accessibilityLabel = 'Sheyon Ai',
  style,
}: BrandLogoProps) {
  const radius = rounded === true ? size / 2 : rounded === false ? 0 : rounded;

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          overflow: 'hidden',
          backgroundColor: '#FFFFFF',
        },
        style,
      ]}>
      <Image
        accessibilityIgnoresInvertColors
        contentFit="contain"
        source={variant === 'full' ? LOGO : LOGO_MARK}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
