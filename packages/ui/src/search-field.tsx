import { forwardRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { isRtlLayout } from './direction';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { useUiStrings } from './strings';
import { useTheme } from './theme';

export type SearchFieldProps = Omit<TextInputProps, 'style' | 'onChangeText' | 'value'> & {
  /** Accessible name. */
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  style?: StyleProp<ViewStyle>;
};

/** Text filter with a leading magnifier and a clear button. */
export const SearchField = forwardRef<TextInput, SearchFieldProps>(function SearchField(
  { label, value, onChangeText, style, placeholder, onFocus, onBlur, ...props },
  ref,
) {
  const t = useTheme();
  const strings = useUiStrings();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.box,
        {
          minHeight: t.density.controlMinHeight,
          borderColor: focused ? t.focus : t.border,
          borderWidth: focused ? 2 : 1,
          backgroundColor: t.workbench.inputBackground,
        },
        style,
      ]}
    >
      <Icon name="search" size={16} color={t.workbench.inputForeground} />
      <TextInput
        // Browsers lay out an empty automatic-direction input left to right.
        {...(isRtlLayout() && !value ? ({ dir: 'rtl' } as object) : {})}
        {...props}
        ref={ref}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={t.workbench.inputForeground}
        autoCapitalize="none"
        autoCorrect={false}
        maxFontSizeMultiplier={1.3}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, styles.noOutline, { color: t.workbench.inputForeground }]}
      />
      {value ? (
        <IconButton
          icon="close"
          iconSize={14}
          label={strings.clearSearch}
          onPress={() => onChangeText('')}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 6,
    paddingStart: 10,
    minWidth: 160,
  },
  input: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    paddingVertical: 4,
    paddingEnd: 8,
    fontSize: 14,
    // The box draws the focus ring.
    outlineWidth: 0,
  },
  // A browser's `auto` outline ignores the width. React Native's type has no `none`.
  noOutline: Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {},
});
