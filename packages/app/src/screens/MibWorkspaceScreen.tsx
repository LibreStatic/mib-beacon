import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Label,
  Mono,
  Pill,
  SectionTitle,
  Text,
  useTheme,
} from '@mibbeacon/ui';
import type {
  MibWorkspaceDocument,
  MibWorkspaceGetResult,
  MibWorkspacePreviewResult,
  MibWorkspaceRevision,
} from '@mibbeacon/core/client';
import { useEngine } from '../engine-context';
import { useFileImportAdapter } from '../file-import-context';
import { decodeMibBytes } from '../file-import';
import { useAppStore } from '../store';
import {
  canEditNatively,
  MibEditorModel,
  editorSnapshotFromWorkspace,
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

type PreviewBinding = {
  documentId: string;
  revision: number;
  text: string;
};

export function MibWorkspaceScreen({ onClose }: { onClose?: () => void }) {
  const engine = useEngine();
  const fileImport = useFileImportAdapter();
  const theme = useTheme();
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
    if (!selectedId) return;
    let active = true;
    let createdModel: MibEditorModel | null = null;
    void (async () => {
      const [nextRecord, nextHistory] = await Promise.all([
        engine.mibs.workspace.get(selectedId),
        engine.mibs.workspace.history(selectedId),
      ]);
      if (!active || sequence !== loadSequence.current || !nextRecord?.draft) return;
      const confirmed = nextRecord.document.confirmedRevision
        ? (nextHistory.find(
            (revision) => revision.revision === nextRecord.document.confirmedRevision,
          ) ?? null)
        : null;
      const initial = editorSnapshotFromWorkspace(nextRecord.document, confirmed, nextRecord.draft);
      const model = new MibEditorModel(
        initial,
        {
          saveDraft: async (text, expectedDraftRevision) => {
            const saved = await engine.mibs.workspace.saveDraft(selectedId, {
              text,
              expectedDraftRevision,
            });
            if (
              active &&
              sequence === loadSequence.current &&
              generation === viewGeneration.current
            ) {
              setRecord((current) => (current ? { ...current, document: saved } : current));
              setDocuments((current) =>
                current.map((document) => (document.id === saved.id ? saved : document)),
              );
            }
            return { draftRevision: saved.draftRevision };
          },
        },
        mibWorkspacePreferences.autosaveDelayMs,
      );
      createdModel = model;
      modelRef.current = model;
      model.subscribe(setSnapshot);
      setRecord(nextRecord);
      setHistory(nextHistory);
      setSnapshot(model.snapshot());
    })().catch((cause) => {
      if (active && sequence === loadSequence.current && generation === viewGeneration.current)
        setMessage(errorMessage(cause));
    });
    return () => {
      active = false;
      createdModel?.dispose();
      if (modelRef.current === createdModel) modelRef.current = null;
    };
  }, [engine, mibWorkspacePreferences.autosaveDelayMs, selectedId]);

  const createBlank = useCallback(async () => {
    setBusy('Creating blank document…');
    try {
      const document = await engine.mibs.workspace.create({
        title: 'Untitled MIB',
        source: 'blank',
        text: EMPTY_SOURCE,
        origin: { createdIn: 'mib-workspace' },
      });
      setDocuments((current) => [...current, document]);
      setSelectedId(document.id);
      setMessage('Blank workspace created.');
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }, [engine]);

  const upload = useCallback(async () => {
    setBusy('Selecting MIB source…');
    try {
      const acquired = await fileImport.acquireFiles();
      const file = acquired.files[0];
      if (!file) {
        setMessage(
          'message' in acquired
            ? (acquired.message ?? 'No MIB source selected.')
            : 'No MIB source selected.',
        );
        return;
      }
      const decoded = decodeMibBytes(file.bytes);
      const document = await engine.mibs.workspace.create({
        title: file.name || 'Uploaded MIB',
        source: 'upload',
        text: decoded.text,
        origin: { name: file.name, encoding: decoded.encoding, relativePath: file.relativePath },
      });
      setDocuments((current) => [...current, document]);
      setSelectedId(document.id);
      setMessage(`Imported ${file.name} into a draft workspace.`);
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }, [engine, fileImport]);

  const createFromPastedUpload = useCallback(async () => {
    const text = uploadText;
    if (!text.trim()) return;
    setBusy('Creating uploaded draft…');
    try {
      const document = await engine.mibs.workspace.create({
        title: 'Pasted MIB',
        source: 'upload',
        text,
        origin: { name: 'pasted.mib', encoding: 'utf-8' },
      });
      setUploadText('');
      setDocuments((current) => [...current, document]);
      setSelectedId(document.id);
      setMessage('Pasted source added as a draft workspace.');
    } catch (cause) {
      setMessage(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }, [engine, uploadText]);

  const cloneModule = useCallback(
    async (moduleName: string) => {
      setBusy(`Cloning ${moduleName}…`);
      try {
        const source = await engine.mibs.source(moduleName);
        if (!source)
          throw new Error(
            'This bundled module has no editable retained source. Choose a user-loaded module.',
          );
        const document = await engine.mibs.workspace.clone({
          title: `Copy of ${moduleName}`,
          moduleName,
          text: source,
          origin: { clonedFromModule: moduleName },
        });
        setDocuments((current) => [...current, document]);
        setSelectedId(document.id);
        setMessage(`${moduleName} cloned into a draft workspace.`);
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
    async (compareWithConfirmed = false) => {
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
      setBusy(compareWithConfirmed ? 'Comparing with active source…' : 'Validating draft…');
      try {
        const model = modelRef.current;
        if (!model) return false;
        const flushed = await model.flush();
        if (!isCurrent()) return false;
        if (!['confirmed', 'success'].includes(flushed.state)) {
          setMessage('Wait for the draft to finish saving, or reconcile its remote state first.');
          return false;
        }
        const remote = await engine.mibs.workspace.get(documentId);
        const remoteHistory = await engine.mibs.workspace.history(documentId);
        if (!isCurrent()) return false;
        if (
          !remote?.draft ||
          remote.draft.revision !== flushed.draftRevision ||
          remote.draft.text !== flushed.draftText
        ) {
          setMessage('The remote draft changed. Reload it before validating this document.');
          return false;
        }
        const confirmedText = compareWithConfirmed
          ? remoteHistory.find(
              (revision) => revision.revision === remote.document.confirmedRevision,
            )?.text
          : undefined;
        const result =
          compareWithConfirmed && confirmedText !== undefined
            ? await engine.mibs.workspace.diff(documentId, confirmedText)
            : await engine.mibs.workspace.preview(documentId);
        if (!isCurrent()) return false;
        setPreview(result);
        setPreviewBinding({
          documentId,
          revision: flushed.draftRevision,
          text: flushed.draftText,
        });
        setMessage(
          result.state === 'success'
            ? 'Draft parsed successfully.'
            : 'Draft has parse problems; it cannot be activated.',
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
    [engine, selectedId],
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
      const confirmed = next.document.confirmedRevision
        ? (nextHistory.find((revision) => revision.revision === next.document.confirmedRevision) ??
          null)
        : null;
      modelRef.current?.dispose();
      const model = new MibEditorModel(
        editorSnapshotFromWorkspace(next.document, confirmed, next.draft),
        {
          saveDraft: async (text, expectedDraftRevision) => {
            const saved = await engine.mibs.workspace.saveDraft(documentId, {
              text,
              expectedDraftRevision,
            });
            if (documentId === selectedId && generation === viewGeneration.current) {
              setDocuments((current) =>
                current.map((document) => (document.id === saved.id ? saved : document)),
              );
            }
            return { draftRevision: saved.draftRevision };
          },
        },
        mibWorkspacePreferences.autosaveDelayMs,
      );
      modelRef.current = model;
      model.subscribe(setSnapshot);
      setRecord(next);
      setHistory(nextHistory);
      setSnapshot(model.snapshot());
      return true;
    } catch (cause) {
      if (documentId === selectedId && generation === viewGeneration.current)
        setMessage(errorMessage(cause));
      return false;
    }
  }, [engine, invalidatePreview, mibWorkspacePreferences.autosaveDelayMs, selectedId]);

  const reconcileRemote = useCallback(async () => {
    const documentId = selectedId;
    const model = modelRef.current;
    if (!documentId || !model || model.snapshot().state !== 'uncertain') return false;
    const generation = viewGeneration.current;
    setBusy('Reconciling remote save…');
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
        setMessage('Remote draft differs. Choose Reload remote draft to discard this local copy.');
      } else {
        setMessage('Remote save reconciled; the submitted draft is present on the server.');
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
  }, [engine, invalidatePreview, selectedId]);

  const activate = useCallback(
    async (alreadyConfirmed = false) => {
      const documentId = selectedId;
      const binding = previewBinding;
      const current = modelRef.current?.snapshot() ?? snapshot;
      if (!documentId || !preview?.activationToken || preview.state !== 'success' || !current)
        return;
      if (!binding || binding.documentId !== documentId || preview.document.id !== documentId) {
        setMessage('Validate the currently selected document before activating.');
        return;
      }
      if (
        !['confirmed', 'success'].includes(current.state) ||
        current.draftRevision !== binding.revision ||
        current.draftText !== binding.text ||
        preview.revision.revision !== binding.revision
      ) {
        setMessage('Resolve the editor state and validate the latest draft before activating.');
        return;
      }
      const confirmed =
        alreadyConfirmed ||
        (await confirmAction(
          'Activate MIB draft?',
          'This replaces the active user module atomically.',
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
        setMessage('The draft changed while confirming. Validate it again before activating.');
        return;
      }
      setBusy('Activating draft…');
      try {
        const next = await engine.mibs.workspace.activate(
          documentId,
          binding.revision,
          preview.activationToken,
        );
        if (documentId !== selectedId || operation !== operationSequence.current) return;
        setDocuments((current) =>
          current.map((document) => (document.id === next.id ? next : document)),
        );
        setMessage('Draft activated. The active catalog now uses this revision.');
        await reloadSelected();
      } catch (cause) {
        if (documentId === selectedId && operation === operationSequence.current)
          setMessage(
            `Activation failed safely; re-validate before retrying: ${errorMessage(cause)}`,
          );
      } finally {
        if (operation === operationSequence.current) setBusy(null);
      }
    },
    [engine, preview, previewBinding, reloadSelected, selectedId, snapshot],
  );

  const remove = useCallback(
    async (alreadyConfirmed = false) => {
      const documentId = selectedId;
      if (!documentId) return;
      const confirmed =
        alreadyConfirmed ||
        (await confirmAction(
          'Delete workspace?',
          'The draft and its server history will be removed.',
        ));
      if (!confirmed) return;
      const generation = viewGeneration.current;
      const operation = ++operationSequence.current;
      setBusy('Deleting workspace…');
      try {
        await engine.mibs.workspace.remove(documentId);
        if (documentId !== selectedId || generation !== viewGeneration.current) return;
        modelRef.current?.dispose();
        modelRef.current = null;
        const next = documents.filter((document) => document.id !== documentId);
        setDocuments(next);
        setSelectedId(next[0]?.id ?? null);
        setMessage('Workspace deleted.');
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
          'Restore MIB revision?',
          'The selected server revision will become the current draft.',
        ))
      )
        return;
      const generation = viewGeneration.current;
      const operation = ++operationSequence.current;
      setBusy(`Restoring revision ${revision}…`);
      try {
        const next = await engine.mibs.workspace.restore(
          documentId,
          revision,
          record.document.draftRevision,
        );
        if (documentId !== selectedId || generation !== viewGeneration.current) return;
        setMessage(`Revision ${revision} restored as a new draft.`);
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
    setBusy('Preparing source export…');
    try {
      const model = modelRef.current;
      if (!model) return;
      const flushed = await model.flush();
      if (
        documentId !== selectedId ||
        generation !== viewGeneration.current ||
        !['confirmed', 'success'].includes(flushed.state)
      ) {
        if (documentId === selectedId)
          setMessage('Wait for the draft to finish saving, or reconcile its remote state first.');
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
        `Export ready: ${exported.fileName} (${exported.byteLength.toLocaleString()} bytes).`,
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
            `Native editing is limited to ${gate.limitBytes.toLocaleString()} bytes; export or open this source on desktop.`,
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
    setMessage(
      'Open MIB Workspace on the desktop/appliance to edit sources above the native limit.',
    );
  }, []);

  const hasConfirmed = Boolean(
    record?.document.confirmedRevision &&
    history.some((revision) => revision.revision === record.document.confirmedRevision),
  );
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
        'Open MIB workspace',
        'MIB workspace',
        () => {
          setMessage('MIB workspace is open.');
          return true;
        },
        { keywords: ['mib', 'workspace', 'source', 'editor', 'open'] },
      ),
      keyboardAction(
        'mib-workspace:new',
        'New MIB workspace document',
        'MIB workspace',
        createBlank,
        { keywords: ['mib', 'workspace', 'new', 'blank'] },
      ),
      keyboardAction(
        'mib-workspace:clone-selected',
        'Clone selected loaded module',
        'MIB workspace',
        () => (cloneTarget ? cloneModule(cloneTarget.name) : undefined),
        {
          enabled: cloneTarget
            ? { value: true }
            : { value: false, reason: 'Load a user module before cloning it into a workspace.' },
        },
      ),
      keyboardAction(
        'mib-workspace:validate',
        'Validate MIB workspace draft',
        'MIB workspace',
        () => runPreview(),
        {
          enabled:
            selectedId && !editorBusy && !editorDisabled
              ? { value: true }
              : {
                  value: false,
                  reason: !selectedId
                    ? 'Select a workspace document first.'
                    : 'Wait for the draft save or reconcile its remote state first.',
                },
        },
      ),
      keyboardAction(
        'mib-workspace:compare-active',
        'Compare MIB draft with active revision',
        'MIB workspace',
        () => runPreview(true),
        {
          enabled:
            hasConfirmed && editorStable
              ? { value: true }
              : {
                  value: false,
                  reason: !hasConfirmed
                    ? 'Confirm this workspace once before comparing with active source.'
                    : 'Wait for the draft to finish saving before comparing.',
                },
        },
      ),
      keyboardAction(
        'mib-workspace:activate',
        'Activate validated MIB draft',
        'MIB workspace',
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
                  reason: 'Validate the latest draft successfully before activating.',
                },
          confirmation: {
            kind: 'remote',
            title: 'Activate MIB draft?',
            description: 'This replaces the active user module atomically.',
          },
        },
      ),
      keyboardAction(
        'mib-workspace:export',
        'Export MIB workspace source',
        'MIB workspace',
        exportSource,
        {
          enabled:
            selectedId && !editorBusy && !editorDisabled
              ? { value: true }
              : {
                  value: false,
                  reason: !selectedId
                    ? 'Select a workspace document first.'
                    : 'Wait for the draft save or reconcile its remote state first.',
                },
        },
      ),
      keyboardAction('mib-workspace:undo', 'Undo local MIB edit', 'MIB workspace', undoLocal, {
        enabled:
          snapshot && !editorDisabled
            ? { value: true }
            : { value: false, reason: 'Reconcile the remote editor state before editing.' },
      }),
      keyboardAction('mib-workspace:discard', 'Discard MIB draft', 'MIB workspace', discardDraft, {
        enabled:
          snapshot && !editorDisabled
            ? { value: true }
            : { value: false, reason: 'Reconcile the remote editor state before discarding.' },
      }),
      keyboardAction(
        'mib-workspace:reconcile',
        'Reconcile uncertain MIB save',
        'MIB workspace',
        reconcileRemote,
        {
          enabled:
            snapshot?.state === 'uncertain'
              ? { value: true }
              : { value: false, reason: 'No uncertain remote save needs reconciliation.' },
        },
      ),
      keyboardAction(
        'mib-workspace:restore',
        'Restore previous MIB revision',
        'MIB workspace',
        () => (restorableRevision === undefined ? undefined : restore(restorableRevision, true)),
        {
          enabled:
            restorableRevision === undefined
              ? { value: false, reason: 'No previous server revision is available.' }
              : editorBusy || editorDisabled
                ? { value: false, reason: 'Wait for the current editor operation to finish.' }
                : { value: true },
          confirmation: {
            kind: 'remote',
            title: 'Restore MIB revision?',
            description: 'The selected server revision will become the current draft.',
          },
        },
      ),
      keyboardAction(
        'mib-workspace:delete',
        'Delete MIB workspace document',
        'MIB workspace',
        () => remove(true),
        {
          enabled:
            selectedId && !editorBusy && !editorDisabled
              ? { value: true }
              : {
                  value: false,
                  reason: !selectedId
                    ? 'Select a workspace document first.'
                    : 'Reconcile the remote editor state before deleting.',
                },
          confirmation: {
            kind: 'destructive',
            title: 'Delete workspace?',
            description: 'The draft and its server history will be removed.',
          },
        },
      ),
    ],
    [
      activate,
      cloneModule,
      cloneTarget,
      createBlank,
      exportSource,
      hasConfirmed,
      discardDraft,
      editorBusy,
      editorDisabled,
      editorStable,
      preview?.activationToken,
      preview?.state,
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

  if (!documents.length) {
    return (
      <ScrollView contentContainerStyle={styles.emptyContent}>
        <Card>
          <SectionTitle>MIB source workspace</SectionTitle>
          <Text style={styles.heading}>Safely edit and validate source</Text>
          <Label tone="dim">
            Create a blank draft, upload a source, or paste SMI text. Invalid drafts never replace
            the active catalog.
          </Label>
          <View style={styles.actions}>
            <Button title="New blank document" small onPress={() => void createBlank()} />
            <Button title="Upload MIB" small variant="ghost" onPress={() => void upload()} />
          </View>
          <Field label="Paste source" value={uploadText} onChangeText={setUploadText} multiline />
          <Button
            title="Create from pasted source"
            small
            variant="ghost"
            disabled={!uploadText.trim()}
            onPress={() => void createFromPastedUpload()}
          />
        </Card>
        {busy ? <Label tone="dim">{busy}</Label> : null}
        {message ? <Label tone="warn">{message}</Label> : null}
        {onClose ? (
          <Button title="Back to catalog" small variant="ghost" onPress={onClose} />
        ) : null}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <SectionTitle>MIB source workspace</SectionTitle>
          <Text style={styles.heading}>Edit · validate · compare · activate</Text>
          <Label tone="dim">
            Draft text stays isolated until a successful preview and explicit confirmation.
          </Label>
        </View>
        <View style={styles.headerActions}>
          {onClose ? (
            <Button title="Back to catalog" small variant="ghost" onPress={onClose} />
          ) : null}
          <Pill
            text={`${documents.length} DOCUMENT${documents.length === 1 ? '' : 'S'}`}
            color={theme.kind.module}
          />
        </View>
      </View>

      <View style={[styles.columns, mode === 'compact' ? styles.compactColumns : null]}>
        <Card style={styles.documentPane}>
          <View style={styles.rowBetween}>
            <SectionTitle>Documents</SectionTitle>
            <Button title="New" small onPress={() => void createBlank()} />
          </View>
          <View style={styles.actions}>
            <Button title="Upload" small variant="ghost" onPress={() => void upload()} />
            <Button
              title="Paste"
              small
              variant="ghost"
              onPress={() => setUploadText((current) => current || '')}
            />
          </View>
          {documents.map((document) => (
            <Pressable
              key={document.id}
              accessibilityRole="button"
              accessibilityLabel={`Select ${document.title}`}
              accessibilityState={{ selected: document.id === selectedId }}
              onPress={() => setSelectedId(document.id)}
              style={({ pressed }) => [
                styles.documentRow,
                {
                  borderColor: theme.border,
                  backgroundColor:
                    document.id === selectedId || pressed ? theme.accentSoft : 'transparent',
                },
              ]}
            >
              <View style={styles.documentCopy}>
                <Text style={{ color: theme.text, fontWeight: '800' }}>{document.title}</Text>
                <Mono dim size={10}>
                  {document.moduleName ?? document.source} · draft r{document.draftRevision}
                </Mono>
              </View>
              {document.dirty ? (
                <Pill text="draft" color={theme.warn} />
              ) : (
                <Pill text="confirmed" color={theme.ok} />
              )}
            </Pressable>
          ))}
          {loadedModules.length > 0 ? (
            <View style={styles.cloneSection}>
              <SectionTitle>Clone loaded module</SectionTitle>
              <Label tone="dim" size={11}>
                User-loaded sources can be copied into an isolated draft.
              </Label>
              <View style={styles.actions}>
                {loadedModules
                  .filter((module) => !module.isBase)
                  .slice(0, 6)
                  .map((module) => (
                    <Button
                      key={module.name}
                      title={module.name}
                      small
                      variant="ghost"
                      onPress={() => void cloneModule(module.name)}
                    />
                  ))}
              </View>
            </View>
          ) : null}
        </Card>

        <View style={styles.editorPane}>
          {record && snapshot ? (
            <>
              <Card>
                <View style={styles.rowBetween}>
                  <View style={styles.headerCopy}>
                    <SectionTitle>{record.document.title}</SectionTitle>
                    <Mono dim size={10}>
                      confirmed r{snapshot.confirmedRevision} · draft r{snapshot.draftRevision} ·{' '}
                      {record.document.dirty ? 'unsaved changes' : 'clean'}
                    </Mono>
                  </View>
                  <Pill text={snapshot.state} color={theme[mibEditorStateTone(snapshot.state)]} />
                </View>
              </Card>
              <MibSourceEditor
                text={snapshot.draftText}
                onChangeText={handleEditorChange}
                syncState={snapshot.state}
                byteLength={utf8ByteLength(snapshot.draftText)}
                nativeLimitBytes={mibWorkspacePreferences.nativeEditorLimitBytes}
                disabled={editorDisabled}
                diagnostics={preview?.diagnostics.map(formatDiagnostic) ?? []}
                onUndo={undoLocal}
                onDiscard={discardDraft}
                onExport={() => void exportSource()}
                onOpenDesktop={openOnDesktop}
              />
              <Card>
                <SectionTitle>Actions</SectionTitle>
                <View style={styles.actions}>
                  <Button
                    title="Validate draft"
                    small
                    loading={busy === 'Validating draft…'}
                    disabled={editorBusy || editorDisabled}
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:validate')}
                  />
                  <Button
                    title="Compare with active"
                    small
                    variant="ghost"
                    disabled={!hasConfirmed || editorBusy || editorDisabled}
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:compare-active')}
                  />
                  <Button
                    title="Activate"
                    small
                    disabled={
                      !preview?.activationToken ||
                      preview.state !== 'success' ||
                      !previewBinding ||
                      previewBinding.documentId !== selectedId ||
                      previewBinding.revision !== snapshot.draftRevision ||
                      previewBinding.text !== snapshot.draftText ||
                      !['confirmed', 'success'].includes(snapshot.state)
                    }
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:activate')}
                  />
                  <Button
                    title="Export"
                    small
                    variant="ghost"
                    disabled={editorBusy || editorDisabled}
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:export')}
                  />
                  <Button
                    title="Undo local edit"
                    small
                    variant="ghost"
                    disabled={editorDisabled}
                    onPress={undoLocal}
                  />
                  <Button
                    title="Discard draft"
                    small
                    variant="ghost"
                    disabled={editorDisabled}
                    onPress={discardDraft}
                  />
                  {snapshot.state === 'uncertain' ? (
                    <Button
                      title="Reconcile remote save"
                      small
                      variant="ghost"
                      onPress={() => void reconcileRemote()}
                    />
                  ) : null}
                  {snapshot.state === 'conflict' ? (
                    <Button
                      title="Reload remote draft"
                      small
                      variant="ghost"
                      onPress={() => void reloadSelected()}
                    />
                  ) : null}
                  <Button
                    title="Delete"
                    small
                    variant="danger"
                    onPress={() => void dispatchWorkspaceAction('mib-workspace:delete')}
                  />
                </View>
                {!hasConfirmed ? (
                  <Label tone="dim" size={11}>
                    Compare with active becomes available after this workspace has one confirmed
                    revision.
                  </Label>
                ) : null}
                {snapshot.state === 'uncertain' ? (
                  <Label tone="warn" size={11}>
                    The last save outcome is uncertain. Reconcile before editing or retrying.
                  </Label>
                ) : null}
                {snapshot.state === 'conflict' ? (
                  <Label tone="error" size={11}>
                    A newer remote draft exists. Reconcile if this save may have succeeded, or
                    reload it before making another change.
                  </Label>
                ) : null}
              </Card>
              {uploadText !== '' ? (
                <Card>
                  <Field
                    label="Paste source to add"
                    value={uploadText}
                    onChangeText={setUploadText}
                    multiline
                  />
                  <Button
                    title="Create pasted workspace"
                    small
                    onPress={() => void createFromPastedUpload()}
                  />
                </Card>
              ) : null}
              <PreviewCard
                preview={preview}
                theme={theme}
                includeDescriptions={mibWorkspacePreferences.includeDescriptions}
              />
              <HistoryCard
                history={history.slice(-mibWorkspacePreferences.revisionRetention)}
                currentRevision={record.document.draftRevision}
                onRestore={(revision) => void restore(revision)}
              />
              <Card>
                <SectionTitle>Source state</SectionTitle>
                <Label tone="dim" size={11}>
                  {activeModule
                    ? `${activeModule.name} is loaded in the active catalog.`
                    : 'This draft is not currently associated with a loaded module.'}
                </Label>
                {snapshot.error ? (
                  <Label tone={snapshot.state === 'error' ? 'error' : 'warn'} size={11}>
                    {snapshot.error}
                  </Label>
                ) : null}
              </Card>
            </>
          ) : (
            <EmptyState title="Loading workspace" />
          )}
        </View>
      </View>
      {busy ? <Label tone="dim">{busy}</Label> : null}
      {message ? <Label tone="dim">{message}</Label> : null}
    </ScrollView>
  );
}

function PreviewCard({
  preview,
  theme,
  includeDescriptions,
}: {
  preview: MibWorkspacePreviewResult | null;
  theme: ReturnType<typeof useTheme>;
  includeDescriptions: boolean;
}) {
  if (!preview) return null;
  const symbols = preview.diff?.symbols ?? [];
  return (
    <Card>
      <View style={styles.rowBetween}>
        <SectionTitle>{preview.diff ? 'Semantic diff' : 'Preview'}</SectionTitle>
        <Pill text={preview.state} color={preview.state === 'success' ? theme.ok : theme.error} />
      </View>
      <Label tone="dim" size={11}>
        {preview.preview.modules.length
          ? `Modules: ${preview.preview.modules.join(', ')}`
          : 'No module parsed'}
      </Label>
      {preview.diff ? (
        symbols.length ? (
          symbols.slice(0, 80).map((symbol) => (
            <View key={symbol.key} style={styles.diffRow}>
              <Mono dim size={10}>
                {symbol.kind.toUpperCase()}
              </Mono>
              <Text style={[styles.diffKey, { color: theme.text }]}>{symbol.key}</Text>
              <View style={styles.diffChanges}>
                <Label tone="dim" size={10}>
                  {symbol.changes
                    .filter((change) => includeDescriptions || change.field !== 'description')
                    .map((change) => change.field)
                    .join(', ') || 'unchanged'}
                </Label>
              </View>
            </View>
          ))
        ) : (
          <Label tone="dim">No structural changes.</Label>
        )
      ) : null}
      {preview.lastSuccessfulPreview && preview.state === 'error' ? (
        <Label tone="warn" size={11}>
          The last successful preview remains available; the invalid draft cannot be activated.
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
  return (
    <Card>
      <SectionTitle>Server revision history</SectionTitle>
      <Label tone="dim" size={11}>
        Local Undo is separate from these immutable server revisions.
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
                <Mono size={11}>Revision {revision.revision}</Mono>
                <Label tone="dim" size={10}>
                  {revision.operation} · {new Date(revision.createdAt).toLocaleString()}
                </Label>
              </View>
              <Button
                title={revision.revision === currentRevision ? 'Current' : 'Restore'}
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
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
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
    diagnostic.line ? `line ${diagnostic.line}` : undefined,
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
    text: `${diagnostic.severity.toUpperCase()}${location ? ` · ${location}` : ''}: ${diagnostic.message}`,
  };
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 12, paddingBottom: 30, gap: 12 },
  emptyContent: { padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  headerCopy: { flex: 1, minWidth: 0, gap: 3 },
  headerActions: { alignItems: 'flex-end', gap: 6, maxWidth: '48%' },
  heading: { fontSize: 19, fontWeight: '800' },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  compactColumns: { flexDirection: 'column' },
  documentPane: { flex: 0.34, minWidth: 250, gap: 10 },
  editorPane: { flex: 1, minWidth: 0, gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  documentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    padding: 9,
    minHeight: 54,
  },
  documentCopy: { flex: 1, minWidth: 0, gap: 2 },
  cloneSection: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 6 },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 7,
    minWidth: 0,
  },
  diffKey: { flex: 1, minWidth: 0, flexShrink: 1 },
  diffChanges: { width: '30%', minWidth: 76, flexShrink: 1 },
  history: { maxHeight: 240 },
  historyContent: { gap: 6, paddingTop: 6 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
  },
});
