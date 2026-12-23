import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { isRtlLayout } from './direction';
import { ICON_PATHS, MIRRORED_ICONS, type IconName } from './icon-paths';
import { useTheme } from './theme';

/**
 * Decorative line icon. It is hidden from assistive technology: the control or row
 * that holds it must carry the accessible name. Directional icons mirror in RTL.
 */
export function Icon({
  name,
  size = 18,
  color,
  strokeWidth = 1.8,
}: {
  name: IconName;
  size?: number;
  /** Defaults to the theme text color. */
  color?: string;
  strokeWidth?: number;
}) {
  const t = useTheme();
  const mirrored = MIRRORED_ICONS.has(name) && isRtlLayout();
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{ width: size, height: size, transform: [{ scaleX: mirrored ? -1 : 1 }] }}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d={ICON_PATHS[name]}
          stroke={color ?? t.text}
          // Dots are zero-length strokes, so they need a heavier pen to stay visible.
          strokeWidth={name.startsWith('more') ? strokeWidth * 1.6 : strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </View>
  );
}
