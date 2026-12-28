import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, ScrollView, Share, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Label,
  ListRow,
  Mono,
  PageHeader,
  SectionTitle,
  Select,
  StatusPill,
  Text,
  useTheme,
  directionalGlyph,
} from '@mibbeacon/ui';
import type {
  MibWorkspaceDocument,
  MibWorkspaceGetResult,
  MibWorkspacePreviewResult,
  MibWorkspaceRevision,
} from '@mibbeacon/core/client';
import { useTranslate, type Translate } from '../i18n/context';
import { activeLocale, translateNow } from '../i18n/runtime';
import type { MessageKey } from '../i18n/types';
import { useEngine } from '../engine-context';
import { useFileImportAdapter } from '../file-import-context';
import { decodeMibBytes } from '../file-import';
import { useAppStore } from '../store';
import {
  canEditNatively,
  MibEditorModel,
  editorSnapshotFromWorkspace,
  isUncertainSaveError,
  mibEditorStateTone,
  utf8ByteLength,
  type MibEditorSnapshot,
} from '../mib-workspace/editor-types';
import { MibSourceEditor, type MibSourceEditorDiagnostic } from '../components/MibSourceEditor';
import { useResponsiveLayout } from '../responsive-context';
import { keyboardAction } from '../keyboard-action-catalog';
import {
  useRegisteredActionDispatcher,
  useRegisteredCatalogActions,
} from '../action-registry-react';

const EMPTY_SOURCE = '';
const PILL_TONES = { accent: 'info', error: 'danger', ok: 'success', warn: 'warning' } as const;
const DIFF_ROW_LIMIT = 80;
const DIFF_VALUE_LIMIT = 160;
const DIFF_KIND_KEYS = {
  added: 'mibWorkspaceUi.kindAdded',
  removed: 'mibWorkspaceUi.kindRemoved',
  changed: 'mibWorkspaceUi.kindChanged',
  unchanged: 'mibWorkspaceUi.kindChanged',
} as const satisfies Record<string, MessageKey>;

function diffValue(value: unknown): string {
  if (value === undefined) return '∅';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > DIFF_VALUE_LIMIT ? `${text.slice(0, DIFF_VALUE_LIMIT)}…` : text;
}

type PreviewBinding = {
  documentId: string;
  revision: number;
  text: string;
};

/** Last saves of documents that were left, so that opening one again waits for its text. */
const closingDocuments = new Map<string, Promise<void>>();

function closeDocument(documentId: string, model: MibEditorModel): void {
  const closing = model.close().then((saved) => {
    if (closingDocuments.get(documentId) === closing) closingDocuments.delete(documentId);
    if (!saved)
      useAppStore
        .getState()
        .pushToast({ tone: 'error', message: translateNow('mibEditor.lastEditNotSaved') });
  });
  closingDocuments.set(documentId, closing);
}

