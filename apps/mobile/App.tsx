import { useEffect, useMemo, useState } from 'react';
import {
  DevSettings,
  I18nManager,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  useColorScheme,
} from 'react-native';
import { reloadAppAsync } from 'expo';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import Storage from 'expo-sqlite/kv-store';
import * as Sharing from 'expo-sharing';
import * as Notifications from 'expo-notifications';
import { Buffer } from 'buffer';
import { createReactNativeTransport } from '@mibbeacon/transport/react-native';
import { createEngine } from '@mibbeacon/core';
import type { AgentSpec } from '@mibbeacon/core/client';
import {
  EngineProvider,
  AppRoot,
  createReloadLayoutDirectionAdapter,
  FileImportProvider,
  useAppStore,
  type FileImportAdapter,
  type AppHostAdapter,
  type PaletteHistoryStorage,
} from '@mibbeacon/app';
import { startupMessages } from '@mibbeacon/app/startup-messages';
import { acquireNativeMibDirectory, acquireNativeMibFiles } from './src/file-import';
import { acquireNativeThemeFiles } from './src/theme-import';
import { nativeAlerts, nativeNotifications, shareNativeChartPng } from './src/native-host';
import { createMobileEffects } from './src/host-effects';
import { installNativeEffectsAudit } from './src/native-audit';

const nativeLayoutDirection = createReloadLayoutDirectionAdapter({
  isRtl: () => I18nManager.isRTL,
  allowRtl: (enabled) => I18nManager.allowRTL(enabled),
  swapLeftAndRightInRtl: (enabled) => I18nManager.swapLeftAndRightInRTL(enabled),
  forceRtl: (enabled) => I18nManager.forceRTL(enabled),
  restart: async () => {
    // Let the native confirmation dialog finish dismissing before the React
    // runtime is replaced. Reloading from inside its button callback otherwise
    // leaves the already-confirmed dialog attached to the restarted activity.
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (__DEV__) {
      DevSettings.reload('MIB Beacon layout direction changed');
      return;
    }
    await reloadAppAsync('MIB Beacon layout direction changed');
  },
});

// The Android emulator reaches the host machine (where snmpd runs) via 10.0.2.2.
const SPIKE_HOST = '10.0.2.2';
const SPIKE_PORT = 1611;

