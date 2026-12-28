import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { SourceConfig } from '@mibbeacon/core/client';
import {
  FocusPressable,
  a11yState,
  Button,
  EmptyState,
  Label,
  Mono,
  Pill,
  SectionTitle,
  Text,
  useTheme,
  Icon,
  rovingProps,
} from '@mibbeacon/ui';
import { useTranslate } from '../i18n/context';
import { usePublishedCommands } from '../use-published-commands';
import { translateNow } from '../i18n/runtime';

/**
 * Renderer-safe source data. The `kind` string intentionally remains open so
 * this component can display future SSH/SFTP/SCP source contracts without
 * pretending that the current engine already implements them.
 */
export type RemoteSourceBrowserSource = Pick<SourceConfig, 'id' | 'name' | 'enabled'> & {
  kind: string;
};

export interface RemoteSourceBrowserEntry {
  name: string;
  path: string;
  kind: 'directory' | 'file';
  size?: number;
  modifiedAt?: number;
}

export interface RemoteSourceBrowseResult {
  entries: readonly RemoteSourceBrowserEntry[];
  /** The authoritative path returned by the backend, when it canonicalizes paths. */
  currentPath?: string;
  /** The server holds more entries than one listing returns. */
  truncated?: boolean;
}

export type RemoteSourceBrowse = (
  sourceId: string,
  path: string,
  signal: AbortSignal,
) => Promise<RemoteSourceBrowseResult>;

export interface RemoteSourceBrowserProps {
  /** Configured sources from the existing resolver contract. */
  sources: readonly RemoteSourceBrowserSource[];
  /** Optional only because the component must render an explicit backend gate when absent. */
  onBrowse?: RemoteSourceBrowse;
  /** Required so a missing source or backend capability always has an in-context action. */
  onConfigureSources: () => void;
  /** Retrieve one listed file and hand it to the MIB import pipeline. */
  onImportFile?: (sourceId: string, path: string, signal: AbortSignal) => Promise<void>;
  /** Resolves to `shared` when the host opened its share sheet instead of copying. */
  onCopyPath?: (path: string) => Promise<'copied' | 'shared'>;
  /** Publishes the current selection and its commands, for the Command Palette. */
  onCommandsChange?: (commands: RemoteSourceBrowserCommands | null) => void;
  initialSourceId?: string;
  initialPath?: string;
  title?: string;
  configureLabel?: string;
}

export interface RemoteSourceBrowserCommands {
  sourceId: string;
  sourceName: string;
  refresh: () => void;
  /** Absent until a file is selected. */
  copyPath?: () => void;
  importSelected?: () => void;
}

export const REMOTE_SOURCE_KINDS = ['webdav', 'ssh', 'sftp', 'scp', 'ftp'] as const;

const remoteSourceKindSet = new Set<string>(REMOTE_SOURCE_KINDS);

export function isRemoteSourceKind(kind: string): boolean {
  return remoteSourceKindSet.has(kind.trim().toLowerCase());
}

export function remoteSourceKindLabel(kind: string): string {
  switch (kind.trim().toLowerCase()) {
    case 'webdav':
      return 'WebDAV';
    case 'sftp':
      return 'SFTP';
    case 'scp':
      return 'SCP';
    case 'ssh':
      return 'SSH';
    case 'ftp':
      return 'FTP';
    default:
      return kind;
  }
}

function decodePath(path: string): string {
  let decoded = path;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const next = decodeURIComponent(decoded);
    if (next === decoded) return next;
    decoded = next;
  }
  return decoded;
}

/** Canonicalizes a path while rejecting URLs, NULs, and traversal above `/`. */
export function normalizeRemotePath(path: string): string {
  const decoded = decodePath(path.trim()).replaceAll('\\', '/');
  if (
    !decoded ||
    decoded.includes('\0') ||
    /^[a-z][a-z\d+.-]*:\/\//i.test(decoded) ||
    decoded.startsWith('//')
  ) {
    throw new Error(translateNow('sourcesUi.unsafePath'));
  }

  const segments: string[] = [];
  for (const segment of decoded.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (!segments.length) throw new Error(translateNow('sourcesUi.pathEscapes'));
      segments.pop();
      continue;
    }
    if (
      [...segment].some((character) => {
        const code = character.charCodeAt(0);
        return code < 32 || code === 127;
      })
    ) {
      throw new Error(translateNow('sourcesUi.unsafePath'));
    }
    segments.push(segment);
  }
  return `/${segments.join('/')}`;
}

