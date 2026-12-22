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
    if (!workflow) throw new Error('Open the Switch map section before using this command.');
    return workflow;
  }, []);
  const requireCiscoSnapshotWorkflow = useCallback((): CiscoSnapshotHandle => {
    const workflow = ciscoSnapshotRef.current;
    if (!workflow) throw new Error('Open the Cisco snapshot section before using this command.');
    return workflow;
  }, []);

  const startSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    if (!switchMapAgentId) throw new Error('Choose a saved agent first.');
    if (operationIsActive(switchMapOperation)) {
      throw new Error('A switch map collection is already running.');
    }
    await requireSwitchMapWorkflow().start();
  }, [ownsEngine, requireSwitchMapWorkflow, switchMapAgentId, switchMapOperation]);
  const cancelSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    const operation = switchMapOperation;
    if (!operation || !operationIsActive(operation)) {
      throw new Error('No switch map collection is running.');
    }
    requireSwitchMapWorkflow();
    await engine.tools.switchMap.cancel(operation.handleId);
    if (!ownsEngine()) throw new Error('The engine connection changed during cancellation.');
    setWorkflowCommandNotice('Switch map cancellation requested.');
  }, [engine, ownsEngine, requireSwitchMapWorkflow, switchMapOperation]);
  const compareSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    if (
      switchMapHistory.agentId !== switchMapAgentId ||
      switchMapHistory.phase !== 'ready' ||
      switchMapHistory.snapshots.length < 2
    ) {
      throw new Error('At least two switch map snapshots are required.');
    }
    requireSwitchMapWorkflow();
    const [latest, previous] = switchMapHistory.snapshots;
    const diff = await engine.tools.switchMap.diff(previous!.id, latest!.id);
    if (!ownsEngine() || switchMapAgentIdRef.current !== switchMapHistory.agentId) {
      throw new Error('The switch map selection changed before comparison completed.');
    }
    setWorkflowCommandNotice(
      `Compared the latest switch map snapshots: ${diff.length} changed row${diff.length === 1 ? '' : 's'}.`,
    );
  }, [engine, ownsEngine, requireSwitchMapWorkflow, switchMapAgentId, switchMapHistory]);
  const exportSwitchMapFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    if (
      switchMapHistory.agentId !== switchMapAgentId ||
      switchMapHistory.phase !== 'ready' ||
      !switchMapHistory.snapshots.length
    ) {
      throw new Error('A saved switch map snapshot is required for export.');
    }
    requireSwitchMapWorkflow();
    const latest = switchMapHistory.snapshots[0]!;
    const message = await engine.tools.switchMap.export(latest.id, 'csv');
    if (!ownsEngine() || switchMapAgentIdRef.current !== switchMapHistory.agentId) {
      throw new Error('The switch map selection changed before export completed.');
    }
    await shareText(message, 'switch-map.csv');
    if (ownsEngine()) setWorkflowCommandNotice('Shared the latest switch map CSV export.');
  }, [engine, ownsEngine, requireSwitchMapWorkflow, switchMapAgentId, switchMapHistory]);
  const focusSwitchMapFilterFromCommand = useCallback(() => {
    if (!switchMapAgentId) throw new Error('Choose a saved agent first.');
    requireSwitchMapWorkflow().focusFilter();
  }, [requireSwitchMapWorkflow, switchMapAgentId]);

  const probeCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    if (!ciscoSnapshotAgentId) throw new Error('Choose a saved agent first.');
    if (operationIsActive(ciscoSnapshotOperation)) {
      throw new Error('A Cisco snapshot is already running.');
    }
    if (
      ciscoSnapshotProbe.agentId === ciscoSnapshotAgentId &&
      ciscoSnapshotProbe.phase === 'loading'
    ) {
      throw new Error('A Cisco capability probe is already running.');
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
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    if (!ciscoSnapshotAgentId) throw new Error('Choose a saved agent first.');
    if (operationIsActive(ciscoSnapshotOperation)) {
      throw new Error('A Cisco snapshot is already running.');
    }
    if (
      ciscoSnapshotProbe.agentId !== ciscoSnapshotAgentId ||
      ciscoSnapshotProbe.phase !== 'ready'
    ) {
      throw new Error('Probe the selected Cisco target first.');
    }
    if (!ciscoSnapshotProbe.result?.detection.isCiscoEnterprise) {
      throw new Error('The selected target is not a Cisco Enterprise device.');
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
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    const operation = ciscoSnapshotOperation;
    if (!operation || !operationIsActive(operation)) {
      throw new Error('No Cisco snapshot is running.');
    }
    requireCiscoSnapshotWorkflow();
    await engine.tools.cisco.cancel(operation.handleId);
    if (!ownsEngine()) throw new Error('The engine connection changed during cancellation.');
    setWorkflowCommandNotice('Cisco snapshot cancellation requested.');
  }, [ciscoSnapshotOperation, engine, ownsEngine, requireCiscoSnapshotWorkflow]);
  const compareCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    if (
      ciscoSnapshotHistory.agentId !== ciscoSnapshotAgentId ||
      ciscoSnapshotHistory.phase !== 'ready' ||
      ciscoSnapshotHistory.snapshots.length < 2
    ) {
      throw new Error('At least two Cisco snapshots are required.');
    }
    requireCiscoSnapshotWorkflow();
    const [latest, previous] = ciscoSnapshotHistory.snapshots;
    await engine.tools.cisco.diff(previous!.id, latest!.id);
    if (!ownsEngine() || ciscoSnapshotAgentIdRef.current !== ciscoSnapshotHistory.agentId) {
      throw new Error('The Cisco snapshot selection changed before comparison completed.');
    }
    setWorkflowCommandNotice('Compared the latest two Cisco snapshots.');
  }, [
    ciscoSnapshotAgentId,
    ciscoSnapshotHistory,
    engine,
    ownsEngine,
    requireCiscoSnapshotWorkflow,
  ]);
  const exportCiscoSnapshotFromCommand = useCallback(async () => {
    if (!ownsEngine()) throw new Error('The engine connection is not ready.');
    if (
      ciscoSnapshotHistory.agentId !== ciscoSnapshotAgentId ||
      ciscoSnapshotHistory.phase !== 'ready' ||
      !ciscoSnapshotHistory.snapshots.length
    ) {
      throw new Error('A saved Cisco snapshot is required for export.');
    }
    requireCiscoSnapshotWorkflow();
    const latest = ciscoSnapshotHistory.snapshots[0]!;
    const message = await engine.tools.cisco.export(latest.id, 'json');
    if (!ownsEngine() || ciscoSnapshotAgentIdRef.current !== ciscoSnapshotHistory.agentId) {
      throw new Error('The Cisco snapshot selection changed before export completed.');
    }
    await shareText(message, 'cisco-snapshot.json');
    if (ownsEngine()) setWorkflowCommandNotice('Shared the latest Cisco snapshot JSON export.');
  }, [
    ciscoSnapshotAgentId,
    ciscoSnapshotHistory,
    engine,
    ownsEngine,
    requireCiscoSnapshotWorkflow,
  ]);
  const focusCiscoSnapshotFilterFromCommand = useCallback(() => {
    if (!ciscoSnapshotAgentId) throw new Error('Choose a saved agent first.');
    requireCiscoSnapshotWorkflow().focusFilter();
  }, [ciscoSnapshotAgentId, requireCiscoSnapshotWorkflow]);
  const ownsCurrentEngine = ownsEngine();
  const switchMapMountReason = !switchMapMounted
    ? section === 'switch-map'
      ? 'Wait for the Switch map workflow to finish mounting.'
      : 'Open the Switch map section first.'
    : undefined;
  const switchMapTargetReason =
    switchMapMountReason ?? (!switchMapAgentId ? 'Choose a saved agent first.' : undefined);
  const switchMapRemoteReason =
    switchMapTargetReason ??
    (!ownsCurrentEngine ? 'The engine connection is not ready.' : undefined);
  const switchMapHistoryReason =
    switchMapHistory.agentId !== switchMapAgentId ||
    switchMapHistory.phase === 'idle' ||
    switchMapHistory.phase === 'loading'
      ? 'Switch map snapshot history is still loading.'
      : switchMapHistory.phase === 'error'
        ? 'Switch map snapshot history could not be loaded.'
        : undefined;
  const switchMapStartAvailability = commandAvailability(
    switchMapRemoteReason ??
      (operationIsActive(switchMapOperation)
        ? 'A switch map collection is already running.'
        : undefined),
  );
  const switchMapCancelAvailability = commandAvailability(
    switchMapRemoteReason ??
      (!operationIsActive(switchMapOperation) ? 'No switch map collection is running.' : undefined),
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
        ? 'A saved switch map snapshot is required for export.'
        : undefined),
  );
  const switchMapFilterAvailability = commandAvailability(switchMapTargetReason);

  const ciscoSnapshotMountReason = !ciscoSnapshotMounted
    ? section === 'cisco'
      ? 'Wait for the Cisco snapshot workflow to finish mounting.'
      : 'Open the Cisco snapshot section first.'
    : undefined;
  const ciscoSnapshotTargetReason =
    ciscoSnapshotMountReason ?? (!ciscoSnapshotAgentId ? 'Choose a saved agent first.' : undefined);
  const ciscoSnapshotRemoteReason =
    ciscoSnapshotTargetReason ??
    (!ownsCurrentEngine ? 'The engine connection is not ready.' : undefined);
  const ciscoSnapshotHistoryReason =
    ciscoSnapshotHistory.agentId !== ciscoSnapshotAgentId ||
    ciscoSnapshotHistory.phase === 'idle' ||
    ciscoSnapshotHistory.phase === 'loading'
      ? 'Cisco snapshot history is still loading.'
      : ciscoSnapshotHistory.phase === 'error'
        ? 'Cisco snapshot history could not be loaded.'
        : undefined;
  const ciscoSnapshotActive = operationIsActive(ciscoSnapshotOperation);
  const ciscoSnapshotProbeAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      (ciscoSnapshotActive
        ? 'A Cisco snapshot is already running.'
        : ciscoSnapshotProbe.agentId === ciscoSnapshotAgentId &&
            ciscoSnapshotProbe.phase === 'loading'
          ? 'A Cisco capability probe is already running.'
          : undefined),
  );
  const ciscoSnapshotStartAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      (ciscoSnapshotActive
        ? 'A Cisco snapshot is already running.'
        : ciscoSnapshotProbe.agentId !== ciscoSnapshotAgentId ||
            ciscoSnapshotProbe.phase !== 'ready'
          ? 'Probe the selected Cisco target first.'
          : !ciscoSnapshotProbe.result?.detection.isCiscoEnterprise
            ? 'The selected target is not a Cisco Enterprise device.'
            : undefined),
  );
  const ciscoSnapshotCancelAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      (!ciscoSnapshotActive ? 'No Cisco snapshot is running.' : undefined),
  );
  const ciscoSnapshotCompareAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      ciscoSnapshotHistoryReason ??
      (ciscoSnapshotHistory.snapshots.length < 2
        ? 'At least two Cisco snapshots are required.'
        : undefined),
  );
  const ciscoSnapshotExportAvailability = commandAvailability(
    ciscoSnapshotRemoteReason ??
      ciscoSnapshotHistoryReason ??
      (!ciscoSnapshotHistory.snapshots.length
        ? 'A saved Cisco snapshot is required for export.'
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