Notifications.setNotificationHandler({
  handleNotification: async (notification) => ({
    shouldPlaySound: notification.request.content.data?.mibbeaconSound === true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Mobile host: the engine runs IN-PROCESS (no IPC) with the React Native
 * transport backend. The same SpikeScreen renders as on desktop.
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <MobileApp />
    </SafeAreaProvider>
  );
}

function createMobileEngine() {
  const transport = {
    ...createReactNativeTransport({ host: Platform.OS === 'ios' ? 'ios' : 'android' }),
    ...createMobileEffects(nativeAlerts),
  };
  return createEngine(transport, {
    dbPath: `${transport.files.dataDir()}mibbeacon.db`,
    // Without the scheduler, queued action runs would never execute.
    automation: { enabled: true },
  });
}

function MobileApp() {
  const [attempt, setAttempt] = useState(0);
  const started = useMemo(() => {
    try {
      return { attempt, engine: createMobileEngine() };
    } catch (error) {
      console.error('ENGINE_FAILED', error);
      return { attempt, error: error instanceof Error ? error.message : String(error) };
    }
  }, [attempt]);
  if (!started.engine)
    return <StartupFailure detail={started.error} onRetry={() => setAttempt(attempt + 1)} />;
  return <MobileHost engine={started.engine} />;
}

/** A database that cannot be opened is reported and left alone, never silently replaced. */
function StartupFailure({ detail, onRetry }: { detail: string; onRetry: () => void }) {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  const messages = startupMessages(locale);
  const isDark = useColorScheme() === 'dark';
  const color = isDark ? '#f0f0f0' : '#1a1a1a';
  const direction = locale.startsWith('ar') ? 'rtl' : 'ltr';
  const text = { color, writingDirection: direction, fontSize: 16, lineHeight: 24 } as const;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: isDark ? '#1f1f1f' : '#f8f8f8' }}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16, direction }}>
        <Text accessibilityRole="header" style={[text, { fontSize: 20, fontWeight: '600' }]}>
          {messages.databaseTitle}
        </Text>
        <Text style={text}>{messages.databaseHint}</Text>
        <Text style={text}>{messages.details}</Text>
        <Text selectable style={[text, { fontSize: 13, writingDirection: 'ltr' }]}>
          {detail}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={{
            alignSelf: 'flex-start',
            borderWidth: 1,
            borderColor: color,
            borderRadius: 8,
            paddingHorizontal: 20,
            paddingVertical: 12,
          }}
        >
          <Text style={text}>{messages.retry}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function MobileHost({ engine }: { engine: ReturnType<typeof createEngine> }) {
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  useEffect(() => installNativeEffectsAudit(nativeNotifications, shareNativeChartPng), []);

  // Spike S3 self-test: exercise the RN transport (react-native-udp +
  // react-native-quick-crypto) with real SNMP against the host snmpd, logging a
  // machine-readable result to logcat. Dev-only.
  useEffect(() => {
    if (!__DEV__) return;
    const sysDescr = '1.3.6.1.2.1.1.1.0';
    const v2c: AgentSpec = {
      host: SPIKE_HOST,
      port: SPIKE_PORT,
      version: 'v2c',
      community: 'public',
    };
    const v3: AgentSpec = {
      host: SPIKE_HOST,
      port: SPIKE_PORT,
      version: 'v3',
      v3: {
        user: 'spike_sha256_aes128',
        level: 'authPriv',
        authProtocol: 'sha256',
        authKey: 'authpass_sha256',
        privProtocol: 'aes',
        privKey: 'privpass_aes128',
      },
    };
    (async () => {
      for (const [label, agent] of [
        ['v2c', v2c],
        ['v3-sha256-aes128', v3],
      ] as const) {
        try {
          const [vb] = await engine.ops.get({ agent, oids: [sysDescr] });
          console.log(`S3_SELFTEST ${label}: OK value="${vb?.value}"`);
        } catch (e) {
          const err = e as { code?: string; message?: string };
          console.log(`S3_SELFTEST ${label}: FAIL ${err.code ?? ''} ${err.message ?? String(e)}`);
        }
      }
    })();
  }, [engine]);

  const systemScheme = useColorScheme();
  const themeMode = useAppStore((state) => state.themeMode);
  const isDark = themeMode === 'system' ? systemScheme === 'dark' : themeMode === 'dark';
  const fileImportAdapter = useMemo<FileImportAdapter>(
    () => ({
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      acquireFiles: acquireNativeMibFiles,
      acquireDirectory: acquireNativeMibDirectory,
      destinationLabel: 'Engine on this device',
    }),
    [],
  );
  const host = useMemo<AppHostAdapter>(
    () => ({
      canOpenWindow: false,
      newWindow: () => undefined,
      layoutDirection: nativeLayoutDirection,
      themeStorage: {
        getItem: (key) => Storage.getItem(key),
        setItem: (key, value) => Storage.setItem(key, value),
        removeItem: (key) => Storage.removeItem(key),
      },
      pickThemeFiles: acquireNativeThemeFiles,
      notifications: nativeNotifications,
      shareChartPng: shareNativeChartPng,
      async savePacketCapture(capture) {
        if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is unavailable.');
        const file = new File(Paths.cache, capture.fileName);
        if (file.exists) file.delete();
        file.create({ intermediates: true });
        const handle = file.open();
        try {
          let offset = 0;
          while (offset < capture.byteLength) {
            const chunk = await capture.readChunk(offset);
            handle.writeBytes(new Uint8Array(Buffer.from(chunk.base64, 'base64')));
            offset = chunk.nextOffset;
            if (chunk.done) break;
          }
        } finally {
          handle.close();
        }
        await Sharing.shareAsync(file.uri, {
          mimeType: capture.mimeType ?? 'application/vnd.tcpdump.pcap',
          dialogTitle: capture.dialogTitle ?? 'Export MIB Beacon packet capture',
        });
      },
    }),
    [],
  );
  const paletteHistoryStorage = useMemo<PaletteHistoryStorage>(
    () => ({
      getItem: (key) => Storage.getItem(key),
      setItem: (key, value) => Storage.setItem(key, value),
      removeItem: (key) => Storage.removeItem(key),
    }),
    [],
  );
  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{
        flex: 1,
        backgroundColor: isDark ? '#1f1f1f' : '#f8f8f8',
      }}
    >
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {/*
        Edge-to-edge Android never resizes the window for the keyboard, so every screen shrinks
        here. It sits at the top of the window: further down, the avoiding view measures from
        its parent and falls short by the height of whatever is above it.
      */}
      {/* Off while hidden: edge-to-edge Android reports a hide frame that leaves a gap behind. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" enabled={keyboardOpen}>
        <EngineProvider engine={engine}>
          <FileImportProvider adapter={fileImportAdapter}>
            <AppRoot
              host={host}
              paletteHistoryStorage={paletteHistoryStorage}
              safeAreaTopInset={insets.top}
              // The keyboard already covers the gesture area.
              safeAreaBottomInset={keyboardOpen ? 0 : insets.bottom}
              safeAreaLeftInset={insets.left}
              safeAreaRightInset={insets.right}
            />
          </FileImportProvider>
        </EngineProvider>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
