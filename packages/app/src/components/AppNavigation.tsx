import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  FocusPressable,
  a11yState,
  Icon,
  Text,
  useSafeAreaBottomInset,
  useTheme,
  type IconName,
} from '@mibbeacon/ui';
import type { EngineInfo } from '@mibbeacon/core/client';
import { useTranslate } from '../i18n/context';
import type { NavigationTab } from '../navigation';
import { NAVIGATION_RAIL_WIDTH, NAVIGATION_SIDEBAR_WIDTH } from '../responsive-layout';
import type { Tab } from '../store';
import { AccountMenu, TenantSwitcher } from './AccountMenu';
import { MibBeaconMark } from './MibBeaconMark';
import { PacketActivityLights } from './PacketConsole';

export const NAVIGATION_ITEM_MIN_HEIGHT = 44;
export const NAVIGATION_ACTION_MIN_HEIGHT = 44;
const SIDEBAR_PADDING = 14;

function NavigationItem({
  item,
  active,
  expanded,
  badgeCount,
  onPress,
  onLayout,
  onHoverChange,
}: {
  item: NavigationTab;
  active: boolean;
  expanded: boolean;
  badgeCount?: number;
  onPress: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
  onHoverChange: (hovered: boolean) => void;
}) {
  const t = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <FocusPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      {...a11yState({ selected: active })}
      aria-current={active ? 'page' : undefined}
      onLayout={onLayout}
      // Hover-only names would be invisible to keyboard and touch users.
      onFocus={() => onHoverChange(true)}
      onBlur={() => onHoverChange(false)}
      onLongPress={() => onHoverChange(true)}
      onPressOut={() => onHoverChange(false)}
      onHoverIn={() => {
        setHovered(true);
        onHoverChange(true);
      }}
      onHoverOut={() => {
        setHovered(false);
        onHoverChange(false);
      }}
      style={({ pressed }) => [
        styles.navItem,
        expanded ? styles.navItemExpanded : styles.navItemRail,
        {
          backgroundColor: active
            ? t.components.selected.background
            : hovered || pressed
              ? t.components.hover.background
              : 'transparent',
          // The bar is the non-color cue of the current destination.
          borderStartColor: active ? t.components.selected.border : 'transparent',
        },
      ]}
    >
      <View style={styles.navGlyphWrap}>
        <Icon
          name={item.icon}
          size={20}
          color={
            active
              ? t.components.selected.icon
              : hovered
                ? t.components.hover.icon
                : expanded
                  ? t.workbench.sideBarForeground
                  : t.workbench.activityBarForeground
          }
        />
        {badgeCount && !expanded ? (
          <View style={[styles.badge, { backgroundColor: t.components.badge.background }]}>
            <Text style={[styles.badgeText, { color: t.components.badge.foreground }]}>
              {badgeCount > 99 ? '99+' : badgeCount}
            </Text>
          </View>
        ) : null}
      </View>
      {expanded ? (
        <Text
          style={[
            styles.navLabel,
            {
              fontWeight: active ? '700' : '500',
              color: active
                ? t.components.selected.foreground
                : hovered
                  ? t.components.hover.foreground
                  : t.workbench.sideBarForeground,
            },
          ]}
        >
          {item.label}
        </Text>
      ) : null}
      {badgeCount && expanded ? (
        <View
          style={[
            styles.badge,
            styles.badgeTrailing,
            { backgroundColor: t.components.badge.background },
          ]}
        >
          <Text style={[styles.badgeText, { color: t.components.badge.foreground }]}>
            {badgeCount > 99 ? '99+' : badgeCount}
          </Text>
        </View>
      ) : null}
    </FocusPressable>
  );
}

