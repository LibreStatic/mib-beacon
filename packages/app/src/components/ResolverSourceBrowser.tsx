import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import type {
  ResolverSourceBrowseResult,
  ResolverSourceFileResult,
  SourceConfig,
} from '@mibbeacon/core/client';
import { importPastedText, testResolverSource } from '../actions';
import { useEngine, useEngineOwnership } from '../engine-context';
import { copyResultText } from '../query-result-actions';
import { followResolverOperation } from '../resolver-operation';
import { useResolverUiCommands } from '../resolver-ui-commands';
import { useHostConsent } from './HostConsentPrompt';
import {
  RemoteSourceBrowser,
  type RemoteSourceBrowserCommands,
  type RemoteSourceBrowseResult,
} from './RemoteSourceBrowser';

/** The remote source browser wired to the engine: consent, listing, retrieval, and import. */
export function ResolverSourceBrowser({
  sources,
  testModule,
  onConfigureSources,
}: {
  sources: readonly SourceConfig[];
  testModule: string;
  onConfigureSources: () => void;
}) {
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const publish = useResolverUiCommands((state) => state.publish);
  const { confirmHosts, prompt } = useHostConsent();

  const browse = useCallback(
    async (
      sourceId: string,
      path: string,
      signal: AbortSignal,
    ): Promise<RemoteSourceBrowseResult> => {
      const { handleId } = await engine.resolver.sources.browse(sourceId, path);
      const result = await followResolverOperation<ResolverSourceBrowseResult>(
        engine,
        handleId,
        'source-browse',
        { signal, confirmHosts },
      );
      return { entries: result.entries, currentPath: result.path, truncated: result.truncated };
    },
    [confirmHosts, engine],
  );

  const importFile = useCallback(
    async (sourceId: string, path: string, signal: AbortSignal) => {
      const { handleId } = await engine.resolver.sources.readFile(sourceId, path);
      const file = await followResolverOperation<ResolverSourceFileResult>(
        engine,
        handleId,
        'source-file',
        { signal, confirmHosts },
      );
      await importPastedText(engine, file.name, file.fileText, ownsEngine);
    },
    [confirmHosts, engine, ownsEngine],
  );

  const publishCommands = useCallback(
    (commands: RemoteSourceBrowserCommands | null) =>
      publish(
        'browser',
        commands && {
          ...commands,
          test: testModule.trim()
            ? () => void testResolverSource(engine, commands.sourceId, testModule, ownsEngine)
            : undefined,
        },
      ),
    [engine, ownsEngine, publish, testModule],
  );

  return (
    <View style={styles.container}>
      {prompt}
      <RemoteSourceBrowser
        sources={sources}
        onBrowse={browse}
        onImportFile={importFile}
        onCopyPath={copyResultText}
        onCommandsChange={publishCommands}
        onConfigureSources={onConfigureSources}
      />
    </View>
  );
}

const styles = StyleSheet.create({ container: { gap: 8, minWidth: 0 } });
