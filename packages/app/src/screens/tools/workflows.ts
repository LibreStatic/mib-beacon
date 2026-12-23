import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CiscoSnapshotOperationStatus,
  CiscoSnapshotProbeResult,
  CiscoSnapshotSummary,
  EngineAPI,
  SwitchMapOperationStatus,
  SwitchMapSnapshotSummary,
} from '@mibbeacon/core/client';
import type { CiscoSnapshotHandle } from '../../components/CiscoSnapshot';
import type { SwitchPortMapperHandle } from '../../components/SwitchPortMapper';
import { translateNow } from '../../i18n/runtime';
import { shareText } from '../../share-text';
import type { ToolContext, ToolSection } from './shared';

type WorkflowHistoryPhase = 'idle' | 'loading' | 'ready' | 'error';

interface WorkflowHistoryState<T> {
  agentId: string;
  phase: WorkflowHistoryPhase;
  snapshots: T[];
}

interface CiscoProbeState {
  agentId: string;
  phase: 'idle' | 'loading' | 'ready' | 'error';
  result: CiscoSnapshotProbeResult | null;
}

type CommandAvailability =
  { readonly value: true } | { readonly value: false; readonly reason: string };

const AVAILABLE_COMMAND: CommandAvailability = Object.freeze({ value: true });
const unavailableCommandAvailability = new Map<string, CommandAvailability>();

const commandAvailability = (reason?: string): CommandAvailability => {
  if (!reason) return AVAILABLE_COMMAND;
  const cached = unavailableCommandAvailability.get(reason);
  if (cached) return cached;
  const unavailable: CommandAvailability = Object.freeze({ value: false, reason });
  unavailableCommandAvailability.set(reason, unavailable);
  return unavailable;
};

const operationIsActive = (
  operation: SwitchMapOperationStatus | CiscoSnapshotOperationStatus | null,
): boolean => operation?.state === 'queued' || operation?.state === 'running';

