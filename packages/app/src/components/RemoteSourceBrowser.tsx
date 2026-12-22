import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { SourceConfig } from '@mibbeacon/core/client';
import {
  Button,
  Card,
  EmptyState,
  Label,
  Mono,
  Pill,
  SectionTitle,
  Text,
  useTheme,
} from '@mibbeacon/ui';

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
  initialSourceId?: string;
  initialPath?: string;
  title?: string;
  configureLabel?: string;
}

export const REMOTE_SOURCE_FILE_LIMITATION =
  'Files are listed for reference only. The resolver API can browse directories, but it cannot retrieve, copy, or directly import a selected remote file.';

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
    throw new Error('Remote path is not safe.');
  }

  const segments: string[] = [];
  for (const segment of decoded.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (!segments.length) throw new Error('Remote path escapes its configured root.');
      segments.pop();
      continue;
    }
    if (
      [...segment].some((character) => {
        const code = character.charCodeAt(0);
        return code < 32 || code === 127;
      })
    ) {
      throw new Error('Remote path is not safe.');
    }
    segments.push(segment);
  }
  return `/${segments.join('/')}`;
}

/** Resolves a directory-entry path without permitting entry-supplied `..` segments. */
export function resolveRemotePath(currentPath: string, targetPath: string): string {
  const target = decodePath(targetPath.trim()).replaceAll('\\', '/');
  if (!target || target.split('/').some((segment) => segment === '..')) {
    throw new Error('Remote navigation target is not safe.');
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
  initialSourceId,
  initialPath = '/',
  title = 'Remote MIB sources',
  configureLabel = 'Configure sources',
}: RemoteSourceBrowserProps) {
  const t = useTheme();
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

  const selectedSource = remoteSources.find((source) => source.id === sourceId) ?? null;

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
    const selected = remoteSources.find((source) => source.id === sourceId);
    if (!selected) {
      setState('idle');
      setEntries([]);
      return;
    }
    if (!onBrowse) {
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
      const result = await onBrowse(selected.id, currentPath, controller.signal);
      if (controller.signal.aborted || requestId !== requestRef.current) return;
      const returnedPath = normalizeRemotePath(result.currentPath ?? currentPath);
      if (!isWithinRoot(rootPath, returnedPath)) {
        throw new Error('The source returned a path outside its configured root.');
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
      setState(safeEntries.length ? 'loaded' : 'empty');
    } catch (caught) {
      if (controller.signal.aborted || requestId !== requestRef.current) return;
      setState('error');
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [currentPath, onBrowse, remoteSources, rootPath, sourceId]);

  useEffect(() => {
    void browse();
    return () => {
      abortRef.current?.abort();
    };
  }, [browse, reloadToken]);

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
        throw new Error('Remote navigation target escapes its configured root.');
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
      <Card>
        <View accessibilityLiveRegion="polite" style={styles.gate}>
          <SectionTitle>{title}</SectionTitle>
          <Label>No enabled WebDAV, SSH, SFTP, SCP, or FTP source is configured yet.</Label>
          <Button title={configureLabel} small onPress={onConfigureSources} />
        </View>
      </Card>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <SectionTitle>{title}</SectionTitle>
          <Label tone="dim" size={11}>
            Browse configured sources without leaving this workspace.
          </Label>
          <Label tone="dim" size={11}>
            {REMOTE_SOURCE_FILE_LIMITATION}
          </Label>
        </View>
        {selectedSource && onBrowse ? (
          <Button
            title="Refresh"
            small
            loading={state === 'loading'}
            loadingTitle="Loading…"
            onPress={() => setReloadToken((value) => value + 1)}
          />
        ) : null}
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Remote source selector">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sourceSelector}
        >
          {remoteSources.map((source) => {
            const selected = source.id === selectedSource?.id;
            return (
              <Pressable
                key={source.id}
                accessibilityRole="radio"
                accessibilityLabel={`${source.name}, ${remoteSourceKindLabel(source.kind)}`}
                accessibilityState={{ checked: selected }}
                onPress={() => selectSource(source.id)}
                style={({ pressed }) => [
                  styles.sourceChoice,
                  {
                    backgroundColor: selected || pressed ? t.accentSoft : t.surface,
                    borderColor: selected ? t.accent : t.border,
                  },
                ]}
              >
                <Text style={{ color: selected ? t.accent : t.text, fontWeight: '700' }}>
                  {source.name}
                </Text>
                <Pill
                  text={remoteSourceKindLabel(source.kind)}
                  color={selected ? t.accent : undefined}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {!onBrowse ? (
        <Card>
          <View accessibilityLiveRegion="polite" style={styles.gate}>
            <SectionTitle>Browsing is not available yet</SectionTitle>
            <Label>
              The configured source list is available, but this host has no resolver browse API.
            </Label>
            <Button title={configureLabel} small onPress={onConfigureSources} />
          </View>
        </Card>
      ) : (
        <View style={styles.browser}>
          <View style={styles.pathBar}>
            <View style={styles.pathCopy}>
              <Label tone="dim" size={10}>
                Path
              </Label>
              <Mono numberOfLines={1}>{currentPath}</Mono>
            </View>
            <Button
              title="Up"
              small
              variant="ghost"
              disabled={currentPath === rootPath}
              onPress={() => {
                setCurrentPath(parentRemotePath(currentPath, rootPath));
                setError(null);
              }}
            />
          </View>

          {state === 'loading' ? (
            <View accessibilityLiveRegion="polite" style={styles.status}>
              <Label tone="dim">Loading directory…</Label>
            </View>
          ) : null}
          {state === 'error' ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              style={styles.status}
            >
              <Label tone="error">{error ?? 'Unable to browse this source.'}</Label>
              <Button
                title="Try again"
                small
                variant="ghost"
                onPress={() => setReloadToken((value) => value + 1)}
              />
            </View>
          ) : null}
          {state === 'unavailable' ? (
            <View accessibilityLiveRegion="polite" style={styles.gate}>
              <SectionTitle>Backend action required</SectionTitle>
              <Label>
                Browsing needs a resolver API implementation for the selected source type.
              </Label>
              <Button title={configureLabel} small onPress={onConfigureSources} />
            </View>
          ) : null}
          {state === 'empty' ? (
            <EmptyState
              title="This directory is empty"
              hint="Try another configured source or path."
            />
          ) : null}
          {state === 'loaded' ? (
            <ScrollView
              style={styles.entries}
              contentContainerStyle={styles.entriesContent}
              accessibilityLabel="Remote source entries"
            >
              {entries.map((entry) => {
                const size = formatSize(entry.size);
                const modified = formatModifiedAt(entry.modifiedAt);
                const detail = [entry.kind, size, modified].filter(Boolean).join(' · ');
                return entry.kind === 'directory' ? (
                  <Pressable
                    key={`${entry.kind}:${entry.path}`}
                    accessibilityRole="button"
                    accessibilityLabel={`Open directory ${entry.name}`}
                    onPress={() => navigate(entry)}
                    style={({ pressed }) => [
                      styles.entry,
                      {
                        borderColor: t.border,
                        backgroundColor: pressed ? t.accentSoft : t.surface,
                      },
                    ]}
                  >
                    <Text style={styles.entryGlyph}>▸</Text>
                    <View style={styles.entryCopy}>
                      <Text style={{ color: t.text, fontWeight: '700' }}>{entry.name}</Text>
                      <Label tone="dim" size={10}>
                        {detail}
                      </Label>
                    </View>
                  </Pressable>
                ) : (
                  <View
                    key={`${entry.kind}:${entry.path}`}
                    accessible
                    accessibilityLabel={`Remote file ${entry.name}. ${REMOTE_SOURCE_FILE_LIMITATION}`}
                    style={[
                      styles.entry,
                      {
                        borderColor: t.border,
                        backgroundColor: t.surface,
                      },
                    ]}
                  >
                    <Text style={styles.entryGlyph}>•</Text>
                    <View style={styles.entryCopy}>
                      <Text style={{ color: t.text, fontWeight: '700' }}>{entry.name}</Text>
                      <Label tone="dim" size={10}>
                        Reference only · {detail}
                      </Label>
                    </View>
                  </View>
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
  container: { minWidth: 0, minHeight: 0, flex: 1, gap: 10 },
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
  browser: { minWidth: 0, minHeight: 0, flex: 1, gap: 8 },
  pathBar: {
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderWidth: 1,
    borderRadius: 9,
  },
  pathCopy: { flex: 1, minWidth: 0, gap: 2 },
  status: { gap: 8, padding: 10, alignItems: 'flex-start' },
  gate: { gap: 8, alignItems: 'flex-start' },
  entries: { minHeight: 0, flex: 1 },
  entriesContent: { gap: 6, paddingBottom: 16 },
  entry: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 8,
  },
  entryGlyph: { width: 18, textAlign: 'center', fontSize: 16 },
  entryCopy: { flex: 1, minWidth: 0, gap: 2 },
});
