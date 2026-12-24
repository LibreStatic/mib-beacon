import { I18nManager, Platform, type TextProps, type TextStyle } from 'react-native';
import { Text } from './text';

/** True while the interface is laid out right to left. */
export function isRtlLayout(): boolean {
  if (Platform.OS === 'web') {
    return typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  }
  return Boolean(I18nManager?.isRTL);
}

const MIRRORED: Readonly<Record<string, string>> = {
  '›': '‹',
  '‹': '›',
  '»': '«',
  '«': '»',
  '→': '←',
  '←': '→',
  '▸': '◂',
  '◂': '▸',
  '▶': '◀',
  '◀': '▶',
};

/**
 * Mirrors a glyph that means "forward" or "back" when the layout is right to
 * left. Write the left-to-right glyph; anything non-directional passes through.
 */
export function directionalGlyph(glyph: string, rtl: boolean = isRtlLayout()): string {
  return rtl ? (MIRRORED[glyph] ?? glyph) : glyph;
}

/**
 * Props that keep technical text (OIDs, addresses, values, code) left to right
 * and isolated from the surrounding right-to-left text. Spread them on a `Text`
 * or `TextInput` and merge `style` into its own style.
 */
export function ltrTextProps(): { style: TextStyle; dir?: 'ltr' } {
  if (Platform.OS !== 'web') return { style: { writingDirection: 'ltr' } };
  return {
    dir: 'ltr',
    style: {
      writingDirection: 'ltr',
      unicodeBidi: 'isolate',
      // Keep block text on the reading edge of the right-to-left container.
      ...(isRtlLayout() ? { textAlign: 'right' } : {}),
    } as TextStyle,
  };
}

/** `Text` for technical content; see `ltrTextProps`. */
export function LtrText({ style, ...rest }: TextProps) {
  const ltr = ltrTextProps();
  return <Text {...rest} {...(ltr.dir ? { dir: ltr.dir } : {})} style={[ltr.style, style]} />;
}
