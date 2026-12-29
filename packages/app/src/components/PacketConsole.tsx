import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  type FlatList,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  FocusPressable,
  a11yState,
  Button,
  Chip,
  consolePalette,
  ThemeProvider,
  useSafeAreaBottomInset,
  useTheme,
  LtrText,
  Text,
  useMotionResolution,
  FocusFlatList,
  FocusScrollView,
} from '@mibbeacon/ui';
import type { PacketTraceEvent } from '@mibbeacon/core/client';
import { useEngine, useEngineOwnership } from '../engine-context';
import { clearPacketHistory, resumePacketHistory } from '../engine-manual-actions';
import { useKeyboardFreeHeight, useResponsiveLayout } from '../responsive-context';
import { useTranslate } from '../i18n/context';
import { useAppStore } from '../store';
import {
  formatPacketHexDump,
  getPacketActivityLights,
  getPacketConsoleLayout,
  isPacketConsoleBeside,
  LOW_PACKET_CONSOLE_HEIGHT,
  LOW_WIDE_PACKET_CONSOLE_HEIGHT,
  packetConsoleSideWidth,
  packetDockHeight,
} from '../packet-console';
import type { AppHostAdapter, PacketCaptureExportReader } from '../AppRoot';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../action-registry-react';
import { keyboardAction } from '../keyboard-action-catalog';

// The packet console is a fixed-dark terminal in both themes; colors come from
// the shared, contrast-tested consolePalette rather than the app theme.
const CONSOLE_BG = consolePalette.bg;
const CONSOLE_PANEL = consolePalette.panel;
const CONSOLE_LINE = consolePalette.line;
const CONSOLE_TEXT = consolePalette.text;
const CONSOLE_DIM = consolePalette.dim;
const CONSOLE_OK = consolePalette.ok;
const CONSOLE_ERROR = consolePalette.error;

export function PacketActivityLights({
  compact = false,
  labelColor,
}: {
  compact?: boolean;
  /** Foreground of the surface behind the labels; the console's dim tone by default. */
  labelColor?: string;
}) {
  const packets = useAppStore((state) => state.packetEvents);
  const [, refresh] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => refresh((value) => value + 1), 1_850);
    return () => clearTimeout(timer);
  }, [packets]);
  const lights = getPacketActivityLights(packets);
  const translate = useTranslate();
  return (
    <View
      accessibilityLabel={translate('shellUi.packet.activity', {
        tx: translate(lights.tx ? 'shellUi.packet.active' : 'shellUi.packet.idle'),
        rx: translate(lights.rx ? 'shellUi.packet.active' : 'shellUi.packet.idle'),
        errors: translate(lights.error ? 'shellUi.packet.active' : 'shellUi.packet.idle'),
      })}
      style={styles.lights}
    >
      <ActivityDot
        active={lights.tx}
        color={CONSOLE_OK}
        label={compact ? undefined : 'TX'}
        labelColor={labelColor}
      />
      <ActivityDot
        active={lights.rx}
        color={CONSOLE_OK}
        label={compact ? undefined : 'RX'}
        labelColor={labelColor}
      />
      <ActivityDot
        active={lights.error}
        color={CONSOLE_ERROR}
        label={compact ? undefined : 'ERR'}
        labelColor={labelColor}
      />
    </View>
  );
}

