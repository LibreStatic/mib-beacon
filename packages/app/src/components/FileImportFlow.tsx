import { useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  findNodeHandle,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  FocusPressable,
  a11yState,
  Button,
  Card,
  Icon,
  IconButton,
  Label,
  Mono,
  Pill,
  SectionTitle,
  StatusPill,
  useSafeAreaBottomInset,
  useSafeAreaSidePadding,
  useSafeAreaTopInset,
  useTheme,
  readerGroup,
} from '@mibbeacon/ui';
import { useEngine, useEngineOwnership } from '../engine-context';
import { useAppStore } from '../store';
import { importReviewedFiles, presentFileImportReview, updateResolverSettings } from '../actions';
import {
  createInitialFileSelection,
  acquireWithVisibleFailure,
  dependencyResolverGate,
  focusFileImportReviewHeading,
  selectedExternalMissingImports,
  stageAcquiredFileImport,
  validateFileImportSelection,
  type AcquisitionResult,
} from '../file-import';
import { useFileImportAdapter } from '../file-import-context';
import { useTranslate } from '../i18n/context';

const keyForGroup = (modules: readonly string[]) => [...modules].sort().join('|');
const formatBytes = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)} KiB`
      : `${(bytes / 1024 ** 2).toFixed(1)} MiB`;

export function FileImportFlow({ busy }: { busy: boolean }) {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const adapter = useFileImportAdapter();
  const modules = useAppStore((state) => state.modules);
  const t = useTheme();
  const [message, setMessage] = useState<string | null>(null);
  const [staging, setStaging] = useState(false);

  const stage = async (result: AcquisitionResult) => {
    if (!ownsEngine()) return;
    if (result.status === 'cancelled') return;
    if (result.status === 'unsupported') {
      setMessage(result.message);
      return;
    }
    setStaging(true);
    setMessage(null);
    try {
      const next = await stageAcquiredFileImport(result, modules, (module) =>
        engine.mibs.replacementGroup(module),
      );
      if (!ownsEngine()) return;
      await presentFileImportReview(
        {
          review: next,
          selected: [...createInitialFileSelection(next)],
          replacements: [],
          handleId: null,
          visible: true,
        },
        undefined,
        ownsEngine,
      );
    } catch (error) {
      if (ownsEngine()) setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      if (ownsEngine()) setStaging(false);
    }
  };

  const dropProps = adapter.acquireDrop
    ? {
        onDragOver: (event: { preventDefault(): void }) => event.preventDefault(),
        onDrop: (event: {
          preventDefault(): void;
          dataTransfer?: DataTransfer;
          nativeEvent?: { dataTransfer?: DataTransfer };
        }) => {
          event.preventDefault();
          if (busy || staging) return;
          const transfer = event.dataTransfer ?? event.nativeEvent?.dataTransfer;
          if (transfer)
            void acquireWithVisibleFailure(
              () => adapter.acquireDrop!(transfer),
              translate('mibEditor.droppedFiles'),
            )
              .then((result) => {
                if (ownsEngine()) return stage(result);
              })
              .catch(() => undefined);
        },
      }
    : {};

  return (
    <View
      {...dropProps}
      style={[styles.dropZone, { borderColor: t.border, backgroundColor: t.surfaceAlt }]}
    >
      <Label size={12}>{translate('mibEditor.filesFoldersZip')}</Label>
      <Label tone="dim" size={12}>
        {translate('mibEditor.reviewLocally')}
      </Label>
      <View style={styles.actions}>
        <Button
          title={staging ? translate('mibEditor.reading') : translate('mibEditor.chooseFiles')}
          icon="file"
          small
          disabled={busy || staging}
          onPress={() =>
            void acquireWithVisibleFailure(adapter.acquireFiles, translate('mibEditor.filePicker'))
              .then((result) => {
                if (ownsEngine()) return stage(result);
              })
              .catch(() => undefined)
          }
        />
        <Button
          title={translate('mibEditor.chooseFolder')}
          icon="folder"
          small
          variant="ghost"
          disabled={busy || staging}
          onPress={() =>
            void acquireWithVisibleFailure(
              adapter.acquireDirectory,
              translate('mibEditor.folderPicker'),
            )
              .then((result) => {
                if (ownsEngine()) return stage(result);
              })
              .catch(() => undefined)
          }
        />
      </View>
      {adapter.acquireDrop ? (
        <Label tone="dim" size={12}>
          {translate('mibEditor.dropHere')}
        </Label>
      ) : null}
      {adapter.platform === 'ios' ? (
        <Label tone="dim" size={12}>
          {translate('mibEditor.iosHint')}
        </Label>
      ) : null}
      {message ? (
        <Label tone="warn" size={12}>
          {message}
        </Label>
      ) : null}
    </View>
  );
}

/** Mounted once at the app shell so OS associations can open review from any route. */
export function FileImportReviewModal() {
  const translate = useTranslate();
  const engine = useEngine();
  const ownsEngine = useEngineOwnership();
  const adapter = useFileImportAdapter();
  const draft = useAppStore((state) => state.fileImportDraft);
  const setDraft = useAppStore((state) => state.setFileImportDraft);
  const updateDraft = useAppStore((state) => state.updateFileImportDraft);
  const acceptDraft = useAppStore((state) => state.acceptFileImportDraft);
  const resolverSettings = useAppStore((state) => state.resolverSettings);
  const resolverError = useAppStore((state) => state.resolverError);
  const t = useTheme();
  const topInset = useSafeAreaTopInset();
  const sidePadding = useSafeAreaSidePadding(12);
  const bottomInset = useSafeAreaBottomInset();
  const [submitting, setSubmitting] = useState(false);
  const [enablingResolver, setEnablingResolver] = useState(false);
  const reviewHeading = useRef<View>(null);
  const review = draft?.review ?? null;
  const selected = useMemo(() => new Set(draft?.selected ?? []), [draft?.selected]);
  const replacements = useMemo(() => new Set(draft?.replacements ?? []), [draft?.replacements]);

  const validation = useMemo(
    () => (review ? validateFileImportSelection(review, selected, replacements) : null),
    [review, replacements, selected],
  );
  const selectedBytes = useMemo(
    () =>
      review?.files
        .filter((file) => selected.has(file.id))
        .reduce((sum, file) => sum + file.candidate.size, 0) ?? 0,
    [review, selected],
  );
  const selectedMissingImports = useMemo(
    () => (review ? selectedExternalMissingImports(review, selected) : []),
    [review, selected],
  );
  const resolverGate = dependencyResolverGate(selectedMissingImports.length, resolverSettings);

  const focusReviewHeading = () => {
    focusFileImportReviewHeading(
      Platform.OS,
      reviewHeading.current as unknown as { focus?: () => void } | null,
      () => {
        const handle = findNodeHandle(reviewHeading.current);
        if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle);
      },
    );
  };
  const toggleFile = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateDraft({ selected: [...next] });
  };
  const toggleReplacement = (group: string[]) => {
    const key = keyForGroup(group);
    const enabling = !replacements.has(key);
    const nextReplacements = new Set(replacements);
    if (enabling) nextReplacements.add(key);
    else nextReplacements.delete(key);
    const nextSelected = new Set(selected);
    for (const file of review?.files ?? []) {
      if (file.modules.some((module) => group.includes(module))) {
        if (enabling && !file.blocked) nextSelected.add(file.id);
        if (!enabling) nextSelected.delete(file.id);
      }
    }
    updateDraft({ replacements: [...nextReplacements], selected: [...nextSelected] });
  };
  const confirm = async () => {
    if (!review || !validation || validation.errors.length || resolverGate.blocked) return;
    setSubmitting(true);
    try {
      const handleId = await importReviewedFiles(
        engine,
        validation.files,
        validation.replaceModules,
        translate('mibEditor.sourcesImport', { count: validation.files.length }),
        ownsEngine,
      );
      if (ownsEngine() && handleId) acceptDraft(handleId);
    } finally {
      if (ownsEngine()) setSubmitting(false);
    }
  };
  const enableDependencyResolver = async () => {
    setEnablingResolver(true);
    try {
      await updateResolverSettings(engine, { enabled: true, autoResolveImports: true }, ownsEngine);
    } finally {
      if (ownsEngine()) setEnablingResolver(false);
    }
  };

  return (
    <Modal
      visible={Boolean(review && draft?.visible)}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onShow={focusReviewHeading}
      onRequestClose={() => !submitting && setDraft(null)}
    >
      <View
        style={[
          styles.backdrop,
          { paddingTop: 12 + topInset, paddingBottom: 12 + bottomInset },
          sidePadding,
        ]}
        accessibilityViewIsModal
        accessibilityLabel={translate('mibEditor.reviewImportTitle')}
      >
        <Card style={styles.sheet}>
          <View style={styles.heading}>
            <View
              ref={reviewHeading}
              tabIndex={-1}
              style={styles.headingText}
              {...readerGroup()}
              accessibilityRole="header"
              accessibilityLabel={translate('mibEditor.reviewImportTitle')}
            >
              <SectionTitle>{translate('mibEditor.reviewImport')}</SectionTitle>
              <Label tone="dim" size={12}>
                {translate('mibEditor.destination', {
                  name: adapter.destinationLabel ?? translate('mibEditor.connectedEngineLabel'),
                })}
              </Label>
            </View>
            <IconButton
              icon="close"
              label={translate('mibEditor.closeReview')}
              disabled={submitting}
              onPress={() => setDraft(null)}
            />
          </View>
          <Pill
            text={translate('mibEditor.candidateSummary', {
              candidates: review?.files.length ?? 0,
              selected: formatBytes(selectedBytes),
              total: formatBytes(review?.totalBytes ?? 0),
            })}
          />
          {!draft?.reopenMessage &&
          (adapter.platform === 'web' || adapter.platform === 'desktop') ? (
            <Label tone="warn" size={12}>
              {translate('mibEditor.notUploaded')}{' '}
              {adapter.destinationLabel ?? translate('mibEditor.connectedEngine')}.
            </Label>
          ) : null}
          {draft?.reopenMessage ? (
            <Label tone="warn" size={12}>
              {draft.reopenMessage}
            </Label>
          ) : null}
          <ScrollView
            style={styles.reviewScroll}
            contentContainerStyle={styles.reviewContent}
            keyboardShouldPersistTaps="handled"
          >
            {review?.duplicateDefinitions.map((duplicate) => (
              <View key={duplicate.module} style={[styles.notice, { borderColor: t.warn }]}>
                <Label tone="warn" size={12}>
                  {translate('mibEditor.chooseOneSource')} {duplicate.module}:{' '}
                  {duplicate.files
                    .map((id) => review.files.find((file) => file.id === id)?.path ?? id)
                    .join(', ')}
                </Label>
              </View>
            ))}
            {review?.files.map((file) => {
              const checked = selected.has(file.id);
              return (
                <View
                  key={file.id}
                  style={[
                    styles.fileCard,
                    { borderColor: file.blocked ? t.error : t.components.divider },
                  ]}
                >
                  <FocusPressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={translate('mibEditor.includeFile', { path: file.path })}
                    {...a11yState({ checked, disabled: file.blocked }, 'checkbox')}
                    disabled={file.blocked}
                    onPress={() => toggleFile(file.id)}
                    style={styles.fileHeader}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        {
                          borderColor: t.border,
                          backgroundColor: checked ? t.accent : 'transparent',
                        },
                      ]}
                    >
                      {checked ? <Icon name="check" size={14} color={t.accentText} /> : null}
                    </View>
                    <View style={styles.fileTitle}>
                      <Mono size={12} numberOfLines={2}>
                        {file.path}
                      </Mono>
                      {file.candidate.archive ? (
                        <Label tone="dim" size={12}>
                          {translate('mibEditor.fromModule', { name: file.candidate.archive })}
                        </Label>
                      ) : null}
                      <Label tone="dim" size={12}>
                        {formatBytes(file.candidate.size)}
                      </Label>
                    </View>
                    <StatusPill
                      tone={file.blocked ? 'danger' : checked ? 'success' : 'neutral'}
                      label={translate(
                        file.blocked
                          ? 'mibEditor.blocked'
                          : checked
                            ? 'mibEditor.included'
                            : 'mibEditor.skipped',
                      )}
                    />
                  </FocusPressable>
                  <Label size={12}>
                    {translate('mibEditor.fileModules', {
                      names: file.modules.join(', ') || translate('mibEditor.none'),
                    })}
                  </Label>
                  <Label tone="dim" size={12}>
                    {translate('mibEditor.fileImports', {
                      names:
                        file.imports
                          .map((item) => `${item.module} (${item.symbols.join(', ')})`)
                          .join(' · ') || translate('mibEditor.none'),
                    })}
                  </Label>
                  {file.warnings.map((warning) => (
                    <Label key={warning} tone="warn" size={12}>
                      {warning}
                    </Label>
                  ))}
                  {file.errors.map((error) => (
                    <Label key={error} tone="error" size={12}>
                      {error}
                    </Label>
                  ))}
                  {file.collisions
                    .filter((collision) => collision.kind === 'base')
                    .map((collision) => (
                      <Label key={`base-${collision.module}`} tone="error" size={12}>
                        {collision.module} {translate('mibEditor.baseModule')}
                      </Label>
                    ))}
                  {[
                    ...new Map(
                      file.collisions
                        .filter((collision) => collision.kind === 'loaded-user')
                        .map((collision) => {
                          const group = collision.replacementGroup ?? [collision.module];
                          return [keyForGroup(group), group] as const;
                        }),
                    ).entries(),
                  ].map(([key, group]) => (
                    <View key={key} style={styles.replaceRow}>
                      <Label tone="warn" size={12}>
                        {translate('mibEditor.alreadyLoaded', { name: group.join(', ') })}
                      </Label>
                      <Button
                        title={
                          replacements.has(key)
                            ? translate('mibEditor.keepExisting')
                            : translate('mibEditor.replace')
                        }
                        small
                        variant={replacements.has(key) ? 'danger' : 'ghost'}
                        onPress={() => toggleReplacement(group)}
                      />
                    </View>
                  ))}
                </View>
              );
            })}
            {selectedMissingImports.length ? (
              <View style={[styles.notice, { borderColor: t.components.divider }]}>
                <Label tone="dim" size={12}>
                  {translate('mibEditor.externalDeps')}
                </Label>
                {selectedMissingImports.map((dependency) => (
                  <Mono key={dependency.module} dim size={12}>
                    {dependency.module} · {dependency.symbols.join(', ')}
                  </Mono>
                ))}
                {resolverGate.message ? (
                  <View style={styles.resolverGate}>
                    <Label tone="warn" size={12}>
                      {resolverGate.message}
                    </Label>
                    {resolverSettings ? (
                      <Button
                        title={translate('mibEditor.enableResolver')}
                        small
                        loading={enablingResolver}
                        loadingTitle={translate('mibEditor.enabling')}
                        onPress={() => void enableDependencyResolver()}
                      />
                    ) : null}
                    {resolverError ? (
                      <Label tone="error" size={12}>
                        {resolverError}
                      </Label>
                    ) : null}
                  </View>
                ) : null}
              </View>
            ) : null}
            <Label tone="dim" size={12}>
              {translate('mibEditor.stubNotice')}
            </Label>
            {review?.rejections.map((rejection, index) => (
              <View
                key={`${rejection.path}-${index}`}
                style={[styles.rejection, { borderColor: t.error }]}
              >
                <Mono size={12}>{rejection.path}</Mono>
                <Label tone="error" size={12}>
                  {rejection.message}
                </Label>
              </View>
            ))}
            {validation?.errors.map((error) => (
              <Label key={error} tone="error" size={12}>
                {error}
              </Label>
            ))}
          </ScrollView>
          <View style={styles.footer}>
            <Button
              title={translate('mibEditor.importFiles', { count: validation?.files.length ?? 0 })}
              loading={submitting}
              loadingTitle={translate('mibEditor.startingDots')}
              disabled={Boolean(validation?.errors.length) || resolverGate.blocked}
              onPress={() => void confirm()}
            />
          </View>
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dropZone: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 8, padding: 12, gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5,9,16,0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 12,
  },
  sheet: {
    width: '100%',
    maxWidth: 720,
    maxHeight: 960,
    flex: 1,
    flexShrink: 1,
    minHeight: 0,
    paddingBottom: 12,
  },
  heading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  headingText: { flex: 1, gap: 3 },
  reviewScroll: { flex: 1, flexShrink: 1, minHeight: 0 },
  reviewContent: { gap: 8, paddingVertical: 4 },
  fileCard: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 4 },
  fileHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileTitle: { flex: 1, minWidth: 0 },
  checkbox: {
    width: 21,
    height: 21,
    borderWidth: 1,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: { borderWidth: 1, borderRadius: 8, padding: 8, gap: 3 },
  resolverGate: {
    alignItems: 'flex-start',
    gap: 6,
    paddingTop: 4,
  },
  rejection: { borderStartWidth: 2, paddingStart: 8, gap: 2 },
  replaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingTop: 4 },
});
