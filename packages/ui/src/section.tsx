import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { a11yState } from './a11y';
import { Icon } from './icon';
import { Text } from './text';
import { useTheme } from './theme';

/** A titled region. Use one surface per region: never a framed section inside another. */
export function Section({
  title,
  count,
  description,
  actions,
  children,
  collapsible = false,
  open,
  defaultOpen = false,
  onToggle,
  tinted = false,
  framed = false,
  testID,
  style,
}: {
  title: string;
  count?: number;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
  collapsible?: boolean;
  /** Controlled state of a collapsible section. */
  open?: boolean;
  defaultOpen?: boolean;
  onToggle?: (open: boolean) => void;
  /** Heading on a tinted band, for grouped lists. */
  tinted?: boolean;
  /** Draws the soft surface boundary. */
  framed?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const [own, setOwn] = useState(defaultOpen);
  const [focused, setFocused] = useState(false);
  const expanded = !collapsible || (open ?? own);
  const color = tinted ? t.components.table.headerForeground : t.text;
  const heading = count === undefined ? title : `${title} (${count})`;
  const titleText = (
    <Text accessibilityRole="header" aria-level={2} style={[styles.title, { color }]}>
      {heading}
    </Text>
  );
  return (
    <View
      testID={testID}
      style={[
        framed
          ? [styles.framed, { backgroundColor: t.bg, borderColor: t.components.divider }]
          : null,
        style,
      ]}
    >
      <View
        style={[
          styles.head,
          tinted ? { backgroundColor: t.components.table.headerBackground } : null,
          tinted || framed ? styles.inset : null,
        ]}
      >
        {collapsible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={heading}
            {...a11yState({ expanded })}
            onPress={() => {
              setOwn(!expanded);
              onToggle?.(!expanded);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[
              styles.toggle,
              {
                minHeight: t.density.controlMinHeight,
                borderColor: focused ? t.focus : 'transparent',
              },
            ]}
          >
            <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={16} color={color} />
            <Text style={[styles.title, { color }]}>{heading}</Text>
          </Pressable>
        ) : (
          <View style={styles.titleBox}>{titleText}</View>
        )}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {expanded ? (
        <View style={[styles.body, framed ? styles.inset : null]}>
          {description ? (
            <Text style={[styles.description, { color: t.textDim }]}>{description}</Text>
          ) : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  framed: { borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    // react-native-web starts wrapped lines at the top of a taller box.
    alignContent: 'center',
    gap: 8,
    minHeight: 40,
  },
  inset: { paddingHorizontal: 12 },
  titleBox: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  toggle: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderRadius: 6,
  },
  title: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  body: { gap: 8, paddingBottom: 4 },
  description: { fontSize: 13 },
});