function ActivityDot({
  active,
  color,
  label,
  labelColor,
}: {
  active: boolean;
  color: string;
  label?: string;
  labelColor?: string;
}) {
  const opacity = useRef(new Animated.Value(active ? 1 : 0.24)).current;
  const reduced = useMotionResolution() === 'reduce';
  useEffect(() => {
    opacity.stopAnimation();
    if (!active || reduced) {
      opacity.setValue(active ? 1 : 0.24);
      return;
    }
    const pulse = Animated.sequence(
      Array.from({ length: 6 }, (_, index) =>
        Animated.timing(opacity, {
          toValue: index % 2 === 0 ? 1 : 0.38,
          duration: 150,
          useNativeDriver: true,
        }),
      ),
    );
    const pulseLoop = Animated.loop(pulse);
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [active, opacity, reduced]);
  return (
    <View style={styles.lightItem}>
      <Animated.View
        style={[
          styles.lightDot,
          { backgroundColor: active ? color : consolePalette.dotIdle, opacity, shadowColor: color },
        ]}
      />
      {label ? (
        <Text style={[styles.lightLabel, labelColor ? { color: labelColor } : null]}>{label}</Text>
      ) : null}
    </View>
  );
}

export function PacketConsole({ host }: { host?: AppHostAdapter }) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const exportAttempt = useRef(0);
  const { mode, width, height } = useResponsiveLayout();
  const dockHeight = packetDockHeight(Platform.OS, mode);
  const density = useTheme().density.mode;
  const open = useAppStore((state) => state.packetConsoleOpen);
  const paused = useAppStore((state) => state.packetFeedPaused);
  const packets = useAppStore((state) => state.packetEvents);
  const status = useAppStore((state) => state.packetStatus);
  const windowHeight = useKeyboardFreeHeight();
  const placement = useAppStore((state) => state.packetConsolePlacement);
  const beside = isPacketConsoleBeside(mode, windowHeight, open, placement);
  // A side console is as narrow as a phone, so it takes the phone arrangement.
  const narrow = mode === 'compact' || beside;
  // Wide layouts have no tab bar below, so the console itself clears the system gesture area.
  const bottomInset = useSafeAreaBottomInset();
  const layout = getPacketConsoleLayout(mode, height, mode === 'compact' ? 0.68 : 0.42, dockHeight);
  // The size from the last drag. A rotation limits it, and gives it back with the space.
  const [preferredSize, setPreferredSize] = useState<number | null>(null);
  const size = Math.max(layout.minSize, Math.min(layout.maxSize, preferredSize ?? layout.size));
  // Too low for two panes: the controls and the inspector scroll with the packets instead.
  const low =
    (beside ? windowHeight : size) <
    (narrow ? LOW_PACKET_CONSOLE_HEIGHT : LOW_WIDE_PACKET_CONSOLE_HEIGHT);
  const stacked = narrow || low;
  const packetList = useRef<FlatList<PacketTraceEvent>>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [direction, setDirection] = useState<'all' | 'tx' | 'rx'>('all');
  const [validity, setValidity] = useState<'all' | 'valid' | 'invalid'>('all');
  const [exporting, setExporting] = useState(false);
  const translate = useTranslate();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const dragStart = useRef(size);
  const filtered = useMemo(
    () =>
      packets.filter(
        (packet) =>
          (direction === 'all' || packet.direction === direction) &&
          (validity === 'all' || packet.status === validity),
      ),
    [direction, packets, validity],
  );
  const selected = filtered.find(({ id }) => id === selectedId) ?? filtered.at(-1) ?? null;
  useEffect(() => {
    if (!selectedId && filtered.length) setSelectedId(filtered.at(-1)!.id);
  }, [filtered, selectedId]);
  // One responder for the whole drag: a new one per size would lose the distance already moved.
  const drag = useRef({ size, open, layout, beside });
  drag.current = { size, open, layout, beside };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dy) > 3,
        onPanResponderGrant: () => {
          dragStart.current = drag.current.size;
        },
        onPanResponderMove: (_event, gesture) => {
          const { open: expanded, layout: limits, beside: fullHeight } = drag.current;
          if (!expanded || fullHeight) return;
          const next = dragStart.current - gesture.dy;
          setPreferredSize(Math.max(limits.minSize, Math.min(limits.maxSize, next)));
        },
        onPanResponderRelease: (_event, gesture) => {
          if (!drag.current.open && Math.abs(gesture.dy) > 12)
            useAppStore.getState().setPacketConsoleOpen(true);
        },
      }),
    [],
  );

  const clear = useCallback(async () => {
    await clearPacketHistory(engine, ownsEngine);
    if (ownsEngine()) setSelectedId(null);
  }, [engine, ownsEngine]);
  const togglePause = useCallback(async () => {
    if (!paused) {
      useAppStore.getState().setPacketFeedPaused(true);
      return;
    }
    await resumePacketHistory(engine, ownsEngine);
  }, [engine, ownsEngine, paused]);
  const exportCapture = useCallback(async () => {
    if (!ownsEngine()) return;
    const attempt = ++exportAttempt.current;
    setExporting(true);
    setMessage(null);
    let id: string | null = null;
    try {
      const descriptor = await engine.packets.export.create();
      id = descriptor.id;
      if (!ownsEngine() || exportAttempt.current !== attempt) return;
      const reader: PacketCaptureExportReader = {
        fileName: descriptor.fileName,
        byteLength: descriptor.byteLength,
        readChunk: async (offset) => engine.packets.export.readChunk(descriptor.id, offset),
      };
      if (host?.savePacketCapture) await host.savePacketCapture(reader);
      else if (Platform.OS === 'web' && typeof document !== 'undefined')
        await downloadInBrowser(reader);
      else throw new Error(translate('shellUi.packet.noExporter'));
      if (ownsEngine() && exportAttempt.current === attempt)
        setMessage({
          ok: true,
          text: translate('shellUi.packet.exported', { name: descriptor.fileName }),
        });
    } catch (error) {
      if (ownsEngine() && exportAttempt.current === attempt)
        setMessage({ ok: false, text: error instanceof Error ? error.message : String(error) });
    } finally {
      if (id) await engine.packets.export.dispose(id).catch(() => undefined);
      if (ownsEngine() && exportAttempt.current === attempt) setExporting(false);
    }
  }, [engine, host, ownsEngine, translate]);
  const reportActionError = useCallback((text: string) => setMessage({ ok: false, text }), []);
  const dispatchAction = useRegisteredActionDispatcher(reportActionError);
  const hasPackets = packets.length > 0;
  const packetActions = useMemo(
    () => [
      keyboardAction(
        'packets:toggle-console',
        translate(open ? 'shellUi.packet.collapse' : 'shellUi.packet.open'),
        'Packet Console',
        () => useAppStore.getState().setPacketConsoleOpen(!open),
      ),
      keyboardAction(
        'packets:toggle-pause',
        translate(paused ? 'shellUi.packet.resumeFeed' : 'shellUi.packet.pauseFeed'),
        'Packet Console',
        togglePause,
      ),
      keyboardAction(
        'packets:clear',
        translate('shellUi.packet.clearHistory'),
        'Packet Console',
        clear,
        {
          enabled: hasPackets
            ? { value: true }
            : { value: false, reason: translate('shellUi.packet.alreadyEmpty') },
          confirmation: {
            kind: 'destructive',
            title: translate('shellUi.packet.clearTitle'),
            description: translate('shellUi.packet.clearDescription'),
          },
          glyph: '⌫',
        },
      ),
      keyboardAction(
        'packets:export-pcapng',
        translate('shellUi.packet.exportCapture'),
        'Packet Console',
        exportCapture,
        {
          enabled: exporting
            ? { value: false, reason: translate('shellUi.packet.exportRunning') }
            : hasPackets
              ? { value: true }
              : { value: false, reason: translate('shellUi.packet.captureFirst') },
          glyph: '⇩',
        },
      ),
    ],
    [clear, exportCapture, exporting, hasPackets, open, paused, togglePause, translate],
  );
  useRegisteredCatalogActions('packets', packetActions);

  const shellStyle = beside
    ? [styles.sideShell, { width: packetConsoleSideWidth(width), paddingBottom: bottomInset }]
    : layout.overlay
      ? [
          styles.mobileShell,
          // The collapsed bar casts no shadow over the content above it.
          open ? styles.mobileShellOpen : null,
          { height: open ? size : layout.collapsedSize },
        ]
      : // One more pixel for the top border, so the collapsed tab is not clipped.
        [
          styles.desktopShell,
          {
            height: (open ? size : layout.collapsedSize + 1) + bottomInset,
            paddingBottom: bottomInset,
          },
        ];
  const filters = (
    <>
      <View style={styles.filterGroup}>
        {(['all', 'tx', 'rx'] as const).map((value) => (
          <Chip
            key={value}
            label={value === 'all' ? translate('shellUi.packet.all') : value.toUpperCase()}
            active={direction === value}
            onPress={() => setDirection(value)}
          />
        ))}
      </View>
      <View style={styles.filterGroup}>
        {(['all', 'valid', 'invalid'] as const).map((value) => (
          <Chip
            key={`validity-${value}`}
            label={translate(
              value === 'all'
                ? 'shellUi.packet.any'
                : value === 'valid'
                  ? 'shellUi.packet.ok'
                  : 'shellUi.packet.errors',
            )}
            active={validity === value}
            onPress={() => setValidity(value)}
          />
        ))}
      </View>
      {paused ? <Text style={styles.paused}>{translate('shellUi.packet.paused')}</Text> : null}
    </>
  );
  const footer = (
    <View style={[styles.footer, narrow ? styles.footerMobile : null]}>
      <Text style={styles.footerText}>
        {translate('shellUi.packet.footer', {
          mode: translate(`shellUi.packet.persistence_${status?.persistence ?? 'loading'}`),
          size: status?.retentionMiB ?? 32,
        })}
      </Text>
    </View>
  );
  const controls = (
    <>
      <View
        style={[
          styles.toolbar,
          narrow ? styles.toolbarMobile : null,
          beside ? styles.toolbarSide : null,
        ]}
      >
        {beside ? null : (
          <View style={styles.consoleTitleWrap}>
            <Text numberOfLines={1} style={styles.consolePrompt}>
              mibbeacon://wire
            </Text>
            {!narrow ? (
              <Text style={styles.consoleMeta}>{translate('shellUi.packet.inspector')}</Text>
            ) : null}
          </View>
        )}
        <View style={[styles.toolbarActions, narrow ? styles.toolbarActionsMobile : null]}>
          <Button
            title={translate(paused ? 'shellUi.packet.resume' : 'shellUi.packet.pause')}
            small
            variant="ghost"
            onPress={() => void dispatchAction('packets:toggle-pause')}
          />
          <Button
            title={translate('shellUi.packet.clear')}
            small
            variant="ghost"
            onPress={() => void dispatchAction('packets:clear')}
          />
          <Button
            title={exporting ? translate('shellUi.packet.exporting') : 'PCAPNG'}
            small
            disabled={exporting || packets.length === 0}
            onPress={() => void dispatchAction('packets:export-pcapng')}
          />
        </View>
      </View>
      {beside ? (
        // One row that scrolls, so the packets keep the height.
        <ScrollView
          horizontal
          style={styles.filtersSide}
          contentContainerStyle={styles.filtersSideContent}
        >
          {filters}
        </ScrollView>
      ) : (
        <View style={[styles.filters, narrow ? styles.filtersMobile : null]}>{filters}</View>
      )}
      {status?.warning ? <Text style={styles.warning}>{status.warning}</Text> : null}
      {message ? (
        <Text
          style={{
            color: message.ok ? CONSOLE_OK : CONSOLE_ERROR,
            fontSize: 10,
            paddingHorizontal: 10,
          }}
        >
          {message.text}
        </Text>
      ) : null}
    </>
  );
  const inspector = (
    <View
      style={[
        styles.hexPane,
        stacked ? styles.hexPaneMobile : null,
        low ? styles.hexPaneLow : null,
      ]}
    >
      {selected ? (
        <>
          <View style={styles.hexHead}>
            <Text style={styles.hexTitle}>
              {selected.direction.toUpperCase()} · {selected.operation.toUpperCase()} ·{' '}
              {translate('shellUi.packet.bytes', { count: selected.byteLength })}
            </Text>
            <Text
              style={[
                styles.hexStatus,
                {
                  color:
                    selected.status === 'invalid'
                      ? CONSOLE_ERROR
                      : selected.status === 'valid'
                        ? CONSOLE_OK
                        : consolePalette.pending,
                },
              ]}
            >
              {translate(`shellUi.packet.status_${selected.status}`)}
            </Text>
          </View>
          <FocusScrollView
            style={styles.hexViewport}
            contentContainerStyle={styles.hexViewportContent}
            nestedScrollEnabled
          >
            <FocusScrollView
              horizontal
              contentContainerStyle={styles.hexScroll}
              nestedScrollEnabled
            >
              <LtrText style={styles.hexDump}>{formatPacketHexDump(selected.rawHex)}</LtrText>
            </FocusScrollView>
          </FocusScrollView>
          {selected.error ? <Text style={styles.packetError}>{selected.error}</Text> : null}
        </>
      ) : (
        <Text style={styles.empty}>{translate('shellUi.packet.select')}</Text>
      )}
    </View>
  );
  return (
    <View nativeID="packet-console" style={shellStyle} pointerEvents="box-none">
      <View {...pan.panHandlers} style={[styles.dragZone, { height: dockHeight }]}>
        <FocusPressable
          focusColor={consolePalette.ok}
          accessibilityRole="button"
          accessibilityLabel={translate(open ? 'shellUi.packet.collapse' : 'shellUi.packet.open')}
          {...a11yState({ expanded: open })}
          onPress={() => void dispatchAction('packets:toggle-console')}
          hitSlop={{ top: 10, bottom: 10, left: 0, right: 0 }}
          style={[styles.pullTab, { height: dockHeight }]}
        >
          {beside ? null : <View style={styles.grip} />}
          <Text style={styles.pullLabel}>{translate('shellUi.packet.tab')}</Text>
          <PacketActivityLights compact />
          <Text style={styles.packetCount}>{packets.length}</Text>
        </FocusPressable>
      </View>
      {open ? (
        // The console is dark in every theme, so its controls take dark tokens too.
        <ThemeProvider mode="dark" density={density}>
          <View style={[styles.consoleBody, { paddingTop: dockHeight }]}>
            {low ? null : controls}
            <View style={[styles.workspace, stacked ? styles.workspaceMobile : null]}>
              {/* Android does not draw an end border on a list, so the frame carries it. */}
              <View style={[styles.packetList, stacked ? styles.packetListMobile : null]}>
                <FocusFlatList
                  listRef={packetList}
                  data={[...filtered].reverse()}
                  keyExtractor={({ id }) => id}
                  ListHeaderComponent={
                    low ? (
                      <>
                        {controls}
                        {inspector}
                        {footer}
                      </>
                    ) : beside ? (
                      footer
                    ) : null
                  }
                  ListEmptyComponent={
                    <Text style={styles.empty}>{translate('shellUi.packet.waiting')}</Text>
                  }
                  renderItem={({ item }) => (
                    <PacketRow
                      packet={item}
                      selected={item.id === selected?.id}
                      onPress={() => {
                        setSelectedId(item.id);
                        if (low) packetList.current?.scrollToOffset({ offset: 0, animated: false });
                      }}
                    />
                  )}
                />
              </View>
              {low ? null : inspector}
            </View>
            {beside || low ? null : footer}
          </View>
        </ThemeProvider>
      ) : null}
    </View>
  );
}