/** Resolves a directory-entry path without permitting entry-supplied `..` segments. */
export function resolveRemotePath(currentPath: string, targetPath: string): string {
  const target = decodePath(targetPath.trim()).replaceAll('\\', '/');
  if (!target || target.split('/').some((segment) => segment === '..')) {
    throw new Error(translateNow('sourcesUi.unsafeTarget'));
  }
  return normalizeRemotePath(target.startsWith('/') ? target : `${currentPath}/${target}`);
}

function isWithinRoot(rootPath: string, path: string): boolean {
  return rootPath === '/' || path === rootPath || path.startsWith(`${rootPath}/`);
}

function parentRemotePath(path: string, rootPath: string): string {
  if (path === rootPath || path === '/') return rootPath;
  const parent = normalizeRemotePath(path.slice(0, path.lastIndexOf('/')) || '/');
  return isWithinRoot(rootPath, parent) ? parent : rootPath;
}

function formatSize(size: number | undefined): string | null {
  if (size === undefined || !Number.isFinite(size) || size < 0) return null;
  if (size < 1_024) return `${Math.round(size)} B`;
  if (size < 1_024 * 1_024) return `${(size / 1_024).toFixed(1)} KB`;
  return `${(size / (1_024 * 1_024)).toFixed(1)} MB`;
}