export function MibWorkspaceScreen({ onClose }: { onClose?: () => void }) {
  const engine = useEngine();
  const fileImport = useFileImportAdapter();
  const theme = useTheme();
  const t = useTranslate();
  const { mode } = useResponsiveLayout();
  const loadedModules = useAppStore((state) => state.modules);
  const mibWorkspacePreferences = useAppStore((state) => state.mibWorkspacePreferences);
  const [documents, setDocuments] = useState<MibWorkspaceDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [record, setRecord] = useState<MibWorkspaceGetResult | null>(null);
  const [history, setHistory] = useState<MibWorkspaceRevision[]>([]);
  const [snapshot, setSnapshot] = useState<MibEditorSnapshot | null>(null);
  const [preview, setPreview] = useState<MibWorkspacePreviewResult | null>(null);
  const [previewBinding, setPreviewBinding] = useState<PreviewBinding | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploadText, setUploadText] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  /** An activation whose response was lost; nothing else is offered until it is reconciled. */
  const [pendingActivation, setPendingActivation] = useState<{
    documentId: string;
    revision: number;
  } | null>(null);
  const [searchRequest, setSearchRequest] = useState(0);
  const modelRef = useRef<MibEditorModel | null>(null);
  const loadSequence = useRef(0);
  const viewGeneration = useRef(0);
  const previewSequence = useRef(0);
  const operationSequence = useRef(0);

  const refreshDocuments = useCallback(async () => {
    const next = await engine.mibs.workspace.list();
    setDocuments(next);
    setSelectedId((current) =>
      current && next.some((document) => document.id === current) ? current : (next[0]?.id ?? null),
    );
    return next;
  }, [engine]);

  useEffect(() => {
    let active = true;
    void refreshDocuments().catch((cause) => {
      if (active) setMessage(errorMessage(cause));
    });
    return () => {
      active = false;
    };
  }, [refreshDocuments]);

  const createModel = useCallback(
    (
      documentId: string,
      next: MibWorkspaceGetResult & { draft: MibWorkspaceRevision },
      nextHistory: MibWorkspaceRevision[],
      generation: number,
    ) => {
      const confirmed = next.document.confirmedRevision
        ? (nextHistory.find((revision) => revision.revision === next.document.confirmedRevision) ??
          null)
        : null;
      const isCurrent = () => generation === viewGeneration.current;
      const model = new MibEditorModel(
        editorSnapshotFromWorkspace(next.document, confirmed, next.draft),
        {
          saveDraft: async (text, expectedDraftRevision) => {
            const saved = await engine.mibs.workspace.saveDraft(documentId, {
              text,
              expectedDraftRevision,
              revisionRetention: useAppStore.getState().mibWorkspacePreferences.revisionRetention,
            });
            if (isCurrent()) {
              setRecord((current) => (current ? { ...current, document: saved } : current));
              setDocuments((current) =>
                current.map((document) => (document.id === saved.id ? saved : document)),
              );
              // The save succeeded even if listing its history fails.
              void engine.mibs.workspace.history(documentId).then(
                (revisions) => {
                  if (isCurrent()) setHistory(revisions);
                },
                (cause) => {
                  if (isCurrent()) setMessage(errorMessage(cause));
                },
              );
            }
            return { draftRevision: saved.draftRevision };
          },
        },
        mibWorkspacePreferences.autosaveDelayMs,
      );
      modelRef.current?.dispose();
      modelRef.current = model;
      model.subscribe(setSnapshot);
      setRecord(next);
      setHistory(nextHistory);
      setSnapshot(model.snapshot());
    },
    [engine, mibWorkspacePreferences.autosaveDelayMs],
  );

  useEffect(() => {
    const sequence = ++loadSequence.current;
    const generation = ++viewGeneration.current;
    modelRef.current?.dispose();
    modelRef.current = null;
    setSnapshot(null);
    setRecord(null);
    setHistory([]);
    setPreview(null);
    setPreviewBinding(null);
    setPendingActivation(null);
    if (!selectedId) return;
    let active = true;
    void (async () => {
      await closingDocuments.get(selectedId);
      if (!active) return;
      const [nextRecord, nextHistory] = await Promise.all([
        engine.mibs.workspace.get(selectedId),
        engine.mibs.workspace.history(selectedId),
      ]);
      if (!active || sequence !== loadSequence.current || !nextRecord?.draft) return;
      createModel(selectedId, { ...nextRecord, draft: nextRecord.draft }, nextHistory, generation);
    })().catch((cause) => {
      if (active && sequence === loadSequence.current && generation === viewGeneration.current)
        setMessage(errorMessage(cause));
    });
    return () => {
      active = false;
      if (modelRef.current) closeDocument(selectedId, modelRef.current);
      modelRef.current = null;
    };
  }, [createModel, engine, selectedId]);

  const createBlank = useCallback(async () => {
    setBusy(translateNow('mibEditor.creatingBlank'));
    try {
      const document = await engine.mibs.workspace.create({
        title: translateNow('mibEditor.untitledMib'),
        source: 'blank',
        text: EMPTY_SOURCE,
        origin: { createdIn: 'mib-workspace' },
      });
      setDocuments((current) => [...current, document]);
      setSelectedId(document.id);
      setMessage(translateNow('mibEditor.blankCreated'));
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }, [engine]);

  const upload = useCallback(async () => {
    setBusy(translateNow('mibEditor.selectingSource'));
    try {
      const acquired = await fileImport.acquireFiles();
      const file = acquired.files[0];
      if (!file) {
        setMessage(
          'message' in acquired
            ? (acquired.message ?? translateNow('mibEditor.noSource'))
            : translateNow('mibEditor.noSource'),
        );
        return;
      }
      const decoded = decodeMibBytes(file.bytes);
      const document = await engine.mibs.workspace.create({
        title: file.name || translateNow('mibEditor.uploadedMib'),
        source: 'upload',
        text: decoded.text,
        origin: { name: file.name, encoding: decoded.encoding, relativePath: file.relativePath },
      });
      setDocuments((current) => [...current, document]);
      setSelectedId(document.id);
      setMessage(translateNow('mibEditor.importedDraft', { name: file.name }));
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }, [engine, fileImport]);

  const createFromPastedUpload = useCallback(async () => {
    const text = uploadText;
    if (!text.trim()) return;
    setBusy(translateNow('mibEditor.creatingUploaded'));
    try {
      const document = await engine.mibs.workspace.create({
        title: translateNow('mibEditor.pastedMib'),
        source: 'upload',
        text,
        origin: { name: 'pasted.mib', encoding: 'utf-8' },
      });
      setUploadText('');
      setDocuments((current) => [...current, document]);
      setSelectedId(document.id);
      setMessage(translateNow('mibEditor.pastedAdded'));
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }, [engine, uploadText]);

  const cloneModule = useCallback(
    async (moduleName: string) => {
      setBusy(translateNow('mibEditor.cloning', { moduleName }));
      try {
        const source = await engine.mibs.source(moduleName);
        if (!source) throw new Error(translateNow('mibEditor.bundledNoSource'));
        const document = await engine.mibs.workspace.clone({
          title: translateNow('mibEditor.copyOf', { moduleName }),
          moduleName,
          text: source,
          origin: { clonedFromModule: moduleName },
        });
        setDocuments((current) => [...current, document]);
        setSelectedId(document.id);
        setMessage(translateNow('mibEditor.cloned', { moduleName }));
      } catch (cause) {
        setMessage(errorMessage(cause));
      } finally {
        setBusy(null);
      }
    },
    [engine],
  );

  const invalidatePreview = useCallback(() => {
    previewSequence.current += 1;
    setPreview(null);
    setPreviewBinding(null);
  }, []);

  const runPreview = useCallback(
    async (compareWithActive = false) => {
      const documentId = selectedId;
      if (!documentId) return false;
      const requestSequence = ++previewSequence.current;
      const generation = viewGeneration.current;
      const isCurrent = () =>
        documentId === selectedId &&
        generation === viewGeneration.current &&
        requestSequence === previewSequence.current;
      setPreview(null);
      setPreviewBinding(null);
      setBusy(
        compareWithActive
          ? translateNow('mibEditor.comparingActive')
          : translateNow('mibEditor.validating'),
      );
      try {
        const model = modelRef.current;
        if (!model) return false;
        const flushed = await model.flush();
        if (!isCurrent()) return false;
        if (!['confirmed', 'success'].includes(flushed.state)) {
          setMessage(translateNow('mibEditor.waitBeforeValidate'));
          return false;
        }
        const remote = await engine.mibs.workspace.get(documentId);
        if (!isCurrent()) return false;
        if (
          !remote?.draft ||
          remote.draft.revision !== flushed.draftRevision ||
          remote.draft.text !== flushed.draftText
        ) {
          setMessage(translateNow('mibEditor.draftChanged'));
          return false;
        }
        const result = await engine.mibs.workspace.preview(documentId);
        if (!isCurrent()) return false;
        setPreview(result);
        setPreviewBinding({
          documentId,
          revision: flushed.draftRevision,
          text: flushed.draftText,
        });
        setMessage(
          result.state !== 'success'
            ? translateNow('mibEditor.parseProblems')
            : compareWithActive
              ? t('mibWorkspaceUi.compared')
              : translateNow('mibEditor.parsedOk'),
        );
        return result.state === 'success';
      } catch (cause) {
        if (isCurrent()) {
          setMessage(errorMessage(cause));
          setPreview(null);
          setPreviewBinding(null);
        }
        return false;
      } finally {
        if (documentId === selectedId && generation === viewGeneration.current) setBusy(null);
      }
    },
    [engine, selectedId, t],
  );

  const reloadSelected = useCallback(async () => {
    const documentId = selectedId;
    if (!documentId) return false;
    const generation = ++viewGeneration.current;
    ++loadSequence.current;
    invalidatePreview();
    try {
      const [next, nextHistory] = await Promise.all([
        engine.mibs.workspace.get(documentId),
        engine.mibs.workspace.history(documentId),
      ]);
      if (documentId !== selectedId || generation !== viewGeneration.current || !next?.draft)
        return false;
      createModel(documentId, { ...next, draft: next.draft }, nextHistory, generation);
      return true;
    } catch (cause) {
      if (documentId === selectedId && generation === viewGeneration.current)
        setMessage(errorMessage(cause));
      return false;
    }
  }, [createModel, engine, invalidatePreview, selectedId]);

  /** Whether the server confirmed this revision; null when it cannot be asked. */
  const isActivated = useCallback(
    async (documentId: string, revision: number) => {
      try {
        const remote = await engine.mibs.workspace.get(documentId);
        return remote?.document.confirmedRevision === revision;
      } catch {
        return null;
      }
    },
    [engine],
  );

  const finishActivation = useCallback(async () => {
    setPendingActivation(null);
    await refreshDocuments();
    await reloadSelected();
    setMessage(translateNow('mibEditor.activated'));
  }, [refreshDocuments, reloadSelected]);

  const reconcileActivation = useCallback(async () => {
    const pending = pendingActivation;
    if (!pending || pending.documentId !== selectedId) return false;
    setBusy(t('mibWorkspaceUi.reconcilingActivation'));
    const activated = await isActivated(pending.documentId, pending.revision);
    setBusy(null);
    if (!activated) {
      setMessage(t('mibWorkspaceUi.activationStillPending'));
      // The server answered and has not confirmed it: retrying is allowed again.
      if (activated === false) {
        setPendingActivation(null);
        invalidatePreview();
      }
      return false;
    }
    await finishActivation();
    return true;
  }, [finishActivation, invalidatePreview, isActivated, pendingActivation, selectedId, t]);

  const reconcileRemote = useCallback(async () => {
    if (pendingActivation) return reconcileActivation();
    const documentId = selectedId;
    const model = modelRef.current;
    if (!documentId || !model || model.snapshot().state !== 'uncertain') return false;
    const generation = viewGeneration.current;
    setBusy(translateNow('mibEditor.reconcilingSave'));
    try {
      const [remote, nextHistory] = await Promise.all([
        engine.mibs.workspace.get(documentId),
        engine.mibs.workspace.history(documentId),
      ]);
      if (documentId !== selectedId || generation !== viewGeneration.current || !remote?.draft)
        return false;
      const reconciled = model.reconcile(remote.document, remote.draft.text);
      setRecord(remote);
      setHistory(nextHistory);
      setDocuments((current) =>
        current.map((document) =>
          document.id === remote.document.id ? remote.document : document,
        ),
      );
      if (reconciled.state === 'conflict') {
        setMessage(translateNow('mibEditor.remoteDiffers'));
      } else {
        setMessage(translateNow('mibEditor.saveReconciled'));
      }
      invalidatePreview();
      return reconciled.state !== 'conflict';
    } catch (cause) {
      if (documentId === selectedId && generation === viewGeneration.current)
        setMessage(errorMessage(cause));
      return false;
    } finally {
      if (documentId === selectedId && generation === viewGeneration.current) setBusy(null);
    }
  }, [engine, invalidatePreview, pendingActivation, reconcileActivation, selectedId]);

  const activate = useCallback(
    async (alreadyConfirmed = false) => {
      const documentId = selectedId;
      const binding = previewBinding;
      const current = modelRef.current?.snapshot() ?? snapshot;
      if (!documentId || !preview?.activationToken || preview.state !== 'success' || !current)
        return;
      if (pendingActivation) return;
      if (!binding || binding.documentId !== documentId || preview.document.id !== documentId) {
        setMessage(translateNow('mibEditor.validateSelected'));
        return;
      }
      if (
        !['confirmed', 'success'].includes(current.state) ||
        current.draftRevision !== binding.revision ||
        current.draftText !== binding.text ||
        preview.revision.revision !== binding.revision
      ) {
        setMessage(translateNow('mibEditor.resolveAndValidate'));
        return;
      }
      const confirmed =
        alreadyConfirmed ||
        (await confirmAction(
          translateNow('mibEditor.activateConfirm'),
          translateNow('mibEditor.activateReplaces'),
        ));
      if (!confirmed) return;
      const generation = viewGeneration.current;
      const operation = ++operationSequence.current;
      const latest = modelRef.current?.snapshot();
      if (
        documentId !== selectedId ||
        generation !== viewGeneration.current ||
        !latest ||
        latest.draftText !== binding.text ||
        latest.draftRevision !== binding.revision
      ) {
        setMessage(translateNow('mibEditor.changedConfirming'));
        return;
      }
      setBusy(translateNow('mibEditor.activating'));
      try {
        await engine.mibs.workspace.activate(documentId, binding.revision, preview.activationToken);
        if (documentId !== selectedId || operation !== operationSequence.current) return;
        await finishActivation();
      } catch (cause) {
        const activated = await isActivated(documentId, binding.revision);
        if (documentId !== selectedId || operation !== operationSequence.current) return;
        if (activated) {
          await finishActivation();
        } else if (activated === null || isUncertainSaveError(cause)) {
          setPendingActivation({ documentId, revision: binding.revision });
          setMessage(t('mibWorkspaceUi.activationUncertain', { reason: errorMessage(cause) }));
        } else {
          invalidatePreview();
          setMessage(t('mibWorkspaceUi.activationRejected', { reason: errorMessage(cause) }));
        }
      } finally {
        if (operation === operationSequence.current) setBusy(null);
      }
    },
    [
      engine,
      finishActivation,
      invalidatePreview,
      isActivated,
      pendingActivation,
      preview,
      previewBinding,
      selectedId,
      snapshot,
      t,
    ],
  );

  const remove = useCallback(
    async (alreadyConfirmed = false) => {
      const documentId = selectedId;
      if (!documentId) return;
      const confirmed =
        alreadyConfirmed ||
        (await confirmAction(
          translateNow('mibEditor.deleteConfirm'),
          translateNow('mibEditor.deleteRemoves'),
        ));
      if (!confirmed) return;
      const generation = viewGeneration.current;
      const operation = ++operationSequence.current;
      setBusy(translateNow('mibEditor.deleting'));
      try {
        await engine.mibs.workspace.remove(documentId);
        if (documentId !== selectedId || generation !== viewGeneration.current) return;
        modelRef.current?.dispose();
        modelRef.current = null;
        const next = documents.filter((document) => document.id !== documentId);
        setDocuments(next);
        setSelectedId(next[0]?.id ?? null);
        setMessage(translateNow('mibEditor.deleted'));
      } catch (cause) {
        if (documentId === selectedId && generation === viewGeneration.current)
          setMessage(errorMessage(cause));
      } finally {
        if (operation === operationSequence.current) setBusy(null);
      }
    },
    [documents, engine, selectedId],
  );

  const restore = useCallback(
    async (revision: number, alreadyConfirmed = false) => {
      const documentId = selectedId;
      if (!documentId || !record) return;
      if (
        !alreadyConfirmed &&
        !(await confirmAction(
          translateNow('mibEditor.restoreConfirm'),
          translateNow('mibEditor.restoreBecomesDraft'),
        ))
      )
        return;
      const generation = viewGeneration.current;
      const operation = ++operationSequence.current;
      setBusy(translateNow('mibEditor.restoring', { revision }));
      try {
        // Save what is on screen first, so it stays in history and the revision is current.
        const flushed = await modelRef.current?.flush();
        if (!flushed || !['confirmed', 'success'].includes(flushed.state)) {
          setMessage(translateNow('mibEditor.waitBeforeValidate'));
          return;
        }
        const next = await engine.mibs.workspace.restore(
          documentId,
          revision,
          flushed.draftRevision,
        );
        if (documentId !== selectedId || generation !== viewGeneration.current) return;
        setMessage(translateNow('mibEditor.restored', { revision }));
        setDocuments((current) =>
          current.map((document) => (document.id === next.id ? next : document)),
        );
        await reloadSelected();
      } catch (cause) {
        if (documentId === selectedId && generation === viewGeneration.current)
          setMessage(errorMessage(cause));
      } finally {
        if (operation === operationSequence.current) setBusy(null);
      }
    },
    [engine, record, reloadSelected, selectedId],
  );

  const exportSource = useCallback(async () => {
    const documentId = selectedId;
    if (!documentId) return;
    const generation = viewGeneration.current;
    const operation = ++operationSequence.current;
    setBusy(translateNow('mibEditor.preparingExport'));
    try {
      const model = modelRef.current;
      if (!model) return;
      const flushed = await model.flush();
      if (
        documentId !== selectedId ||
        generation !== viewGeneration.current ||
        !['confirmed', 'success'].includes(flushed.state)
      ) {
        if (documentId === selectedId) setMessage(translateNow('mibEditor.waitBeforeValidate'));
        return;
      }
      const exported = await engine.mibs.workspace.export(documentId, flushed.draftRevision);
      if (documentId !== selectedId || generation !== viewGeneration.current) return;
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([exported.text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = exported.fileName;
        link.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({
          title: exported.fileName,
          message: exported.text,
        });
      }
      setMessage(
        translateNow('mibEditor.exportReady', {
          name: exported.fileName,
          bytes: exported.byteLength.toLocaleString(activeLocale()),
        }),
      );
    } catch (cause) {
      if (documentId === selectedId && generation === viewGeneration.current)
        setMessage(errorMessage(cause));
    } finally {
      if (operation === operationSequence.current) setBusy(null);
    }
  }, [engine, selectedId]);

  const handleEditorChange = useCallback(
    (text: string) => {
      if (Platform.OS !== 'web') {
        const gate = canEditNatively(text, mibWorkspacePreferences.nativeEditorLimitBytes);
        if (!gate.allowed) {
          setMessage(
            translateNow('mibEditor.nativeLimit', {
              bytes: gate.limitBytes.toLocaleString(activeLocale()),
            }),
          );
          return;
        }
      }
      modelRef.current?.edit(text);
      invalidatePreview();
    },
    [invalidatePreview, mibWorkspacePreferences.nativeEditorLimitBytes],
  );

  const undoLocal = useCallback(() => {
    modelRef.current?.undoLocal();
    invalidatePreview();
  }, [invalidatePreview]);

  const discardDraft = useCallback(() => {
    modelRef.current?.discardDraft();
    invalidatePreview();
  }, [invalidatePreview]);

  const openOnDesktop = useCallback(() => {
    setMessage(translateNow('mibEditor.openDesktop'));
  }, []);

  const editorDisabled = Boolean(snapshot && ['uncertain', 'conflict'].includes(snapshot.state));
  const editorBusy = Boolean(snapshot && ['queued', 'updating'].includes(snapshot.state));
  const editorStable = Boolean(snapshot && ['confirmed', 'success'].includes(snapshot.state));
  const previewMatchesDraft = Boolean(
    selectedId &&
    snapshot &&
    preview &&
    previewBinding &&
    previewBinding.documentId === selectedId &&
    preview.document.id === selectedId &&
    previewBinding.revision === snapshot.draftRevision &&
    previewBinding.text === snapshot.draftText &&
    preview.revision.revision === previewBinding.revision,
  );
  const activeModule = loadedModules.find((module) => module.name === record?.document.moduleName);
  const cloneTarget =
    loadedModules.find((module) => !module.isBase && module.name === record?.document.moduleName) ??
    loadedModules.find((module) => !module.isBase);
  const restorableRevision = history
    .slice()
    .reverse()
    .find((revision) => revision.revision !== record?.document.draftRevision)?.revision;
  const workspaceActions = useMemo(
    () => [
      keyboardAction(
        'mib-workspace:open',
        t('mibEditor.openWorkspace'),
        t('mibEditor.workspaceName'),
        () => {
          setMessage(t('mibEditor.workspaceOpen'));
          return true;
        },
        { keywords: t('mibEditor.keywordsOpen').split(' ') },
      ),
      keyboardAction(
        'mib-workspace:new',
        t('mibEditor.newDocumentCmd'),
        t('mibEditor.workspaceName'),
        createBlank,
        { keywords: t('mibEditor.keywordsNew').split(' ') },
      ),
      keyboardAction(
        'mib-workspace:clone-selected',
        t('mibEditor.cloneSelected'),
        t('mibEditor.workspaceName'),
        () => (cloneTarget ? cloneModule(cloneTarget.name) : undefined),
        {
          enabled: cloneTarget
            ? { value: true }
            : { value: false, reason: t('mibEditor.loadUserFirst') },
        },
      ),
      keyboardAction(
        'mib-workspace:validate',
        t('mibEditor.validateCmd'),
        t('mibEditor.workspaceName'),
        () => runPreview(),
        {
          enabled:
            selectedId && !editorBusy && !editorDisabled
              ? { value: true }
              : {
                  value: false,
                  reason: !selectedId
                    ? t('mibEditor.selectDocumentFirst')
                    : t('mibEditor.waitSaveOrReconcile'),
                },
        },
      ),
      keyboardAction(
        'mib-workspace:compare-active',
        t('mibEditor.compareCmd'),
        t('mibEditor.workspaceName'),
        () => runPreview(true),
        {
          enabled: editorStable
            ? { value: true }
            : { value: false, reason: t('mibEditor.waitBeforeCompare') },
        },
      ),
      keyboardAction(
        'mib-workspace:activate',
        t('mibEditor.activateCmd'),
        t('mibEditor.workspaceName'),
        () => activate(true),
        {
          enabled:
            previewMatchesDraft &&
            Boolean(preview?.activationToken) &&
            preview?.state === 'success' &&
            editorStable
              ? { value: true }
              : {
                  value: false,
                  reason: t('mibEditor.validateBeforeActivate'),
                },
          confirmation: {
            kind: 'remote',
            title: t('mibEditor.activateConfirm'),
            description: t('mibEditor.activateReplaces'),
          },
        },
      ),
      keyboardAction(
        'mib-workspace:export',
        t('mibEditor.exportCmd'),
        t('mibEditor.workspaceName'),
        exportSource,
        {
          enabled:
            selectedId && !editorBusy && !editorDisabled
              ? { value: true }
              : {
                  value: false,
                  reason: !selectedId
                    ? t('mibEditor.selectDocumentFirst')
                    : t('mibEditor.waitSaveOrReconcile'),
                },
        },
      ),
      keyboardAction(
        'mib-workspace:undo',
        t('mibEditor.undoCmd'),
        t('mibEditor.workspaceName'),
        undoLocal,
        {
          enabled:
            snapshot && !editorDisabled
              ? { value: true }
              : { value: false, reason: t('mibEditor.reconcileBeforeEdit') },
        },
      ),
      keyboardAction(
        'mib-workspace:discard',
        t('mibEditor.discardCmd'),
        t('mibEditor.workspaceName'),
        discardDraft,
        {
          enabled:
            snapshot && !editorDisabled
              ? { value: true }
              : { value: false, reason: t('mibEditor.reconcileBeforeDiscard') },
        },
      ),
      keyboardAction(
        'mib-workspace:reconcile',
        t('mibEditor.reconcileCmd'),
        t('mibEditor.workspaceName'),
        reconcileRemote,
        {
          enabled:
            snapshot?.state === 'uncertain' || pendingActivation
              ? { value: true }
              : { value: false, reason: t('mibEditor.noUncertain') },
        },
      ),
      keyboardAction(
        'mib-workspace:search',
        t('mibEditor.findReplaceCmd'),
        t('mibEditor.workspaceName'),
        () => setSearchRequest((current) => current + 1),
        {
          keywords: t('mibEditor.keywordsFind').split(' '),
          enabled:
            selectedId && Platform.OS === 'web'
              ? { value: true }
              : { value: false, reason: t('mibEditor.searchNeedsWeb') },
        },
      ),
      keyboardAction(
        'mib-workspace:restore',
        t('mibEditor.restorePreviousCmd'),
        t('mibEditor.workspaceName'),
        () => (restorableRevision === undefined ? undefined : restore(restorableRevision, true)),
        {
          enabled:
            restorableRevision === undefined
              ? { value: false, reason: t('mibEditor.noPrevious') }
              : editorBusy || editorDisabled
                ? { value: false, reason: t('mibEditor.waitOperation') }
                : { value: true },
          confirmation: {
            kind: 'remote',
            title: t('mibEditor.restoreConfirm'),
            description: t('mibEditor.restoreBecomesDraft'),
          },
        },
      ),
      keyboardAction(
        'mib-workspace:delete',
        t('mibEditor.deleteDocumentCmd'),
        t('mibEditor.workspaceName'),
        () => remove(true),
        {
          enabled:
            selectedId && !editorBusy && !editorDisabled
              ? { value: true }
              : {
                  value: false,
                  reason: !selectedId
                    ? t('mibEditor.selectDocumentFirst')
                    : t('mibEditor.reconcileBeforeDelete'),
                },
          confirmation: {
            kind: 'destructive',
            title: t('mibEditor.deleteConfirm'),
            description: t('mibEditor.deleteRemoves'),
          },
        },
      ),
    ],
    [
      t,
      activate,
      cloneModule,
      cloneTarget,
      createBlank,
      exportSource,
      discardDraft,
      editorBusy,
      editorDisabled,
      editorStable,
      preview?.activationToken,
      preview?.state,
      pendingActivation,
      previewMatchesDraft,
      reconcileRemote,
      remove,
      restore,
      restorableRevision,
      runPreview,
      selectedId,
      setMessage,
      snapshot,
      undoLocal,
    ],
  );
  useRegisteredCatalogActions('mibWorkspace', workspaceActions);
  const dispatchWorkspaceAction = useRegisteredActionDispatcher(setMessage);

  const notices = (
    <>
      {busy ? <Label tone="dim">{busy}</Label> : null}
      {message ? <Label tone="dim">{message}</Label> : null}
    </>
  );
  const header = (
    <PageHeader
      title={t('mibEditor.sourceWorkspace')}
      subtitle={t('mibEditor.documentCount', { count: documents.length })}
      back={onClose ? { label: t('mibEditor.backToCatalog'), onPress: onClose } : undefined}
    />
  );

  if (!documents.length) {
    return (
      <View style={styles.screen}>
        {header}
        <ScrollView contentContainerStyle={styles.content}>
          {notices}
          <Card>
            <SectionTitle>{t('mibEditor.safelyEdit')}</SectionTitle>
            <Label tone="dim">{t('mibEditor.startHint')}</Label>
            <View style={styles.actions}>
              <Button
                title={t('mibEditor.newBlank')}
                icon="add"
                small
                onPress={() => void createBlank()}
              />
              <Button
                title={t('mibEditor.uploadMib')}
                icon="upload"
                small
                variant="ghost"
                onPress={() => void upload()}
              />
            </View>
            <Field
              label={t('mibEditor.pasteSource')}
              value={uploadText}
              onChangeText={setUploadText}
              multiline
            />
            <Button
              title={t('mibEditor.createFromPaste')}
              small
              variant="ghost"
              disabled={!uploadText.trim()}
              onPress={() => void createFromPastedUpload()}
            />
          </Card>
        </ScrollView>
      </View>
    );
  }

  const canActivate = Boolean(
    !pendingActivation &&
    snapshot &&
    preview?.activationToken &&
    preview.state === 'success' &&
    previewBinding &&
    previewBinding.documentId === selectedId &&
    previewBinding.revision === snapshot.draftRevision &&
    previewBinding.text === snapshot.draftText &&
    ['confirmed', 'success'].includes(snapshot.state),
  );
  const userModules = loadedModules.filter((module) => !module.isBase);

  return (
    <View style={styles.screen}>
      {header}
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {notices}
        <View style={[styles.columns, mode === 'compact' ? styles.compactColumns : null]}>
          <View style={mode === 'compact' ? styles.documentStack : styles.documentPane}>
            <SectionTitle>{t('mibEditor.documents')}</SectionTitle>
            <Label tone="dim" size={12}>
              {t('mibEditor.draftIsolated')}
            </Label>
            <View style={styles.actions}>
              <Button
                title={t('mibEditor.new')}
                icon="add"
                small
                variant="ghost"
                onPress={() => void createBlank()}
              />
              <Button
                title={t('mibEditor.upload')}
                icon="upload"
                small
                variant="ghost"
                onPress={() => void upload()}
              />
              <Button
                title={t('mibEditor.paste')}
                icon="copy"
                small
                variant="ghost"
                onPress={() => setPasteOpen((open) => !open)}
              />
            </View>
            {pasteOpen || uploadText !== '' ? (
              <View style={styles.paste}>
                <Field
                  label={t('mibEditor.pasteToAdd')}
                  value={uploadText}
                  onChangeText={setUploadText}
                  multiline
                />
                <Button
                  title={t('mibEditor.createPasted')}
                  small
                  variant="ghost"
                  disabled={!uploadText.trim()}
                  onPress={() => {
                    setPasteOpen(false);
                    void createFromPastedUpload();
                  }}
                />
              </View>
            ) : null}
            <View>
              {documents.map((document) => (
                <ListRow
                  key={document.id}
                  title={document.title}
                  subtitle={t('mibEditor.documentMeta', {
                    source: document.moduleName ?? document.source,
                    revision: document.draftRevision,
                  })}
                  accessibilityLabel={t('mibEditor.selectDocument', { title: document.title })}
                  selected={document.id === selectedId}
                  onPress={() => setSelectedId(document.id)}
                  divider
                  trailing={
                    <StatusPill
                      tone={document.dirty ? 'warning' : 'success'}
                      label={t(
                        document.dirty ? 'mibEditor.draftPill' : 'mibEditor.state_confirmed',
                      )}
                    />
                  }
                />
              ))}
            </View>
            {userModules.length > 0 ? (
              <View style={styles.paste}>
                <Select
                  label={t('mibEditor.cloneLoaded')}
                  placeholder={t('mibEditor.chooseModule')}
                  searchable={userModules.length > 8}
                  searchLabel={t('mibEditor.searchModules')}
                  value=""
                  onChange={(name: string) => void cloneModule(name)}
                  options={userModules.map((module) => ({
                    value: module.name,
                    label: module.name,
                  }))}
                />
                <Label tone="dim" size={12}>
                  {t('mibEditor.cloneHint')}
                </Label>
              </View>
            ) : null}
          </View>

          <View style={styles.editorPane}>
            {record && snapshot ? (
              <>
                <View style={styles.rowBetween}>
                  <View style={styles.headerCopy}>
                    <SectionTitle>{record.document.title}</SectionTitle>
                    <Mono dim size={12}>
                      {t('mibEditor.recordMeta', {
                        confirmed: snapshot.confirmedRevision,
                        draft: snapshot.draftRevision,
                        state: t(record.document.dirty ? 'mibEditor.unsaved' : 'mibEditor.clean'),
                      })}
                    </Mono>
                  </View>
                  <StatusPill
                    tone={PILL_TONES[mibEditorStateTone(snapshot.state)]}
                    label={t(`mibEditor.state_${snapshot.state}`)}
                  />
                </View>
                <View style={styles.actions}>
                  <Button
                    title={t('mibEditor.validateDraft')}
                    icon="check"
                    small
                    variant={canActivate ? 'ghost' : 'primary'}
                    loading={busy === 'Validating draft…'}
                    disabled={editorBusy || editorDisabled}
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:validate')}
                  />
                  <Button
                    title={t('mibEditor.activate')}
                    small
                    variant={canActivate ? 'primary' : 'ghost'}
                    disabled={!canActivate}
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:activate')}
                  />
                  <Button
                    title={t('mibEditor.compareActive')}
                    small
                    variant="ghost"
                    disabled={editorBusy || editorDisabled}
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:compare-active')}
                  />
                  <Button
                    title={t('mibEditor.export')}
                    icon="export"
                    small
                    variant="ghost"
                    disabled={editorBusy || editorDisabled}
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:export')}
                  />
                  {snapshot.state === 'uncertain' ? (
                    <Button
                      title={t('mibEditor.reconcileSave')}
                      small
                      variant="ghost"
                      onPress={() => void reconcileRemote()}
                    />
                  ) : null}
                  {pendingActivation ? (
                    <Button
                      title={t('mibWorkspaceUi.reconcileActivation')}
                      small
                      variant="ghost"
                      onPress={() => void reconcileActivation()}
                    />
                  ) : null}
                  {snapshot.state === 'conflict' ? (
                    <Button
                      title={t('mibEditor.reloadRemote')}
                      small
                      variant="ghost"
                      onPress={() => void reloadSelected()}
                    />
                  ) : null}
                  <View style={styles.destructive}>
                    <Button
                      title={t('mibEditor.delete')}
                      icon="delete"
                      small
                      variant="danger"
                      onPress={() => void dispatchWorkspaceAction('mib-workspace:delete')}
                    />
                  </View>
                </View>
                {snapshot.state === 'uncertain' ? (
                  <Label tone="warn" size={12}>
                    {t('mibEditor.saveUncertain')}
                  </Label>
                ) : null}
                {snapshot.state === 'conflict' ? (
                  <Label tone="error" size={12}>
                    {t('mibEditor.newerRemote')}
                  </Label>
                ) : null}
                <Label tone="dim" size={12}>
                  {activeModule
                    ? t('mibEditor.loadedInCatalog', { name: activeModule.name })
                    : t('mibEditor.notAssociated')}
                </Label>
                {snapshot.error ? (
                  <Label tone={snapshot.state === 'error' ? 'error' : 'warn'} size={12}>
                    {snapshot.error}
                  </Label>
                ) : null}
                <MibSourceEditor
                  key={record.document.id}
                  lineWrapping={mibWorkspacePreferences.lineWrapping}
                  tabIndents={mibWorkspacePreferences.tabIndents}
                  searchRequest={searchRequest}
                  text={snapshot.draftText}
                  onChangeText={handleEditorChange}
                  syncState={snapshot.state}
                  byteLength={utf8ByteLength(snapshot.draftText)}
                  nativeLimitBytes={mibWorkspacePreferences.nativeEditorLimitBytes}
                  disabled={editorDisabled}
                  // The engine names an edited draft by its internal ID, which means nothing here.
                  diagnostics={
                    preview?.diagnostics.map((diagnostic) =>
                      formatDiagnostic(
                        diagnostic.file?.includes(record.document.id)
                          ? { ...diagnostic, file: undefined }
                          : diagnostic,
                      ),
                    ) ?? []
                  }
                  onUndo={undoLocal}
                  onDiscard={discardDraft}
                  onExport={() => void exportSource()}
                  onOpenDesktop={openOnDesktop}
                />
                <PreviewCard
                  preview={preview}
                  t={t}
                  theme={theme}
                  includeDescriptions={mibWorkspacePreferences.includeDescriptions}
                />
                <HistoryCard
                  history={history.slice(-mibWorkspacePreferences.revisionRetention)}
                  currentRevision={record.document.draftRevision}
                  onRestore={(revision) => void restore(revision)}
                />
              </>
            ) : (
              <EmptyState icon="file" title={t('mibEditor.loadingWorkspace')} />
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function PreviewCard({
  preview,
  theme,
  includeDescriptions,
  t,
}: {
  t: Translate;
  preview: MibWorkspacePreviewResult | null;
  theme: ReturnType<typeof useTheme>;
  includeDescriptions: boolean;
}) {
  const translate = useTranslate();
  if (!preview) return null;
  const all = preview.diff?.symbols ?? [];
  const symbols = all.filter((symbol) => symbol.kind !== 'unchanged');
  return (
    <Card>
      <View style={styles.rowBetween}>
        <SectionTitle>
          {preview.diff ? translate('mibEditor.semanticDiff') : translate('mibEditor.preview')}
        </SectionTitle>
        <StatusPill
          tone={preview.state === 'success' ? 'success' : 'danger'}
          label={translate(`mibEditor.previewState_${preview.state}`)}
        />
      </View>
      <Label tone="dim" size={11}>
        {preview.preview.modules.length
          ? translate('mibEditor.modulesList', { names: preview.preview.modules.join(', ') })
          : translate('mibEditor.noModuleParsed')}
      </Label>
      {preview.activeChanged ? (
        <Label tone="warn" size={12}>
          {t('mibWorkspaceUi.activeChanged')}
        </Label>
      ) : null}
      {preview.state === 'success' && preview.replacedModules.length ? (
        <Label tone="dim" size={11}>
          {t('mibWorkspaceUi.replaces', { modules: preview.replacedModules.join(', ') })}
        </Label>
      ) : null}
      {preview.diff ? (
        <>
          <Label tone="dim" size={11}>
            {symbols.length
              ? t('mibWorkspaceUi.diffSummary', {
                  changed: symbols.length,
                  unchanged: all.length - symbols.length,
                })
              : t('mibWorkspaceUi.noChanges')}
          </Label>
          {symbols.slice(0, DIFF_ROW_LIMIT).map((symbol) => (
            <View
              key={symbol.key}
              style={[styles.diffRow, { borderColor: theme.components.divider }]}
            >
              <View style={styles.diffHeading}>
                <Mono dim size={10}>
                  {t(DIFF_KIND_KEYS[symbol.kind])}
                </Mono>
                <Text style={[styles.diffKey, { color: theme.text }]}>{symbol.key}</Text>
              </View>
              {symbol.changes.map((change) => (
                <Label key={change.field} tone="dim" size={11}>
                  {change.field === 'description' && !includeDescriptions
                    ? t('mibWorkspaceUi.descriptionChanged')
                    : `${change.field}: ${diffValue(change.before)} ${directionalGlyph('→')} ${diffValue(change.after)}`}
                </Label>
              ))}
            </View>
          ))}
          {symbols.length > DIFF_ROW_LIMIT ? (
            <Label tone="warn" size={11}>
              {t('mibWorkspaceUi.diffTruncated', {
                shown: DIFF_ROW_LIMIT,
                total: symbols.length,
              })}
            </Label>
          ) : null}
        </>
      ) : null}
      {preview.lastSuccessfulPreview && preview.state === 'error' ? (
        <Label tone="warn" size={11}>
          {translate('mibEditor.lastGoodPreview')}
        </Label>
      ) : null}
    </Card>
  );
}

function HistoryCard({
  history,
  currentRevision,
  onRestore,
}: {
  history: MibWorkspaceRevision[];
  currentRevision: number;
  onRestore: (revision: number) => void;
}) {
  const translate = useTranslate();
  return (
    <Card>
      <SectionTitle>{translate('mibEditor.serverHistory')}</SectionTitle>
      <Label tone="dim" size={11}>
        {translate('mibEditor.undoSeparate')}
      </Label>
      <ScrollView
        style={styles.history}
        contentContainerStyle={styles.historyContent}
        nestedScrollEnabled
      >
        {history
          .slice()
          .reverse()
          .map((revision) => (
            <View key={revision.revision} style={styles.historyRow}>
              <View style={styles.documentCopy}>
                <Mono size={11}>
                  {translate('mibEditor.revision', { revision: revision.revision })}
                </Mono>
                <Label tone="dim" size={10}>
                  {translate(`mibEditor.operation_${revision.operation}`)} ·{' '}
                  {new Date(revision.createdAt).toLocaleString(activeLocale())}
                </Label>
              </View>
              <Button
                title={
                  revision.revision === currentRevision
                    ? translate('mibEditor.current')
                    : translate('mibEditor.restore')
                }
                small
                variant="ghost"
                disabled={revision.revision === currentRevision}
                onPress={() => onRestore(revision.revision)}
              />
            </View>
          ))}
      </ScrollView>
    </Card>
  );
}

async function confirmAction(title: string, description: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof globalThis.confirm === 'function')
    return globalThis.confirm(`${title}\n\n${description}`);
  return new Promise((resolve) =>
    Alert.alert(
      title,
      description,
      [
        { text: translateNow('mibEditor.cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: translateNow('mibEditor.continue'), onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

function formatDiagnostic(diagnostic: {
  severity: string;
  file?: string;
  line?: number;
  module?: string;
  symbol?: string;
  message: string;
}): MibSourceEditorDiagnostic {
  const location = [
    diagnostic.file,
    diagnostic.line
      ? translateNow('mibEditor.diagnosticLine', { line: diagnostic.line })
      : undefined,
    diagnostic.module,
    diagnostic.symbol,
  ]
    .filter(Boolean)
    .join(' · ');
  const severity =
    diagnostic.severity.toLowerCase() === 'error'
      ? 'error'
      : diagnostic.severity.toLowerCase() === 'warning' ||
          diagnostic.severity.toLowerCase() === 'warn'
        ? 'warn'
        : 'info';
  return {
    severity,
    ...(diagnostic.line ? { line: diagnostic.line } : {}),
    ...(diagnostic.symbol ? { symbol: diagnostic.symbol.split(',')[0]!.trim() } : {}),
    text: `${translateNow(`mibEditor.severity_${severity === 'warn' ? 'warning' : severity}`)}${location ? ` · ${location}` : ''}: ${diagnostic.message}`,
  };
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 12, paddingBottom: 32, gap: 12 },
  headerCopy: { flex: 1, minWidth: 0, gap: 4 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  compactColumns: { flexDirection: 'column', alignItems: 'stretch' },
  // A width, because Yoga keeps the stacked height as the flex basis after a rotation to a row.
  documentPane: { width: '25%', minWidth: 250, gap: 8 },
  documentStack: { gap: 8 },
  paste: { gap: 8 },
  editorPane: { flex: 1, flexShrink: 1, minWidth: 0, gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  // Kept away from the primary action.
  destructive: { marginStart: 16 },
  documentCopy: { flex: 1, minWidth: 0, gap: 4 },
  diffRow: {
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    minWidth: 0,
  },
  diffHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  diffKey: { flex: 1, minWidth: 0, flexShrink: 1 },
  history: { maxHeight: 240 },
  historyContent: { gap: 8, paddingTop: 8 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
  },
});