function PacketRow({
  packet,
  selected,
  onPress,
}: {
  packet: PacketTraceEvent;
  selected: boolean;
  onPress: () => void;
}) {
  const translate = useTranslate();
  const color =
    packet.status === 'invalid'
      ? CONSOLE_ERROR
      : packet.status === 'pending'
        ? consolePalette.pending
        : CONSOLE_OK;
  return (
    <FocusPressable
      focusColor={consolePalette.ok}
      onPress={onPress}
      style={[styles.packetRow, selected ? styles.packetRowSelected : null]}
    >
      <LtrText style={[styles.direction, { color }]}>
        {packet.direction === 'tx' ? '→ TX' : '← RX'}
      </LtrText>
      <View style={{ flex: 1 }}>
        <LtrText style={styles.packetHeadline} numberOfLines={1}>
          {packet.operation.toUpperCase()} ·{' '}
          {packet.remoteAddress ?? translate('shellUi.packet.unknownHost')}:
          {packet.remotePort ?? '—'}
        </LtrText>
        <LtrText style={styles.packetMeta}>
          {new Date(packet.timestamp).toLocaleTimeString()} · {packet.transport} ·{' '}
          {packet.byteLength} B
        </LtrText>
      </View>
    </FocusPressable>
  );
}

async function downloadInBrowser(reader: PacketCaptureExportReader): Promise<void> {
  const chunks: Uint8Array[] = [];
  let offset = 0;
  while (offset < reader.byteLength) {
    const chunk = await reader.readChunk(offset);
    chunks.push(decodeBase64(chunk.base64));
    offset = chunk.nextOffset;
    if (chunk.done) break;
  }
  const blob = new Blob(chunks as BlobPart[], { type: 'application/vnd.tcpdump.pcap' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = reader.fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

const styles = StyleSheet.create({
  desktopShell: {
    flexShrink: 0,
    backgroundColor: CONSOLE_BG,
    borderTopWidth: 1,
    borderTopColor: CONSOLE_LINE,
    overflow: 'hidden',
  },
  sideShell: {
    flexShrink: 0,
    backgroundColor: CONSOLE_BG,
    borderStartWidth: 1,
    borderStartColor: CONSOLE_LINE,
    overflow: 'hidden',
  },
  mobileShell: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 90,
    backgroundColor: CONSOLE_BG,
    borderTopWidth: 1,
    borderTopColor: CONSOLE_LINE,
    overflow: 'hidden',
  },
  mobileShellOpen: {
    shadowColor: consolePalette.shadow,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -8 },
    elevation: 18,
  },
  dragZone: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 3,
    alignItems: 'center',
  },
  pullTab: {
    minWidth: 168,
    paddingHorizontal: 10,
    backgroundColor: CONSOLE_PANEL,
    borderColor: CONSOLE_LINE,
    borderWidth: 1,
    borderTopWidth: 0,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  grip: { width: 18, height: 2, borderRadius: 1, backgroundColor: consolePalette.grip },
  pullLabel: {
    color: CONSOLE_TEXT,
    fontFamily: 'monospace',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  packetCount: { color: CONSOLE_DIM, fontFamily: 'monospace', fontSize: 9 },
  lights: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  lightItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  lightDot: { width: 7, height: 7, borderRadius: 4, shadowOpacity: 0.9, shadowRadius: 5 },
  lightLabel: { color: CONSOLE_DIM, fontFamily: 'monospace', fontSize: 11 },
  consoleBody: { flex: 1, backgroundColor: CONSOLE_BG },
  toolbar: {
    minHeight: 44,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: CONSOLE_LINE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toolbarMobile: {
    minHeight: 80,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 4,
  },
  toolbarSide: { minHeight: 44 },
  consoleTitleWrap: { flex: 1 },
  consolePrompt: { color: CONSOLE_OK, fontFamily: 'monospace', fontSize: 12, fontWeight: '700' },
  consoleMeta: { color: CONSOLE_DIM, fontFamily: 'monospace', fontSize: 8, letterSpacing: 1 },
  toolbarActions: { flexDirection: 'row', gap: 5, alignItems: 'center' },
  toolbarActionsMobile: { width: '100%', justifyContent: 'flex-end' },
  filters: {
    minHeight: 38,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    borderBottomWidth: 1,
    borderBottomColor: CONSOLE_LINE,
  },
  filtersSide: {
    flexGrow: 0,
    flexShrink: 0,
    borderBottomWidth: 1,
    borderBottomColor: CONSOLE_LINE,
  },
  filtersSideContent: { alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5 },
  filtersMobile: { alignItems: 'stretch', gap: 4 },
  filterGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  paused: {
    color: consolePalette.pending,
    fontFamily: 'monospace',
    fontSize: 9,
    fontWeight: '800',
  },
  warning: {
    color: CONSOLE_ERROR,
    fontFamily: 'monospace',
    fontSize: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: consolePalette.warnBg,
  },
  workspace: { flex: 1, flexShrink: 1, minHeight: 0, flexDirection: 'row' },
  workspaceMobile: { flexDirection: 'column', minHeight: 0, overflow: 'hidden' },
  packetList: { flex: 0.42, minHeight: 0, borderEndWidth: 1, borderEndColor: CONSOLE_LINE },
  packetListMobile: { flex: 1, flexShrink: 1, minHeight: 0, borderEndWidth: 0, overflow: 'hidden' },
  packetRow: {
    minHeight: 44,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: CONSOLE_LINE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  packetRowSelected: { backgroundColor: consolePalette.rowSelected },
  direction: { width: 32, fontFamily: 'monospace', fontSize: 9, fontWeight: '900' },
  packetHeadline: { color: CONSOLE_TEXT, fontFamily: 'monospace', fontSize: 10, fontWeight: '700' },
  packetMeta: { color: CONSOLE_DIM, fontFamily: 'monospace', fontSize: 8, marginTop: 2 },
  hexPane: { flex: 0.58, minHeight: 0, backgroundColor: CONSOLE_PANEL },
  hexPaneMobile: {
    flex: 1,
    flexShrink: 1,
    minHeight: 0,
    borderTopWidth: 1,
    borderTopColor: CONSOLE_LINE,
    overflow: 'hidden',
  },
  hexPaneLow: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  hexHead: {
    minHeight: 32,
    paddingHorizontal: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: CONSOLE_LINE,
  },
  hexTitle: { color: CONSOLE_DIM, fontFamily: 'monospace', fontSize: 9, fontWeight: '700' },
  hexStatus: { fontFamily: 'monospace', fontSize: 9, fontWeight: '900' },
  hexViewport: { flex: 1, flexShrink: 1, minHeight: 0 },
  hexViewportContent: { flexGrow: 1 },
  hexScroll: { padding: 10 },
  hexDump: { color: CONSOLE_TEXT, fontFamily: 'monospace', fontSize: 10, lineHeight: 15 },
  packetError: {
    color: CONSOLE_ERROR,
    fontFamily: 'monospace',
    fontSize: 9,
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  empty: { color: CONSOLE_DIM, fontFamily: 'monospace', fontSize: 10, padding: 14 },
  footer: {
    minHeight: 22,
    paddingHorizontal: 9,
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: CONSOLE_LINE,
  },
  footerMobile: { paddingVertical: 5 },
  footerText: { color: CONSOLE_DIM, fontFamily: 'monospace', fontSize: 9, lineHeight: 12 },
});