function formatModifiedAt(value: number | undefined): string | null {
  if (value === undefined || !Number.isFinite(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date.toLocaleDateString();
}

type BrowseState = 'idle' | 'loading' | 'loaded' | 'empty' | 'error' | 'unavailable';

/**
 * Cross-platform, local-state remote source browser. It deliberately accepts
 * the browse seam as a prop: until the engine exposes one, users get a clear
 * actionable gate rather than a blank pane or a fabricated request.
 */
export function RemoteSourceBrowser({
  sources,
  onBrowse,
  onConfigureSources,
  onImportFile,
  onCopyPath,
  onCommandsChange,
  initialSourceId,
  initialPath = '/',
  title = translateNow('sourcesUi.remoteTitle'),
  configureLabel = translateNow('sourcesUi.configureSources'),
}: RemoteSourceBrowserProps) {
  const tr = useTranslate();
  const t = useTheme();
  const translate = useTranslate();
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [retrieving, setRetrieving] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const importAbortRef = useRef<AbortController | null>(null);
  const rootPath = useMemo(() => {
    try {
      return normalizeRemotePath(initialPath);
    } catch {
      return '/';
    }
  }, [initialPath]);
  const remoteSources = useMemo(
    () => sources.filter((source) => source.enabled && isRemoteSourceKind(source.kind)),
    [sources],
  );
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [currentPath, setCurrentPath] = useState(rootPath);
  const [entries, setEntries] = useState<RemoteSourceBrowserEntry[]>([]);
  const [state, setState] = useState<BrowseState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  // Every listing refreshes the sources it came from, and parents pass new arrays and functions on
  // each render. Only a change of the source's own configuration or of the path may list again.
  const browseRef = useRef(onBrowse);
  browseRef.current = onBrowse;
  const canBrowse = Boolean(onBrowse);

  const selectedSource = remoteSources.find((source) => source.id === sourceId) ?? null;
  const selectedId = selectedSource?.id;
  const sourceRevision = JSON.stringify(selectedSource, (key, value) =>
    key === 'stats' ? undefined : (value as unknown),
  );

  useEffect(() => {
    const preferred =
      initialSourceId && remoteSources.some((source) => source.id === initialSourceId)
        ? initialSourceId
        : null;
    if (!sourceId || !remoteSources.some((source) => source.id === sourceId)) {
      setSourceId(preferred ?? remoteSources[0]?.id ?? null);
      setCurrentPath(rootPath);
    }
  }, [initialSourceId, remoteSources, rootPath, sourceId]);

  const browse = useCallback(async () => {
    const list = browseRef.current;
    if (!selectedId) {
      setState('idle');
      setEntries([]);
      return;
    }
    if (!canBrowse || !list) {
      setState('unavailable');
      setEntries([]);
      return;
    }

    const requestId = ++requestRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState('loading');
    setError(null);
    try {
      const result = await list(selectedId, currentPath, controller.signal);
      if (controller.signal.aborted || requestId !== requestRef.current) return;
      const returnedPath = normalizeRemotePath(result.currentPath ?? currentPath);
      if (!isWithinRoot(rootPath, returnedPath)) {
        throw new Error(tr('sourcesUi.outsideRoot'));
      }
      const safeEntries = result.entries.flatMap((entry) => {
        try {
          if (!entry.name.trim() || !['directory', 'file'].includes(entry.kind)) return [];
          const safePath = resolveRemotePath(returnedPath, entry.path);
          if (!isWithinRoot(rootPath, safePath)) return [];
          return [{ ...entry, path: safePath }];
        } catch {
          return [];
        }
      });
      setCurrentPath(returnedPath);
      setEntries(safeEntries);
      setTruncated(Boolean(result.truncated));
      setState(safeEntries.length ? 'loaded' : 'empty');
    } catch (caught) {
      if (controller.signal.aborted || requestId !== requestRef.current) return;
      setState('error');
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [canBrowse, currentPath, rootPath, selectedId, tr]);

  useEffect(() => {
    void browse();
    return () => {
      abortRef.current?.abort();
    };
  }, [browse, reloadToken, sourceRevision]);

  // A selection belongs to one listing of one source.
  const selectedFile =
    state === 'loaded'
      ? (entries.find((entry) => entry.kind === 'file' && entry.path === selectedPath) ?? null)
      : null;
  const selectedFilePath = selectedFile?.path;
  useEffect(() => () => importAbortRef.current?.abort(), []);
  useEffect(() => setNotice(null), [currentPath, sourceId]);

  const importSelected = useCallback(async () => {
    if (!onImportFile || !sourceId || !selectedFilePath) return;
    const controller = new AbortController();
    importAbortRef.current = controller;
    setRetrieving(true);
    setNotice(null);
    try {
      await onImportFile(sourceId, selectedFilePath, controller.signal);
      setNotice({ tone: 'ok', text: translate('resolverUi.importStarted') });
    } catch (caught) {
      if (!controller.signal.aborted)
        setNotice({
          tone: 'error',
          text: caught instanceof Error ? caught.message : String(caught),
        });
    } finally {
      setRetrieving(false);
    }
  }, [onImportFile, selectedFilePath, sourceId, translate]);

  const copyPath = useCallback(async () => {
    if (!onCopyPath || !selectedFilePath) return;
    try {
      const outcome = await onCopyPath(selectedFilePath);
      // The share sheet shows its own result; only an earlier error has to go.
      setNotice(
        outcome === 'copied' ? { tone: 'ok', text: translate('resolverUi.pathCopied') } : null,
      );
    } catch {
      setNotice({ tone: 'error', text: translate('resolverUi.copyUnavailable') });
    }
  }, [onCopyPath, selectedFilePath, translate]);

  const sourceName = selectedSource?.name;
  usePublishedCommands<RemoteSourceBrowserCommands>(
    sourceName && sourceId
      ? {
          sourceId,
          sourceName,
          refresh: () => setReloadToken((value) => value + 1),
          copyPath: selectedFilePath && onCopyPath ? () => void copyPath() : undefined,
          importSelected:
            selectedFilePath && onImportFile && !retrieving
              ? () => void importSelected()
              : undefined,
        }
      : null,
    onCommandsChange,
  );

  const selectSource = (nextSourceId: string) => {
    if (nextSourceId === sourceId) return;
    setSourceId(nextSourceId);
    setCurrentPath(rootPath);
    setEntries([]);
    setError(null);
  };

  const navigate = (entry: RemoteSourceBrowserEntry) => {
    try {
      const nextPath = resolveRemotePath(currentPath, entry.path);
      if (!isWithinRoot(rootPath, nextPath)) {
        throw new Error(tr('sourcesUi.targetEscapes'));
      }
      setCurrentPath(nextPath);
      setError(null);
    } catch (caught) {
      setState('error');
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  if (!remoteSources.length) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.gate}>
        <SectionTitle>{title}</SectionTitle>
        <Label>{tr('sourcesUi.noRemoteSource')}</Label>
        <Button title={configureLabel} small variant="ghost" onPress={onConfigureSources} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <SectionTitle>{title}</SectionTitle>
          <Label tone="dim" size={11}>
            {tr('sourcesUi.browseIntro')}
          </Label>
          <Label tone="dim" size={11}>
            {translate('resolverUi.browseHelp')}
          </Label>
        </View>
        {selectedSource && onBrowse ? (
          <Button
            title={tr('sourcesUi.refresh')}
            small
            loading={state === 'loading'}
            loadingTitle={tr('sourcesUi.loading')}
            onPress={() => setReloadToken((value) => value + 1)}
          />
        ) : null}
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel={tr('sourcesUi.sourceSelector')}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sourceSelector}
        >
          {remoteSources.map((source) => {
            const selected = source.id === selectedSource?.id;
            return (
              <FocusPressable
                focusColor={selected ? t.components.selected.focusInner : undefined}
                key={source.id}
                accessibilityRole="radio"
                {...rovingProps(selected || (!selectedSource && source === remoteSources[0]))}
                accessibilityLabel={`${source.name}, ${remoteSourceKindLabel(source.kind)}`}
                {...a11yState({ checked: selected }, 'radio')}
                onPress={() => selectSource(source.id)}
                style={({ pressed }) => [
                  styles.sourceChoice,
                  {
                    backgroundColor: selected
                      ? t.components.selected.background
                      : pressed
                        ? t.components.hover.background
                        : t.surface,
                    borderColor: selected ? t.components.selected.border : t.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? t.components.selected.foreground : t.text,
                    fontWeight: '700',
                  }}
                >
                  {source.name}
                </Text>
                <Pill text={remoteSourceKindLabel(source.kind)} />
              </FocusPressable>
            );
          })}
        </ScrollView>
      </View>

      {!onBrowse ? (
        <View accessibilityLiveRegion="polite" style={styles.gate}>
          <SectionTitle>{tr('sourcesUi.browseUnavailable')}</SectionTitle>
          <Label>{tr('sourcesUi.browseUnavailableNote')}</Label>
          <Button title={configureLabel} small variant="ghost" onPress={onConfigureSources} />
        </View>
      ) : (
        <View style={styles.browser}>
          <View style={[styles.pathBar, { borderColor: t.components.divider }]}>
            <View style={styles.pathCopy}>
              <Label tone="dim" size={10}>
                {tr('sourcesUi.path')}
              </Label>
              <Mono numberOfLines={1}>{currentPath}</Mono>
            </View>
            <Button
              title={tr('sourcesUi.up')}
              small
              variant="ghost"
              disabled={currentPath === rootPath}
              onPress={() => {
                setCurrentPath(parentRemotePath(currentPath, rootPath));
                setError(null);
              }}
            />
          </View>

          {state === 'loaded' && truncated ? (
            <Label tone="warn" size={11}>
              {translate('resolverUi.truncated', { count: String(entries.length) })}
            </Label>
          ) : null}
          {selectedFile ? (
            <View accessibilityLiveRegion="polite" style={styles.selection}>
              <Label size={11}>
                {translate('resolverUi.selectedFile', { name: selectedFile.name })}
              </Label>
              <View style={styles.selectionActions}>
                {onImportFile ? (
                  <Button
                    title={translate('resolverUi.importSelected')}
                    small
                    loading={retrieving}
                    loadingTitle={translate('resolverUi.retrieving')}
                    onPress={() => void importSelected()}
                  />
                ) : null}
                {onCopyPath ? (
                  <Button
                    title={translate('resolverUi.copyPath')}
                    small
                    variant="ghost"
                    onPress={() => void copyPath()}
                  />
                ) : null}
              </View>
            </View>
          ) : null}
          {notice ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Label tone={notice.tone} size={11}>
                {notice.text}
              </Label>
            </View>
          ) : null}

          {state === 'loading' ? (
            <View accessibilityLiveRegion="polite" style={styles.status}>
              <Label tone="dim">{tr('sourcesUi.loadingDir')}</Label>
            </View>
          ) : null}
          {state === 'error' ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              style={styles.status}
            >
              <Label tone="error">{error ?? tr('sourcesUi.cannotBrowse')}</Label>
              <Button
                title={tr('sourcesUi.tryAgain')}
                small
                variant="ghost"
                onPress={() => setReloadToken((value) => value + 1)}
              />
            </View>
          ) : null}
          {state === 'unavailable' ? (
            <View accessibilityLiveRegion="polite" style={styles.gate}>
              <SectionTitle>{tr('sourcesUi.backendAction')}</SectionTitle>
              <Label>{tr('sourcesUi.backendNote')}</Label>
              <Button title={configureLabel} small onPress={onConfigureSources} />
            </View>
          ) : null}
          {state === 'empty' ? (
            <EmptyState title={tr('sourcesUi.emptyDir')} hint={tr('sourcesUi.emptyDirHint')} />
          ) : null}
          {state === 'loaded' ? (
            <ScrollView
              style={styles.entries}
              contentContainerStyle={styles.entriesContent}
              accessibilityRole="radiogroup"
              accessibilityLabel={tr('sourcesUi.entries')}
            >
              {entries.map((entry) => {
                const size = formatSize(entry.size);
                const modified = formatModifiedAt(entry.modifiedAt);
                const detail = [entry.kind, size, modified].filter(Boolean).join(' · ');
                return entry.kind === 'directory' ? (
                  <FocusPressable
                    key={`${entry.kind}:${entry.path}`}
                    accessibilityRole="button"
                    accessibilityLabel={tr('sourcesUi.openDir', { name: entry.name })}
                    onPress={() => navigate(entry)}
                    style={({ pressed }) => [
                      styles.entry,
                      {
                        borderBottomColor: t.components.divider,
                        borderStartColor: 'transparent',
                        backgroundColor: pressed ? t.components.hover.background : 'transparent',
                      },
                    ]}
                  >
                    <Icon name="folder" color={t.textDim} />
                    <View style={styles.entryCopy}>
                      <Text style={{ color: t.text, fontWeight: '700' }}>{entry.name}</Text>
                      <Label tone="dim" size={10}>
                        {detail}
                      </Label>
                    </View>
                  </FocusPressable>
                ) : (
                  <FocusPressable
                    focusColor={
                      entry.path === selectedPath ? t.components.selected.focusInner : undefined
                    }
                    key={`${entry.kind}:${entry.path}`}
                    accessibilityRole="radio"
                    {...rovingProps(entry.path === selectedPath || !selectedPath)}
                    accessibilityLabel={entry.name}
                    {...a11yState({ checked: entry.path === selectedPath }, 'radio')}
                    onPress={() => {
                      setSelectedPath(entry.path);
                      setNotice(null);
                    }}
                    style={({ pressed }) => [
                      styles.entry,
                      {
                        borderBottomColor: t.components.divider,
                        borderStartColor:
                          entry.path === selectedPath
                            ? t.components.selected.border
                            : 'transparent',
                        backgroundColor:
                          entry.path === selectedPath
                            ? t.components.selected.background
                            : pressed
                              ? t.components.hover.background
                              : 'transparent',
                      },
                    ]}
                  >
                    <Icon name="file" color={t.textDim} />
                    <View style={styles.entryCopy}>
                      <Text style={{ color: t.text, fontWeight: '700' }}>{entry.name}</Text>
                      <Label tone="dim" size={10}>
                        {detail}
                      </Label>
                    </View>
                  </FocusPressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { minWidth: 0, minHeight: 0, flex: 1, flexShrink: 1, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' },
  headerCopy: { flex: 1, minWidth: 180, gap: 3 },
  sourceSelector: { gap: 8, paddingVertical: 2, paddingHorizontal: 2 },
  sourceChoice: {
    minHeight: 46,
    minWidth: 150,
    maxWidth: 260,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 9,
  },
  browser: { minWidth: 0, minHeight: 0, flex: 1, flexShrink: 1, gap: 8 },
  pathBar: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderWidth: 1,
    borderRadius: 8,
  },
  pathCopy: { flex: 1, minWidth: 0, gap: 2 },
  selection: { gap: 6 },
  selectionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  status: { gap: 8, padding: 10, alignItems: 'flex-start' },
  gate: { gap: 8, alignItems: 'flex-start' },
  entries: { minHeight: 0, flex: 1 },
  entriesContent: { paddingBottom: 16 },
  entry: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderStartWidth: 3,
  },
  entryCopy: { flex: 1, minWidth: 0, gap: 2 },
});