export function AppNavigation({
  tabs,
  expanded,
  tab,
  trapCount,
  info,
  onSelect,
  onNewWindow,
  onCommands,
  onShortcuts,
}: {
  tabs: NavigationTab[];
  expanded: boolean;
  tab: Tab;
  trapCount: number;
  info: EngineInfo | null;
  onSelect: (tab: Tab) => void;
  onNewWindow?: () => void;
  onCommands: () => void;
  onShortcuts: () => void;
}) {
  const t = useTheme();
  // Nothing sits below the sidebar, so it clears the system gesture area itself.
  const bottomInset = useSafeAreaBottomInset();
  const translate = useTranslate();
  const commandsLabel = translate('shellUi.nav.commandPalette');
  const shortcutsLabel = translate('shellUi.nav.shortcuts');
  const newWindowLabel = translate('shellUi.nav.newWindow');
  const [scrollRegionY, setScrollRegionY] = useState(0);
  const [scrollOffsetY, setScrollOffsetY] = useState(0);
  const [itemLayouts, setItemLayouts] = useState<
    Record<string, { y: number; height: number; footer?: boolean }>
  >({});
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const [footerY, setFooterY] = useState(0);
  const hoveredLayout = hoveredLabel ? itemLayouts[hoveredLabel] : undefined;
  const actionProps = (label: string) => ({
    onHoverChange: (hovered: boolean) => setHoveredLabel(hovered ? label : null),
    onLayout: (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      setItemLayouts((current) => {
        const previous = current[label];
        if (previous?.y === y && previous.height === height) return current;
        return { ...current, [label]: { y, height, footer: true } };
      });
    },
  });
  // The footer offset is added here: web reports each layout once, in no fixed order.
  const tooltipTop = hoveredLayout
    ? scrollRegionY +
      (hoveredLayout.footer ? footerY : 0) +
      hoveredLayout.y -
      scrollOffsetY +
      (hoveredLayout.height - 36) / 2
    : null;
  return (
    <View
      nativeID={expanded ? 'app-sidebar-navigation' : 'app-rail-navigation'}
      style={[
        styles.sidebar,
        expanded ? styles.sidebarExpanded : styles.sidebarRail,
        {
          backgroundColor: expanded
            ? t.workbench.sideBarBackground
            : t.workbench.activityBarBackground,
          borderEndColor: t.workbench.panelBorder,
          paddingBottom: SIDEBAR_PADDING + bottomInset,
        },
      ]}
    >
      <View style={expanded ? styles.brandLockup : styles.brandRail}>
        <MibBeaconMark size={38} />
        {expanded ? (
          <View style={styles.brandCopy}>
            <Text style={[styles.brandTitle, { color: t.workbench.sideBarForeground }]}>
              MIB Beacon
            </Text>
            <Text style={[styles.brandKicker, { color: t.textDim }]}>
              {translate('shellUi.nav.brandKicker')}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={expanded ? styles.tenant : styles.tenantRail}>
        <TenantSwitcher labelled={expanded} />
      </View>
      <ScrollView
        nativeID="app-navigation-scroll-region"
        accessibilityLabel={translate('shellUi.nav.regionLabel')}
        style={styles.navigationScroll}
        contentContainerStyle={styles.navigationScrollContent}
        showsVerticalScrollIndicator
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews={false}
        scrollEventThrottle={16}
        onLayout={(event) => setScrollRegionY(event.nativeEvent.layout.y)}
        onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) =>
          setScrollOffsetY(event.nativeEvent.contentOffset.y)
        }
        onScrollBeginDrag={() => setHoveredLabel(null)}
      >
        <View style={styles.navItems}>
          {tabs.map((item) => (
            <NavigationItem
              key={item.key}
              item={item}
              active={item.key === tab}
              expanded={expanded}
              badgeCount={item.key === 'traps' ? trapCount : undefined}
              onPress={() => onSelect(item.key)}
              onLayout={(event) => {
                const { y, height } = event.nativeEvent.layout;
                setItemLayouts((current) => {
                  const previous = current[item.label];
                  if (previous?.y === y && previous.height === height) return current;
                  return { ...current, [item.label]: { y, height } };
                });
              }}
              onHoverChange={(hovered) => setHoveredLabel(hovered ? item.label : null)}
            />
          ))}
        </View>
        <View
          style={styles.sidebarFooter}
          onLayout={(event) => setFooterY(event.nativeEvent.layout.y)}
        >
          <View style={styles.packetLightsDesktop}>
            <PacketActivityLights compact={!expanded} labelColor={t.workbench.sideBarForeground} />
          </View>
          <NavigationAction
            label={commandsLabel}
            shortLabel={translate('shellUi.nav.commandsShort')}
            {...actionProps(commandsLabel)}
            icon="command"
            expanded={expanded}
            onPress={onCommands}
          />
          <NavigationAction
            label={shortcutsLabel}
            shortLabel={translate('shellUi.nav.shortcutsShort')}
            {...actionProps(shortcutsLabel)}
            icon="help"
            expanded={expanded}
            onPress={onShortcuts}
          />
          {onNewWindow ? (
            <NavigationAction
              label={newWindowLabel}
              {...actionProps(newWindowLabel)}
              icon="window-new"
              expanded={expanded}
              onPress={onNewWindow}
            />
          ) : null}
          <AccountMenu variant={expanded ? 'sidebar' : 'icon'} />
          {expanded && info ? (
            <View style={[styles.engineStatus, { borderTopColor: t.components.divider }]}>
              <View style={[styles.statusDot, { backgroundColor: t.ok }]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.engineTitle, { color: t.text }]}>
                  {translate('shellUi.nav.engineReady')}
                </Text>
                <Text style={[styles.engineMeta, { color: t.textDim }]} numberOfLines={1}>
                  {info.platform} · net-snmp {info.netSnmpVersion}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
      {!expanded && hoveredLabel && tooltipTop !== null ? (
        <View
          nativeID="app-navigation-rail-tooltip"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.navTooltip,
            { top: tooltipTop, backgroundColor: t.surfaceAlt, borderColor: t.border },
          ]}
        >
          <Text style={[styles.navTooltipText, { color: t.text }]}>{hoveredLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

function NavigationAction({
  label,
  shortLabel = label,
  icon,
  expanded,
  onPress,
  onHoverChange,
  onLayout,
}: {
  label: string;
  /** Visible text in the expanded sidebar when the full name does not fit. */
  shortLabel?: string;
  icon: IconName;
  expanded: boolean;
  onPress: () => void;
  onHoverChange: (hovered: boolean) => void;
  onLayout: (event: LayoutChangeEvent) => void;
}) {
  const t = useTheme();
  return (
    <FocusPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onLayout={onLayout}
      onHoverIn={() => onHoverChange(true)}
      onHoverOut={() => onHoverChange(false)}
      onFocus={() => onHoverChange(true)}
      onBlur={() => onHoverChange(false)}
      onLongPress={() => onHoverChange(true)}
      onPressOut={() => onHoverChange(false)}
      style={({ pressed }) => [
        styles.navigationAction,
        expanded ? styles.navItemExpanded : styles.navItemRail,
        { backgroundColor: pressed ? t.components.hover.background : 'transparent' },
      ]}
    >
      <View style={styles.navGlyphWrap}>
        <Icon name={icon} size={18} color={t.accent} />
      </View>
      {expanded ? (
        <Text style={[styles.navLabel, { color: t.workbench.sideBarForeground }]}>
          {shortLabel}
        </Text>
      ) : null}
    </FocusPressable>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    borderEndWidth: 1,
    paddingTop: SIDEBAR_PADDING,
    alignItems: 'center',
    minHeight: 0,
    zIndex: 1,
  },
  sidebarExpanded: { width: NAVIGATION_SIDEBAR_WIDTH, paddingHorizontal: 10 },
  sidebarRail: { width: NAVIGATION_RAIL_WIDTH, paddingHorizontal: 7 },
  brandLockup: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    paddingHorizontal: 5,
  },
  brandRail: { marginBottom: 14 },
  brandCopy: { flex: 1, minWidth: 0 },
  brandTitle: { fontSize: 15, fontWeight: '700' },
  brandKicker: { fontSize: 10, marginTop: 1 },
  tenant: { alignSelf: 'stretch', marginBottom: 10 },
  tenantRail: { marginBottom: 6 },
  navigationScroll: { flex: 1, flexShrink: 1, minHeight: 0, alignSelf: 'stretch' },
  navigationScrollContent: { flexGrow: 1, overflow: 'visible' },
  navItems: { flexGrow: 1, flexShrink: 0, alignSelf: 'stretch', gap: 2 },
  navItem: {
    minHeight: NAVIGATION_ITEM_MIN_HEIGHT,
    borderStartWidth: 3,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  navItemExpanded: { paddingHorizontal: 9, gap: 11 },
  navItemRail: { justifyContent: 'center', paddingEnd: 3 },
  navGlyphWrap: { width: 26, alignItems: 'center' },
  navTooltip: {
    position: 'absolute',
    start: 64,
    minHeight: 36,
    minWidth: 96,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  navTooltipText: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  navLabel: { fontSize: 14, flexShrink: 1 },
  sidebarFooter: { flexShrink: 0, alignSelf: 'stretch', gap: 4, marginTop: 12 },
  packetLightsDesktop: { minHeight: 22, alignItems: 'center', justifyContent: 'center' },
  navigationAction: {
    minHeight: NAVIGATION_ACTION_MIN_HEIGHT,
    borderStartWidth: 3,
    borderColor: 'transparent',
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  engineStatus: {
    borderTopWidth: 1,
    paddingHorizontal: 5,
    paddingTop: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  engineTitle: { fontSize: 10, fontWeight: '700' },
  engineMeta: { fontSize: 9, marginTop: 1 },
  badge: {
    position: 'absolute',
    top: -4,
    end: -12,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeTrailing: { position: 'relative', top: 0, end: 0, marginStart: 'auto' },
  badgeText: { fontSize: 9, fontWeight: '800' },
});