/** State and command handlers for the Switch map and Cisco snapshot workflows. */
export function useWorkflowTools(
  { engine, ownsEngine, agents }: ToolContext,
  section: ToolSection,
) {
  const [switchMapAgentId, setSwitchMapAgentId] = useState('');
  const switchMapRef = useRef<SwitchPortMapperHandle>(null);
  const [switchMapMounted, setSwitchMapMounted] = useState(false);
  const [switchMapOperation, setSwitchMapOperation] = useState<SwitchMapOperationStatus | null>(
    null,
  );
  const [switchMapHistory, setSwitchMapHistory] = useState<
    WorkflowHistoryState<SwitchMapSnapshotSummary>
  >({ agentId: '', phase: 'idle', snapshots: [] });
  const [ciscoSnapshotAgentId, setCiscoSnapshotAgentId] = useState('');
  const ciscoSnapshotRef = useRef<CiscoSnapshotHandle>(null);
  const [ciscoSnapshotMounted, setCiscoSnapshotMounted] = useState(false);
  const [ciscoSnapshotOperation, setCiscoSnapshotOperation] =
    useState<CiscoSnapshotOperationStatus | null>(null);
  const [ciscoSnapshotHistory, setCiscoSnapshotHistory] = useState<
    WorkflowHistoryState<CiscoSnapshotSummary>
  >({ agentId: '', phase: 'idle', snapshots: [] });
  const [ciscoSnapshotProbe, setCiscoSnapshotProbe] = useState<CiscoProbeState>({
    agentId: '',
    phase: 'idle',
    result: null,
  });
  const [workflowCommandNotice, setWorkflowCommandNotice] = useState<string | null>(null);
  const switchMapAgentIdRef = useRef(switchMapAgentId);
  const ciscoSnapshotAgentIdRef = useRef(ciscoSnapshotAgentId);
  switchMapAgentIdRef.current = switchMapAgentId;
  ciscoSnapshotAgentIdRef.current = ciscoSnapshotAgentId;

  const captureSwitchMapRef = useCallback((handle: SwitchPortMapperHandle | null) => {
    switchMapRef.current = handle;
    setSwitchMapMounted(handle !== null);
  }, []);
  const captureCiscoSnapshotRef = useCallback((handle: CiscoSnapshotHandle | null) => {
    ciscoSnapshotRef.current = handle;
    setCiscoSnapshotMounted(handle !== null);
  }, []);

  const workflowEngine = useMemo<EngineAPI>(() => {
    const switchMap = engine.tools.switchMap;
    const cisco = engine.tools.cisco;
    return {
      ...engine,
      tools: {
        ...engine.tools,
        switchMap: {
          ...switchMap,
          start: async (input) => {
            const handle = await switchMap.start(input);
            if (ownsEngine()) {
              setSwitchMapOperation({
                handleId: handle.handleId,
                agentId: input.agentId,
                state: 'queued',
                rowsCollected: 0,
                truncated: false,
                startedAt: Date.now(),
              });
            }
            return handle;
          },
          status: async (handleId) => {
            const status = await switchMap.status(handleId);
            if (status && ownsEngine()) {
              setSwitchMapOperation((current) =>
                current && current.handleId !== handleId ? current : status,
              );
            }
            return status;
          },
          snapshots: {
            ...switchMap.snapshots,
            list: async (agentId) => {
              const requestedAgentId = agentId ?? switchMapAgentIdRef.current;
              const current = () =>
                ownsEngine() && switchMapAgentIdRef.current === requestedAgentId;
              if (current()) {
                setSwitchMapHistory({
                  agentId: requestedAgentId,
                  phase: 'loading',
                  snapshots: [],
                });
              }
              try {
                const snapshots = await switchMap.snapshots.list(agentId);
                if (current()) {
                  setSwitchMapHistory({
                    agentId: requestedAgentId,
                    phase: 'ready',
                    snapshots,
                  });
                }
                return snapshots;
              } catch (caught) {
                if (current()) {
                  setSwitchMapHistory({
                    agentId: requestedAgentId,
                    phase: 'error',
                    snapshots: [],
                  });
                }
                throw caught;
              }
            },
          },
        },
        cisco: {
          ...cisco,
          probe: async (input) => {
            const current = () => ownsEngine() && ciscoSnapshotAgentIdRef.current === input.agentId;
            if (current()) {
              setCiscoSnapshotProbe({
                agentId: input.agentId,
                phase: 'loading',
                result: null,
              });
            }
            try {
              const result = await cisco.probe(input);
              if (current()) {
                setCiscoSnapshotProbe({
                  agentId: input.agentId,
                  phase: 'ready',
                  result,
                });
              }
              return result;
            } catch (caught) {
              if (current()) {
                setCiscoSnapshotProbe({
                  agentId: input.agentId,
                  phase: 'error',
                  result: null,
                });
              }
              throw caught;
            }
          },
          start: async (input) => {
            const handle = await cisco.start(input);
            if (ownsEngine()) {
              setCiscoSnapshotOperation({
                handleId: handle.handleId,
                agentId: input.agentId,
                state: 'queued',
                startedAt: Date.now(),
              });
            }
            return handle;
          },
          status: async (handleId) => {
            const status = await cisco.status(handleId);
            if (status && ownsEngine()) {
              setCiscoSnapshotOperation((current) =>
                current && current.handleId !== handleId ? current : status,
              );
            }
            return status;
          },
          snapshots: {
            ...cisco.snapshots,
            list: async (agentId) => {
              const requestedAgentId = agentId ?? ciscoSnapshotAgentIdRef.current;
              const current = () =>
                ownsEngine() && ciscoSnapshotAgentIdRef.current === requestedAgentId;
              if (current()) {
                setCiscoSnapshotHistory({
                  agentId: requestedAgentId,
                  phase: 'loading',
                  snapshots: [],
                });
              }
              try {
                const snapshots = await cisco.snapshots.list(agentId);
                if (current()) {
                  setCiscoSnapshotHistory({
                    agentId: requestedAgentId,
                    phase: 'ready',
                    snapshots,
                  });
                }
                return snapshots;
              } catch (caught) {
                if (current()) {
                  setCiscoSnapshotHistory({
                    agentId: requestedAgentId,
                    phase: 'error',
                    snapshots: [],
                  });
                }
                throw caught;
              }
            },
          },
        },
      },
    };
  }, [engine, ownsEngine]);

  useEffect(() => {
    const operation = switchMapOperation;
    if (!operation || !operationIsActive(operation)) return;
    const handleId = operation.handleId;
    let current = true;
    const poll = () => {
      void engine.tools.switchMap
        .status(handleId)
        .then((status) => {
          if (!current || !ownsEngine()) return;
          setSwitchMapOperation((active) => (active?.handleId === handleId ? status : active));
        })
        .catch(() => undefined);
    };
    poll();
    const timer = setInterval(poll, 500);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [engine, ownsEngine, switchMapOperation?.handleId, switchMapOperation?.state]);

  useEffect(() => {
    const operation = ciscoSnapshotOperation;
    if (!operation || !operationIsActive(operation)) return;
    const handleId = operation.handleId;
    let current = true;
    const poll = () => {
      void engine.tools.cisco
        .status(handleId)
        .then((status) => {
          if (!current || !ownsEngine()) return;
          setCiscoSnapshotOperation((active) => (active?.handleId === handleId ? status : active));
        })
        .catch(() => undefined);
    };
    poll();
    const timer = setInterval(poll, 500);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [ciscoSnapshotOperation?.handleId, ciscoSnapshotOperation?.state, engine, ownsEngine]);

  useEffect(() => {
    if (!agents.some((agent) => agent.id === switchMapAgentId)) {
      setSwitchMapAgentId(agents[0]?.id ?? '');
    }
    if (!agents.some((agent) => agent.id === ciscoSnapshotAgentId)) {
      setCiscoSnapshotAgentId(agents[0]?.id ?? '');
    }
  }, [agents, ciscoSnapshotAgentId, switchMapAgentId]);

  useEffect(() => {
    setSwitchMapHistory((current) =>
      current.agentId === switchMapAgentId
        ? current
        : { agentId: switchMapAgentId, phase: 'idle', snapshots: [] },
    );
    setWorkflowCommandNotice(null);
  }, [switchMapAgentId]);

  useEffect(() => {
    setCiscoSnapshotHistory((current) =>
      current.agentId === ciscoSnapshotAgentId
        ? current
        : { agentId: ciscoSnapshotAgentId, phase: 'idle', snapshots: [] },
    );
    setCiscoSnapshotProbe((current) =>
      current.agentId === ciscoSnapshotAgentId
        ? current
        : { agentId: ciscoSnapshotAgentId, phase: 'idle', result: null },
    );
    setWorkflowCommandNotice(null);
  }, [ciscoSnapshotAgentId]);

  const requireSwitchMapWorkflow = useCallback((): SwitchPortMapperHandle => {
    const workflow = switchMapRef.current;
    if (!workflow) throw new Error(translateNow('toolScreens.openSwitchSection'));
    return workflow;
  }, []);
  const requireCiscoSnapshotWorkflow = useCallback((): CiscoSnapshotHandle => {
    const workflow = ciscoSnapshotRef.current;
    if (!workflow) throw new Error(translateNow('toolScreens.openCiscoSection'));
    return workflow;
  }, []);

  const startSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    if (!switchMapAgentId) throw new Error(translateNow('toolScreens.agentFirst'));
    if (operationIsActive(switchMapOperation)) {
      throw new Error(translateNow('toolScreens.switchRunning'));
    }
    await requireSwitchMapWorkflow().start();
  }, [ownsEngine, requireSwitchMapWorkflow, switchMapAgentId, switchMapOperation]);
  const cancelSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    const operation = switchMapOperation;
    if (!operation || !operationIsActive(operation)) {
      throw new Error(translateNow('toolScreens.noSwitchRunning'));
    }
    requireSwitchMapWorkflow();
    await engine.tools.switchMap.cancel(operation.handleId);
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineChangedCancel'));
    setWorkflowCommandNotice(translateNow('toolScreens.switchCancelRequested'));
  }, [engine, ownsEngine, requireSwitchMapWorkflow, switchMapOperation]);
  const compareSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    if (
      switchMapHistory.agentId !== switchMapAgentId ||
      switchMapHistory.phase !== 'ready' ||
      switchMapHistory.snapshots.length < 2
    ) {
      throw new Error(translateNow('toolScreens.twoSwitchSnapshots'));
    }
    requireSwitchMapWorkflow();
    const [latest, previous] = switchMapHistory.snapshots;
    const diff = await engine.tools.switchMap.diff(previous!.id, latest!.id);
    if (!ownsEngine() || switchMapAgentIdRef.current !== switchMapHistory.agentId) {
      throw new Error(translateNow('toolScreens.switchSelectionChangedCompare'));
    }
    setWorkflowCommandNotice(translateNow('toolScreens.switchCompared', { count: diff.length }));
  }, [engine, ownsEngine, requireSwitchMapWorkflow, switchMapAgentId, switchMapHistory]);
  const exportSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    if (
      switchMapHistory.agentId !== switchMapAgentId ||
      switchMapHistory.phase !== 'ready' ||
      !switchMapHistory.snapshots.length
    ) {
      throw new Error(translateNow('toolScreens.switchExportNeeds'));
    }
    requireSwitchMapWorkflow();
    const latest = switchMapHistory.snapshots[0]!;
    const message = await engine.tools.switchMap.export(latest.id, 'csv');
    if (!ownsEngine() || switchMapAgentIdRef.current !== switchMapHistory.agentId) {
      throw new Error(translateNow('toolScreens.switchSelectionChangedExport'));
    }
    await shareText(message, 'switch-map.csv');
    if (ownsEngine()) setWorkflowCommandNotice(translateNow('toolScreens.switchExportShared'));
  }, [engine, ownsEngine, requireSwitchMapWorkflow, switchMapAgentId, switchMapHistory]);
  const focusSwitchMapFilterFromCommand = useCallback(() => {
    if (!switchMapAgentId) throw new Error(translateNow('toolScreens.agentFirst'));
    requireSwitchMapWorkflow().focusFilter();
  }, [requireSwitchMapWorkflow, switchMapAgentId]);

  const probeCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    if (!ciscoSnapshotAgentId) throw new Error(translateNow('toolScreens.agentFirst'));
    if (operationIsActive(ciscoSnapshotOperation)) {
      throw new Error(translateNow('toolScreens.ciscoRunning'));
    }
    if (
      ciscoSnapshotProbe.agentId === ciscoSnapshotAgentId &&
      ciscoSnapshotProbe.phase === 'loading'
    ) {
      throw new Error(translateNow('toolScreens.ciscoProbeRunning'));
    }
    await requireCiscoSnapshotWorkflow().probe();
  }, [
    ciscoSnapshotAgentId,
    ciscoSnapshotOperation,
    ciscoSnapshotProbe,
    ownsEngine,
    requireCiscoSnapshotWorkflow,
  ]);
  const startCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    if (!ciscoSnapshotAgentId) throw new Error(translateNow('toolScreens.agentFirst'));
    if (operationIsActive(ciscoSnapshotOperation)) {
      throw new Error(translateNow('toolScreens.ciscoRunning'));
    }
    if (
      ciscoSnapshotProbe.agentId !== ciscoSnapshotAgentId ||
      ciscoSnapshotProbe.phase !== 'ready'
    ) {
      throw new Error(translateNow('toolScreens.probeFirst'));
    }
    if (!ciscoSnapshotProbe.result?.detection.isCiscoEnterprise) {
      throw new Error(translateNow('toolScreens.notCisco'));
    }
    await requireCiscoSnapshotWorkflow().start();
  }, [
    ciscoSnapshotAgentId,
    ciscoSnapshotOperation,
    ciscoSnapshotProbe,
    ownsEngine,
    requireCiscoSnapshotWorkflow,
  ]);
  const cancelCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    const operation = ciscoSnapshotOperation;
    if (!operation || !operationIsActive(operation)) {
      throw new Error(translateNow('toolScreens.noCisco'));
    }
    requireCiscoSnapshotWorkflow();
    await engine.tools.cisco.cancel(operation.handleId);
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineChangedCancel'));
    setWorkflowCommandNotice(translateNow('toolScreens.ciscoCancelRequested'));
  }, [ciscoSnapshotOperation, engine, ownsEngine, requireCiscoSnapshotWorkflow]);
  const compareCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    if (
      ciscoSnapshotHistory.agentId !== ciscoSnapshotAgentId ||
      ciscoSnapshotHistory.phase !== 'ready' ||
      ciscoSnapshotHistory.snapshots.length < 2
    ) {
      throw new Error(translateNow('toolScreens.twoCisco'));
    }
    requireCiscoSnapshotWorkflow();
    const [latest, previous] = ciscoSnapshotHistory.snapshots;
    await engine.tools.cisco.diff(previous!.id, latest!.id);
    if (!ownsEngine() || ciscoSnapshotAgentIdRef.current !== ciscoSnapshotHistory.agentId) {
      throw new Error(translateNow('toolScreens.ciscoSelectionChangedCompare'));
    }
    setWorkflowCommandNotice(translateNow('toolScreens.ciscoCompared'));
  }, [
    ciscoSnapshotAgentId,
    ciscoSnapshotHistory,
    engine,
    ownsEngine,
    requireCiscoSnapshotWorkflow,
  ]);
  const exportCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error(translateNow('toolScreens.engineNotReady'));
    if (
      ciscoSnapshotHistory.agentId !== ciscoSnapshotAgentId ||
      ciscoSnapshotHistory.phase !== 'ready' ||
      !ciscoSnapshotHistory.snapshots.length
    ) {
      throw new Error(translateNow('toolScreens.ciscoExportNeeds'));
    }
    requireCiscoSnapshotWorkflow();
    const latest = ciscoSnapshotHistory.snapshots[0]!;
    const message = await engine.tools.cisco.export(latest.id, 'json');
    if (!ownsEngine() || ciscoSnapshotAgentIdRef.current !== ciscoSnapshotHistory.agentId) {
      throw new Error(translateNow('toolScreens.ciscoSelectionChangedExport'));
    }
    await shareText(message, 'cisco-snapshot.json');
    if (ownsEngine()) setWorkflowCommandNotice(translateNow('toolScreens.ciscoExportShared'));
  }, [
    ciscoSnapshotAgentId,
    ciscoSnapshotHistory,
    engine,
    ownsEngine,
    requireCiscoSnapshotWorkflow,
  ]);
  const focusCiscoSnapshotFilterFromCommand = useCallback(() => {
    if (!ciscoSnapshotAgentId) throw new Error(translateNow('toolScreens.agentFirst'));
    requireCiscoSnapshotWorkflow().focusFilter();
  }, [ciscoSnapshotAgentId, requireCiscoSnapshotWorkflow]);
  const ownsCurrentEngine = ownsEngine();
  const switchMapMountReason = !switchMapMounted
    ? section === 'switch-map'
      ? translateNow('toolScreens.waitSwitchMount')
      : translateNow('toolScreens.openSwitchFirst')
    : undefined;
  const switchMapTargetReason =
    switchMapMountReason ??
    (!switchMapAgentId ? translateNow('toolScreens.agentFirst') : undefined);
  const switchMapRemoteReason =
    switchMapTargetReason ??
    (!ownsCurrentEngine ? translateNow('toolScreens.engineNotReady') : undefined);
  const switchMapHistoryReason =
    switchMapHistory.agentId !== switchMapAgentId ||
    switchMapHistory.phase === 'idle' ||
    switchMapHistory.phase === 'loading'
      ? translateNow('toolScreens.switchHistoryLoading')
      : switchMapHistory.phase === 'error'
        ? translateNow('toolScreens.switchHistoryFailed')
        : undefined;
  const switchMapStartAvailability = commandAvailability(
    switchMapRemoteReason ??
      (operationIsActive(switchMapOperation)
        ? translateNow('toolScreens.switchRunning')
        : undefined),
  );
  const switchMapCancelAvailability = commandAvailability(
    switchMapRemoteReason ??
      (!operationIsActive(switchMapOperation)
        ? translateNow('toolScreens.noSwitchRunning')
        : undefined),
  );
  const switchMapCompareAvailability = commandAvailability(
    switchMapRemoteReason ??
      switchMapHistoryReason ??
      (switchMapHistory.snapshots.length < 2
        ? 'At least two switch map snapshots are required.'
        : undefined),
  );
  const switchMapExportAvailability = commandAvailability(
    switchMapRemoteReason ??
      switchMapHistoryReason ??
      (!switchMapHistory.snapshots.length
        ? translateNow('toolScreens.switchExportNeeds')
        : undefined),
  );
  const switchMapFilterAvailability = commandAvailability(switchMapTargetReason);

  const ciscoSnapshotMountReason = !ciscoSnapshotMounted
    ? section === 'cisco'
      ? translateNow('toolScreens.waitCiscoMount')
      : translateNow('toolScreens.openCiscoFirst')
    : undefined;
  const ciscoSnapshotTargetReason =
    ciscoSnapshotMountReason ??
    (!ciscoSnapshotAgentId ? translateNow('toolScreens.agentFirst') : undefined);
  const ciscoSnapshotRemoteReason =
    ciscoSnapshotTargetReason ??
    (!ownsCurrentEngine ? translateNow('toolScreens.engineNotReady') : undefined);
  const ciscoSnapshotHistoryReason =
    ciscoSnapshotHistory.agentId !== ciscoSnapshotAgentId ||
    ciscoSnapshotHistory.phase === 'idle' ||
    ciscoSnapshotHistory.phase === 'loading'
      ? translateNow('toolScreens.ciscoHistoryLoading')
      : ciscoSnapshotHistory.phase === 'error'
        ? translateNow('toolScreens.ciscoHistoryFailed')
        : undefined;
  const ciscoSnapshotActive = operationIsActive(ciscoSnapshotOperation);
  const ciscoSnapshotProbeAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      (ciscoSnapshotActive
        ? translateNow('toolScreens.ciscoRunning')
        : ciscoSnapshotProbe.agentId === ciscoSnapshotAgentId &&
            ciscoSnapshotProbe.phase === 'loading'
          ? translateNow('toolScreens.ciscoProbeRunning')
          : undefined),
  );
  const ciscoSnapshotStartAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      (ciscoSnapshotActive
        ? translateNow('toolScreens.ciscoRunning')
        : ciscoSnapshotProbe.agentId !== ciscoSnapshotAgentId ||
            ciscoSnapshotProbe.phase !== 'ready'
          ? translateNow('toolScreens.probeFirst')
          : !ciscoSnapshotProbe.result?.detection.isCiscoEnterprise
            ? translateNow('toolScreens.notCisco')
            : undefined),
  );
  const ciscoSnapshotCancelAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      (!ciscoSnapshotActive ? translateNow('toolScreens.noCisco') : undefined),
  );
  const ciscoSnapshotCompareAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      ciscoSnapshotHistoryReason ??
      (ciscoSnapshotHistory.snapshots.length < 2
        ? translateNow('toolScreens.twoCisco')
        : undefined),
  );
  const ciscoSnapshotExportAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      ciscoSnapshotHistoryReason ??
      (!ciscoSnapshotHistory.snapshots.length
        ? translateNow('toolScreens.ciscoExportNeeds')
        : undefined),
  );
  const ciscoSnapshotFilterAvailability = commandAvailability(ciscoSnapshotTargetReason);

  return {
    switchMapRef,
    captureSwitchMapRef,
    captureCiscoSnapshotRef,
    workflowEngine,
    switchMapAgentId,
    setSwitchMapAgentId,
    ciscoSnapshotAgentId,
    setCiscoSnapshotAgentId,
    workflowCommandNotice,
    setWorkflowCommandNotice,
    startSwitchMapFromCommand,
    cancelSwitchMapFromCommand,
    compareSwitchMapFromCommand,
    exportSwitchMapFromCommand,
    focusSwitchMapFilterFromCommand,
    probeCiscoSnapshotFromCommand,
    startCiscoSnapshotFromCommand,
    cancelCiscoSnapshotFromCommand,
    compareCiscoSnapshotFromCommand,
    exportCiscoSnapshotFromCommand,
    focusCiscoSnapshotFilterFromCommand,
    switchMapStartAvailability,
    switchMapCancelAvailability,
    switchMapCompareAvailability,
    switchMapExportAvailability,
    switchMapFilterAvailability,
    ciscoSnapshotProbeAvailability,
    ciscoSnapshotStartAvailability,
    ciscoSnapshotCancelAvailability,
    ciscoSnapshotCompareAvailability,
    ciscoSnapshotExportAvailability,
    ciscoSnapshotFilterAvailability,
  };
}
