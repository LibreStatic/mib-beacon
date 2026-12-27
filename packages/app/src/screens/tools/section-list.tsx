import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { a11yState, Icon, Text, useTheme, type IconName } from '@mibbeacon/ui';
import type { MessageKey } from '../../i18n';
import { useTranslate } from '../../i18n/context';
import type { ToolSection } from './shared';

export interface ToolSectionEntry {
  key: ToolSection;
  icon: IconName;
  label: MessageKey;
  summary: MessageKey;
}

/** Every tool, in the order of the phone strip and of the list beside the open tool. */
export const TOOL_SECTIONS: readonly ToolSectionEntry[] = [
  {
    key: 'graphs',
    icon: 'graph',
    label: 'toolScreens.sectionGraphs',
    summary: 'toolScreens.graphsSummary',
  },
  {
    key: 'watches',
    icon: 'bell',
    label: 'toolScreens.sectionWatches',
    summary: 'toolScreens.watchesSummary',
  },
  {
    key: 'discovery',
    icon: 'scan',
    label: 'toolScreens.sectionDiscovery',
    summary: 'toolScreens.discoverySummary',
  },
  {
    key: 'compare',
    icon: 'compare',
    label: 'toolScreens.sectionCompare',
    summary: 'toolScreens.compareSummary',
  },
  {
    key: 'ports',
    icon: 'port',
    label: 'toolScreens.sectionPorts',
    summary: 'toolScreens.portsSummary',
  },
  {
    key: 'switch-map',
    icon: 'tree',
    label: 'toolScreens.sectionSwitchMap',
    summary: 'toolScreens.switchMapSummary',
  },
  {
    key: 'cisco',
    icon: 'camera',
    label: 'toolScreens.sectionCisco',
    summary: 'toolScreens.ciscoSummary',
  },
  {
    key: 'reachability',
    icon: 'activity',
    label: 'toolScreens.sectionReachability',
    summary: 'toolScreens.reachabilitySummary',
  },
  {
    key: 'exports',
    icon: 'export',
    label: 'toolScreens.sectionExports',
    summary: 'toolScreens.exportsSummary',
  },
];

/** The tools beside the open one, on pages wide enough for both. */
export function ToolSectionList({
  selected,
  onSelect,
}: {
  selected: ToolSection;
  onSelect: (section: ToolSection) => void;
}) {
  const translate = useTranslate();
  return (
    <View role="navigation" aria-label={translate('toolScreens.chooseTool')} style={styles.list}>
      {TOOL_SECTIONS.map((item) => (
        <SectionRow
          key={item.key}
          icon={item.icon}
          title={translate(item.label)}
          summary={translate(item.summary)}
          active={item.key === selected}
          onPress={() => onSelect(item.key)}
        />
      ))}
    </View>
  );
}

function SectionRow({
  icon,
  title,
  summary,
  active,
  onPress,
}: {
  icon: IconName;
  title: string;
  summary: string;
  active: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const colors = active ? t.components.selected : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${summary}`}
      {...a11yState({ selected: active })}
      aria-current={active ? 'page' : undefined}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.row,
        {
          minHeight: t.density.controlMinHeight,
          backgroundColor:
            colors?.background ?? (hovered ? t.components.hover.background : 'transparent'),
          borderBottomColor: t.components.divider,
          borderStartColor: focused ? t.focus : (colors?.border ?? 'transparent'),
        },
      ]}
    >
      <Icon name={icon} size={20} color={colors?.icon ?? t.text} />
      <View style={styles.copy}>
        <Text
          style={[
            styles.title,
            { color: colors?.foreground ?? t.text, fontWeight: active ? '800' : '600' },
          ]}
        >
          {title}
        </Text>
        <Text style={[styles.summary, { color: colors?.mutedForeground ?? t.textDim }]}>
          {summary}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderStartWidth: 3,
  },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: 14 },
  summary: { fontSize: 12 },
});
