import type { StorageAdapter, Transport } from '@mibbeacon/transport';
import type { MibStore } from '@mibbeacon/smi';
import type { DecodedVarbind, AgentSpec } from '../snmp/types';
import type {
  DiscoveryCredential,
  DiscoveryResult,
  AutomationAction,
  PollChart,
  PollSample,
  PollSeries,
  PollSeriesDraft,
  PollWatch,
  PatternTraceEvent,
  PatternTraceEventStatus,
  PatternTraceMode,
  PatternTraceSession,
  PatternTraceSessionStatus,
  PatternTraceStartResult,
  PortViewRow,
  ToolsAPI,
  WalkDiffRow,
  SwitchMapOperationStatus,
  CiscoSnapshotOperationStatus,
  CiscoSnapshotStartInput,
} from '../api/engine-api';
import type { EventBus } from '../events';
import type { AgentStore } from '../db/agent-store';
import type { QueryArtifactStore } from '../db/query-artifact-store';
import { SnmpSession } from '../snmp/session';
import { derivePollValue, interfaceUtilization, summarizeSamples } from './math';
import {
  alignTableIndexes,
  diffWalks,
  parseNumericSnmpwalk,
  parseNumericSnmpwalkDetailed,
  type WalkValue,
} from './diff';
import { expandIpv4Target } from './discovery';
import { buildPingArgs, parsePingSummary } from './reachability';
import type { PacketTraceEvent } from '../packet-trace';
import {
  isPatternTraceColor,
  MAX_PATTERN_TRACE_IN_FLIGHT,
  patternHitTimes,
  validatePatternTraceWindow,
} from './pattern-trace';
import type { WatchActionTransition } from '../automation/watch-actions';
import { SWITCH_MAP_ROOT_SOURCES, SwitchMapCollectionService, type SwitchMapRoot, type SwitchMapWalkClient } from './switch-map/service';
import { normalizeCollectedSwitchMapTables } from './switch-map/normalize';
import { diffSwitchMaps, exportSwitchMapCsv, exportSwitchMapJson } from './switch-map/diff';
import { SwitchMapStore } from '../db/switch-map-store';
import { CiscoSnapshotStore } from '../db/cisco-snapshot-store';
import { collectCiscoSnapshot } from './cisco-snapshot/collectors';
import { probeCiscoSnapshot } from './cisco-snapshot/probes';
import {
  diffCiscoSnapshots,
  exportCiscoSnapshotCsv,
  exportCiscoSnapshotJson,
  exportCiscoSnapshotMarkdown,
} from './cisco-snapshot/diff';
import type { CiscoSnapshotProbeClient } from './cisco-snapshot/types';

interface PollSeriesRow {
  id: string;
  name: string;
  agent_id: string;
  oid: string;
  interval_ms: number;
  mode: PollSeries['mode'];
  counter_bits: 32 | 64;
  retention: number;
  paused: number;
  error_count: number;
  next_due_at: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
}

interface PollSampleRow {
  id: number;
  series_id: string;
  sampled_at: number;
  raw_value: string;
  value: number | null;
  type_name: string | null;
}

interface PatternTraceSessionRow {
  id: string;
  request_id: string | null;
  request_intent_json: string | null;
  operation_handle_id: string | null;
  name: string;
  mode: PatternTraceMode;
  series_ids_json: string;
  chart_id: string | null;
  cadence_ms: number;
  start_at: number;
  end_at: number;
  color: string;
  status: PatternTraceSessionStatus;
  created_at: number;
  updated_at: number;
}

interface PatternTraceEventRow {
  id: number;
  session_id: string;
  series_id: string;
  hit_index: number;
  hit_at: number;
  elapsed_ms: number;
  latency_ms: number | null;
  status: PatternTraceEventStatus;
  error_message: string | null;
}

interface SwitchMapOperationRecord {
  controller: AbortController;
  status: SwitchMapOperationStatus;
}

interface CiscoSnapshotOperationRecord {
  controller: AbortController;
  status: CiscoSnapshotOperationStatus;
}

function parseActions(serialized: string | null | undefined): AutomationAction[] {
  if (!serialized) return [];
  try {
    const value = JSON.parse(serialized) as unknown;
    return Array.isArray(value) ? (value as AutomationAction[]) : [];
  } catch {
    return [];
  }
}

function validateWatchActions(actions: readonly AutomationAction[]): void {
  const ids = new Set<string>();
  for (const action of actions) {
    if (!action.id.trim()) throw new Error('Watch actions require stable IDs');
    if (ids.has(action.id)) throw new Error(`Duplicate watch action ID: ${action.id}`);
    ids.add(action.id);
  }
}

export class ToolService {
  readonly api: ToolsAPI;
  private readonly pollTimers = new Map<string, ReturnType<typeof setInterval>>();
  private readonly pollInFlight = new Set<string>();
  private readonly operations = new Map<string, AbortController>();
  private readonly patternOperations = new Map<string, string>();
  private readonly cancellationEvents = new Set<string>();
  private readonly switchMapStore: SwitchMapStore;
  private readonly switchMapOperations = new Map<string, SwitchMapOperationRecord>();
  private readonly ciscoSnapshotStore: CiscoSnapshotStore;
  private readonly ciscoSnapshotOperations = new Map<string, CiscoSnapshotOperationRecord>();
  private sequence = 0;

  constructor(
    private readonly transport: Transport,
    private readonly db: StorageAdapter,
    private readonly bus: EventBus,
    private readonly agents: AgentStore,
    private readonly mibStore: MibStore,
    private readonly artifacts: QueryArtifactStore,
    private readonly agentTester?: (agent: AgentSpec, oids: string[]) => Promise<DecodedVarbind[]>,
    private readonly now: () => number = Date.now,
    private readonly onPacket?: (event: PacketTraceEvent) => void,
    /** Runs inside the transition's transaction and returns what to announce after it. */
    private readonly onWatchTransition?: (input: WatchActionTransition) => (() => void) | void,
    switchMapStore?: SwitchMapStore,
    ciscoSnapshotStore?: CiscoSnapshotStore,
  ) {
    this.switchMapStore = switchMapStore ?? new SwitchMapStore(this.db, this.now);
    this.ciscoSnapshotStore = ciscoSnapshotStore ?? new CiscoSnapshotStore(this.db, this.now);
    this.db.run(
      "UPDATE poll_pattern_sessions SET status='failed',operation_handle_id=NULL,updated_at=? WHERE status='running'",
      [this.now()],
    );
    this.api = this.buildApi();
    this.reschedulePolls();
  }

  private buildApi(): ToolsAPI {
    return {
      polls: {
        list: async () => this.listSeries(),
        create: async (draft) => this.createSeries(draft),
        update: async (id, patch) => this.updateSeries(id, patch),
        remove: async (id) => this.removeSeries(id),
        samples: async (id, limit) => this.listSamples(id, limit),
        sampleNow: async (ids) => this.sampleSeries(ids),
        exportCsv: async (id) => this.exportSeriesCsv(id),
      },
      watches: {
        list: async () => this.listWatches(),
        save: async (input) => this.saveWatch(input),
        remove: async (id) => {
          this.db.run('DELETE FROM poll_watches WHERE id = ?', [id]);
        },
      },
      charts: {
        list: async () => this.listCharts(),
        save: async (input) => this.saveChart(input),
        remove: async (id) => {
          this.db.run('DELETE FROM poll_charts WHERE id = ?', [id]);
        },
      },
      patterns: {
        list: async (input) => this.listPatternSessions(input),
        events: async (sessionId) => this.listPatternEvents(sessionId),
        start: async (input) => this.startPattern(input),
        annotate: async (input) => this.annotatePattern(input),
        cancel: async (handleId) => this.cancelOperation(handleId),
        remove: async (sessionId) => this.removePattern(sessionId),
      },
      discovery: {
        start: async (input) => this.startDiscovery(input),
        cancel: async (handleId) => this.cancelOperation(handleId),
        saveAgent: async (input) => this.saveDiscoveredAgent(input),
      },
      compare: {
        live: async (input) => this.liveCompare(input.agentAId, input.agentBId, input.baseOid),
        start: async (input) => this.startCompare(input),
        cancel: async (handleId) => this.cancelOperation(handleId),
        text: async (a, b) => diffWalks(parseNumericSnmpwalk(a), parseNumericSnmpwalk(b)),
        textReport: async (a, b, options) => {
          const left = parseNumericSnmpwalkDetailed(a);
          const right = parseNumericSnmpwalkDetailed(b);
          return {
            rows: diffWalks(
              left.rows,
              options?.keyColumnOid
                ? alignTableIndexes(left.rows, right.rows, options.keyColumnOid)
                : right.rows,
            ),
            unrecognizedA: left.unrecognized,
            unrecognizedB: right.unrecognized,
          };
        },
        snapshots: async (aId, bId) => this.compareSnapshots(aId, bId),
      },
      ports: {
        inspect: async (agentId) => this.inspectPorts(agentId),
        start: async (agentId) => this.startPortInspect(agentId),
        cancel: async (handleId) => this.cancelOperation(handleId),
        monitor: async (agentId, index, highCapacity, intervalMs) =>
          this.monitorPort(agentId, index, highCapacity, intervalMs),
      },
      reachability: {
        start: async (input) => this.startReachability(input),
        cancel: async (handleId) => this.cancelOperation(handleId),
      },
      switchMap: {
        probe: async ({ agentId }) => this.probeSwitchMap(agentId),
        start: async (input) => this.startSwitchMap(input),
        status: async (handleId) => this.switchMapOperations.get(handleId)?.status ?? null,
        cancel: async (handleId) => this.cancelSwitchMap(handleId),
        snapshots: {
          list: async (agentId) => this.switchMapStore.list(agentId),
          get: async (id) => this.switchMapStore.get(id),
        },
        diff: async (beforeId, afterId) => this.diffSwitchMapSnapshots(beforeId, afterId),
        export: async (snapshotId, format) => this.exportSwitchMapSnapshot(snapshotId, format),
      },
      cisco: {
        probe: async ({ agentId }) => this.probeCiscoSnapshot(agentId),
        start: async (input) => this.startCiscoSnapshot(input),
        status: async (handleId) => this.ciscoSnapshotOperations.get(handleId)?.status ?? null,
        cancel: async (handleId) => this.cancelCiscoSnapshot(handleId),
        snapshots: {
          list: async (agentId) => this.ciscoSnapshotStore.list(agentId),
          get: async (id) => this.ciscoSnapshotStore.get(id),
        },
        diff: async (beforeId, afterId) => this.diffCiscoSnapshotHistory(beforeId, afterId),
        export: async (snapshotId, format) => this.exportCiscoSnapshotHistory(snapshotId, format),
      },
    };
  }

  private listSeries(): PollSeries[] {
    return this.db
      .all<PollSeriesRow>('SELECT * FROM poll_series ORDER BY name COLLATE NOCASE')
      .map(publicSeries);
  }

  private createSeries(draft: PollSeriesDraft): PollSeries {
    validateSeriesDraft(draft);
    const id = this.id('series');
    const at = this.now();
    this.db.run(
      `INSERT INTO poll_series
       (id,name,agent_id,oid,interval_ms,mode,counter_bits,retention,paused,error_count,next_due_at,last_error,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,0,?,NULL,?,?)`,
      [
        id,
        draft.name.trim(),
        draft.agentId,
        normalizeOid(draft.oid),
        Math.trunc(draft.intervalMs),
        draft.mode,
        draft.counterBits ?? 64,
        boundedRetention(draft.retention),
        draft.paused ? 1 : 0,
        at,
        at,
        at,
      ],
    );
    this.reschedulePolls();
    return this.requireSeries(id);
  }

  private updateSeries(id: string, patch: Partial<PollSeriesDraft>): PollSeries {
    const current = this.requireSeries(id);
    const next: PollSeriesDraft = {
      name: patch.name ?? current.name,
      agentId: patch.agentId ?? current.agentId,
      oid: patch.oid ?? current.oid,
      intervalMs: patch.intervalMs ?? current.intervalMs,
      mode: patch.mode ?? current.mode,
      counterBits: patch.counterBits ?? current.counterBits,
      retention: patch.retention ?? current.retention,
      paused: patch.paused ?? current.paused,
    };
    validateSeriesDraft(next);
    if (next.mode !== current.mode) this.rederiveSamples(id, next.mode, next.counterBits ?? 64);
    this.db.run(
      `UPDATE poll_series SET name=?,agent_id=?,oid=?,interval_ms=?,mode=?,counter_bits=?,retention=?,paused=?,next_due_at=?,updated_at=? WHERE id=?`,
      [
        next.name.trim(),
        next.agentId,
        normalizeOid(next.oid),
        Math.trunc(next.intervalMs),
        next.mode,
        next.counterBits ?? 64,
        boundedRetention(next.retention),
        next.paused ? 1 : 0,
        this.now(),
        this.now(),
        id,
      ],
    );
    this.reschedulePolls();
    return this.requireSeries(id);
  }

  /** Stored values follow the series mode, so one history never mixes counters and rates. */
  private rederiveSamples(seriesId: string, mode: PollSeries['mode'], bits: 32 | 64): void {
    this.db.transaction(() => {
      let previous: { raw: string; at: number } | undefined;
      for (const sample of this.listSamples(seriesId)) {
        let value: number | null = null;
        try {
          value = derivePollValue(
            mode,
            sample.rawValue,
            previous,
            sample.sampledAt,
            bits,
            sample.typeName,
          );
        } catch {
          value = null;
        }
        this.db.run('UPDATE poll_samples SET value=? WHERE id=?', [value, sample.id]);
        previous = { raw: sample.rawValue, at: sample.sampledAt };
      }
    });
  }

  private removeSeries(id: string): void {
    this.db.transaction(() => {
      this.db.run('DELETE FROM poll_samples WHERE series_id = ?', [id]);
      this.db.run('DELETE FROM poll_watches WHERE series_id = ?', [id]);
      this.db.run('DELETE FROM poll_series WHERE id = ?', [id]);
    });
    this.reschedulePolls();
  }

  private listSamples(seriesId: string, limit = 10_000): PollSample[] {
    const bounded = Math.max(1, Math.min(10_000, Math.trunc(limit)));
    return this.db
      .all<PollSampleRow>(
        'SELECT * FROM poll_samples WHERE series_id = ? ORDER BY sampled_at DESC, id DESC LIMIT ?',
        [seriesId, bounded],
      )
      .reverse()
      .map(publicSample);
  }

  /** Explicit requests read now, whatever the schedule or error backoff says. */
  private async sampleSeries(ids?: string[]): Promise<void> {
    const selected = this.listSeries().filter(
      (series) => !series.paused && (!ids || ids.includes(series.id)),
    );
    const groups = new Map<string, PollSeries[]>();
    for (const series of selected) {
      const group = groups.get(series.agentId) ?? [];
      group.push(series);
      groups.set(series.agentId, group);
    }
    await Promise.all([...groups.values()].map((series) => this.sampleGroup(series, true)));
  }

  private async sampleGroup(series: PollSeries[], force = false): Promise<void> {
    if (series.length === 0) return;
    const now = this.now();
    // Timers fire with jitter: a tick slightly ahead of the due time still counts.
    const due = series.filter(
      (item) => force || item.nextDueAt - Math.min(500, item.intervalMs / 4) <= now,
    );
    if (due.length === 0) return;
    const oids = new Set(due.map((item) => item.oid));
    // sysUpTime tells a device restart apart from a counter wrap.
    if (due.some((item) => item.mode !== 'raw')) oids.add(SYS_UPTIME_OID);
    let results: Map<string, DecodedVarbind | Error>;
    try {
      results = await this.getEach(await this.agents.resolve(due[0]!.agentId), [...oids]);
    } catch (error) {
      for (const item of due) this.recordPollError(item, errorText(error), now);
      return;
    }
    const uptimeVarbind = results.get(SYS_UPTIME_OID);
    const uptime =
      uptimeVarbind && !(uptimeVarbind instanceof Error) && !uptimeVarbind.isError
        ? Number(uptimeVarbind.rawValue ?? uptimeVarbind.value)
        : Number.NaN;
    for (const item of due) {
      const result = results.get(item.oid);
      try {
        if (result instanceof Error) throw result;
        if (!result || result.isError)
          throw new Error(result?.errorText ?? `No value for ${item.oid}`);
        this.persistSample(item, result, now, Number.isFinite(uptime) ? uptime : null);
      } catch (error) {
        this.recordPollError(item, errorText(error), now);
      }
    }
  }

  /**
   * One Get for the whole group. When the agent rejects the request as a whole
   * (SNMPv1 noSuchName, tooBig) the OIDs are read one by one so that a single
   * bad one does not fail the others. Timeouts stay group failures.
   */
  private async getEach(
    agent: AgentSpec,
    oids: string[],
  ): Promise<Map<string, DecodedVarbind | Error>> {
    const results = new Map<string, DecodedVarbind | Error>();
    try {
      for (const value of await this.get(agent, oids)) results.set(value.oid, value);
    } catch (error) {
      if (oids.length === 1 || /timeout|timed out/i.test(errorText(error))) throw error;
      for (const oid of oids) {
        try {
          for (const value of await this.get(agent, [oid])) results.set(value.oid, value);
        } catch (single) {
          if (/timeout|timed out/i.test(errorText(single))) throw single;
          results.set(oid, single instanceof Error ? single : new Error(String(single)));
        }
      }
    }
    return results;
  }

  private recordPollError(item: PollSeries, message: string, now: number): void {
    const errors = item.errorCount + 1;
    const backoff = item.intervalMs * 2 ** Math.min(5, Math.max(0, errors - 1));
    this.db.run(
      'UPDATE poll_series SET error_count=?,last_error=?,next_due_at=?,updated_at=? WHERE id=?',
      [errors, message, now + backoff, now, item.id],
    );
    this.bus.emit({
      channel: 'tools',
      kind: 'poll-error',
      payload: { seriesId: item.id, message, degraded: errors >= 3 },
    });
  }

  private persistSample(
    series: PollSeries,
    varbind: DecodedVarbind,
    at: number,
    uptime: number | null,
  ): void {
    const raw = String(varbind.rawValue ?? varbind.value);
    const previous = this.db.get<{ raw_value: string; sampled_at: number }>(
      'SELECT raw_value, sampled_at FROM poll_samples WHERE series_id=? ORDER BY sampled_at DESC,id DESC LIMIT 1',
      [series.id],
    );
    const lastUptime = this.db.get<{ last_uptime: number | null }>(
      'SELECT last_uptime FROM poll_series WHERE id=?',
      [series.id],
    )?.last_uptime;
    const restarted = uptime !== null && lastUptime != null && uptime < lastUptime;
    let value: number | null = null;
    try {
      value = derivePollValue(
        series.mode,
        raw,
        previous && !(restarted && series.mode !== 'raw')
          ? { raw: previous.raw_value, at: previous.sampled_at }
          : undefined,
        at,
        series.counterBits,
        varbind.typeName,
      );
    } catch {
      value = null;
    }
    this.db.run(
      'INSERT INTO poll_samples(series_id,sampled_at,raw_value,value,type_name) VALUES(?,?,?,?,?)',
      [series.id, at, raw, value, varbind.typeName],
    );
    this.db.run(
      `UPDATE poll_series SET error_count=0,last_error=NULL,next_due_at=?,updated_at=?,
       last_uptime=COALESCE(?,last_uptime) WHERE id=?`,
      [at + series.intervalMs, at, uptime, series.id],
    );
    this.pruneSamples(series.id, series.retention);
    const sample = this.db.get<PollSampleRow>(
      'SELECT * FROM poll_samples WHERE id=last_insert_rowid()',
    );
    if (!sample) return;
    const publicValue = publicSample(sample);
    this.bus.emit({ channel: 'tools', kind: 'sample', payload: publicValue });
    this.evaluateWatch(series.id, publicValue);
  }

  private pruneSamples(seriesId: string, retention: number): void {
    this.db.run(
      `DELETE FROM poll_samples WHERE series_id=? AND id NOT IN
       (SELECT id FROM poll_samples WHERE series_id=? ORDER BY sampled_at DESC,id DESC LIMIT ?)`,
      [seriesId, seriesId, retention],
    );
    this.db.run(
      `DELETE FROM poll_samples WHERE id IN
       (SELECT id FROM poll_samples ORDER BY sampled_at ASC,id ASC LIMIT
        MAX(0,(SELECT COUNT(*) FROM poll_samples)-250000))`,
    );
  }

  private exportSeriesCsv(id: string): string {
    this.requireSeries(id);
    const sessions = this.listPatternSessions({ seriesIds: [id] });
    const events = sessions.flatMap((session) =>
      this.listPatternEvents(session.id)
        .filter((event) => event.seriesId === id)
        .map((event) => ({ event, session })),
    );
    const rows = [
      'timestamp,raw_value,value,type,pattern_session_ids,pattern_active,pattern_event_count',
    ];
    const hits = events.map(({ event }) => event.hitAt).sort((a, b) => a - b);
    const samples = this.listSamples(id);
    const { intervalMs } = this.requireSeries(id);
    let hit = 0;
    for (const [index, sample] of samples.entries()) {
      const since = samples[index - 1]?.sampledAt ?? sample.sampledAt - intervalMs;
      while (hit < hits.length && hits[hit]! <= since) hit += 1;
      let eventCount = 0;
      while (hit < hits.length && hits[hit]! <= sample.sampledAt) {
        hit += 1;
        eventCount += 1;
      }
      const activeSessions = sessions.filter(
        (session) => session.startAt <= sample.sampledAt && sample.sampledAt < session.endAt,
      );
      rows.push(
        [
          new Date(sample.sampledAt).toISOString(),
          csv(sample.rawValue),
          sample.value ?? '',
          csv(sample.typeName ?? ''),
          csv(activeSessions.map((session) => session.id).join(';')),
          activeSessions.length ? '1' : '0',
          eventCount,
        ].join(','),
      );
    }
    rows.push('', '# pattern_trace_events');
    rows.push(
      'session_id,session_name,mode,series_id,hit_index,hit_at,elapsed_ms,latency_ms,status,error_message,marker_color',
    );
    for (const { event, session } of events) {
      rows.push(
        [
          csv(event.sessionId),
          csv(session.name),
          session.mode,
          csv(event.seriesId),
          event.hitIndex,
          new Date(event.hitAt).toISOString(),
          event.elapsedMs,
          event.latencyMs ?? '',
          event.status,
          csv(event.errorMessage ?? ''),
          session.color,
        ].join(','),
      );
    }
    return `${rows.join('\n')}\n`;
  }

  private listWatches(): PollWatch[] {
    return this.db
      .all<{
        id: string;
        series_id: string;
        name: string;
        operator: PollWatch['operator'] | null;
        threshold: number | null;
        threshold_mode: 'value' | 'raw';
        breaching: number;
        on_enter_actions_json: string;
        on_clear_actions_json: string;
      }>('SELECT * FROM poll_watches ORDER BY name COLLATE NOCASE')
      .map((row) => {
        const samples = this.listSamples(row.series_id, 10_000);
        const current = samples.at(-1);
        const stats = summarizeSamples(
          samples.flatMap((sample) => (sample.value === null ? [] : [sample.value])),
        );
        let lastChangeAt: number | undefined;
        for (let index = samples.length - 1; index > 0; index -= 1) {
          if (samples[index]?.rawValue !== samples[index - 1]?.rawValue) {
            lastChangeAt = samples[index]?.sampledAt;
            break;
          }
        }
        return {
          id: row.id,
          seriesId: row.series_id,
          name: row.name,
          ...(row.operator ? { operator: row.operator } : {}),
          ...(row.threshold === null ? {} : { threshold: row.threshold }),
          thresholdMode: row.threshold_mode,
          onEnterActions: parseActions(row.on_enter_actions_json),
          onClearActions: parseActions(row.on_clear_actions_json),
          breaching: Boolean(row.breaching),
          ...(current ? { current } : {}),
          ...(stats ? { stats } : {}),
          ...(lastChangeAt === undefined ? {} : { lastChangeAt }),
        };
      });
  }

  private saveWatch(
    input: Omit<PollWatch, 'id' | 'breaching' | 'current' | 'stats' | 'lastChangeAt'> & {
      id?: string;
    },
  ): PollWatch {
    this.requireSeries(input.seriesId);
    if (!input.name.trim()) throw new Error('Watch name is required');
    if ((input.operator === undefined) !== (input.threshold === undefined)) {
      throw new Error('Watch threshold requires both an operator and numeric value');
    }
    // Transports turn NaN into null, which would store a watch that can never alert.
    if (input.operator !== undefined && !Number.isFinite(input.threshold)) {
      throw new Error('Watch threshold must be a finite number');
    }
    const onEnterActions = input.onEnterActions ?? [];
    const onClearActions = input.onClearActions ?? [];
    validateWatchActions([...onEnterActions, ...onClearActions]);
    const id = input.id ?? this.id('watch');
    const at = this.now();
    this.db.run(
      `INSERT INTO poll_watches(id,series_id,name,operator,threshold,threshold_mode,breaching,
       on_enter_actions_json,on_clear_actions_json,created_at,updated_at)
       VALUES(?,?,?,?,?,?,0,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
       series_id=excluded.series_id,name=excluded.name,operator=excluded.operator,
       threshold=excluded.threshold,threshold_mode=excluded.threshold_mode,
       on_enter_actions_json=excluded.on_enter_actions_json,on_clear_actions_json=excluded.on_clear_actions_json,
       updated_at=excluded.updated_at`,
      [
        id,
        input.seriesId,
        input.name.trim(),
        input.operator ?? null,
        input.threshold ?? null,
        input.thresholdMode,
        JSON.stringify(onEnterActions),
        JSON.stringify(onClearActions),
        at,
        at,
      ],
    );
    return this.listWatches().find((watch) => watch.id === id)!;
  }

  private evaluateWatch(seriesId: string, sample: PollSample): void {
    const rows = this.db.all<{
      id: string;
      name: string;
      operator: PollWatch['operator'] | null;
      threshold: number | null;
      threshold_mode: 'value' | 'raw';
      breaching: number;
      on_enter_actions_json: string;
      on_clear_actions_json: string;
    }>('SELECT * FROM poll_watches WHERE series_id=?', [seriesId]);
    for (const row of rows) this.evaluateWatchRow(row, seriesId, sample);
  }

  private evaluateWatchRow(
    row: {
      id: string;
      name: string;
      operator: PollWatch['operator'] | null;
      threshold: number | null;
      threshold_mode: 'value' | 'raw';
      breaching: number;
      on_enter_actions_json: string;
      on_clear_actions_json: string;
    },
    seriesId: string,
    sample: PollSample,
  ): void {
    if (!row.operator || row.threshold === null) return;
    const candidate =
      row.threshold_mode !== 'raw'
        ? sample.value
        : sample.rawValue.trim()
          ? Number(sample.rawValue)
          : null;
    // A missing or non-numeric sample says nothing about the threshold: keep the state.
    if (candidate === null || !Number.isFinite(candidate)) return;
    const breaching = compareThreshold(candidate, row.operator, row.threshold);
    if (breaching === Boolean(row.breaching)) return;
    const transition = breaching ? 'entered' : 'cleared';
    const actions = parseActions(breaching ? row.on_enter_actions_json : row.on_clear_actions_json);
    // The new state and its action runs commit together, so a crash cannot drop them.
    const announce = this.db.transaction(() => {
      this.db.run('UPDATE poll_watches SET breaching=?,updated_at=? WHERE id=?', [
        breaching ? 1 : 0,
        this.now(),
        row.id,
      ]);
      return this.onWatchTransition?.({
        watch: {
          id: row.id,
          name: row.name,
          seriesId,
          operator: row.operator!,
          threshold: row.threshold!,
        },
        transition,
        sample: { sampledAt: sample.sampledAt, rawValue: sample.rawValue, value: sample.value },
        actions,
      });
    });
    announce?.();
    if (breaching) {
      this.bus.emit({
        channel: 'tools',
        kind: 'watch-alert',
        payload: {
          watchId: row.id,
          name: row.name,
          seriesId,
          value: candidate,
          operator: row.operator,
          threshold: row.threshold,
          // Clients skip their generic alert when a notify action already covers it.
          hasNotifyAction: actions.some(
            (action) => action.enabled !== false && action.kind === 'notify',
          ),
        },
      });
    } else {
      this.bus.emit({
        channel: 'tools',
        kind: 'watch-clear',
        payload: { watchId: row.id, name: row.name, seriesId, value: candidate },
      });
    }
  }

  private listCharts(): PollChart[] {
    return this.db
      .all<{
        id: string;
        name: string;
        series_ids_json: string;
        hidden_series_ids_json: string;
        hidden_pattern_session_ids_json: string;
        created_at: number;
        updated_at: number;
      }>('SELECT * FROM poll_charts ORDER BY name COLLATE NOCASE')
      .map((row) => ({
        id: row.id,
        name: row.name,
        seriesIds: JSON.parse(row.series_ids_json) as string[],
        hiddenSeriesIds: JSON.parse(row.hidden_series_ids_json) as string[],
        hiddenPatternSessionIds: JSON.parse(row.hidden_pattern_session_ids_json) as string[],
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
  }

  private saveChart(input: {
    id?: string;
    name: string;
    seriesIds: string[];
    hiddenSeriesIds?: string[];
    hiddenPatternSessionIds?: string[];
  }): PollChart {
    const seriesIds = [...new Set(input.seriesIds)];
    if (!input.name.trim()) throw new Error('Chart name is required');
    if (seriesIds.length < 1 || seriesIds.length > 8)
      throw new Error('Charts require 1 to 8 series');
    for (const id of seriesIds) this.requireSeries(id);
    const id = input.id ?? this.id('chart');
    const at = this.now();
    const hiddenPatternSessionIds = [...new Set(input.hiddenPatternSessionIds ?? [])];
    this.db.run(
      `INSERT INTO poll_charts(id,name,series_ids_json,hidden_series_ids_json,
       hidden_pattern_session_ids_json,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,
       series_ids_json=excluded.series_ids_json,hidden_series_ids_json=excluded.hidden_series_ids_json,
       hidden_pattern_session_ids_json=excluded.hidden_pattern_session_ids_json,updated_at=excluded.updated_at`,
      [
        id,
        input.name.trim(),
        JSON.stringify(seriesIds),
        JSON.stringify(input.hiddenSeriesIds ?? []),
        JSON.stringify(hiddenPatternSessionIds),
        at,
        at,
      ],
    );
    return this.listCharts().find((chart) => chart.id === id)!;
  }

  private listPatternSessions(input?: { seriesIds?: string[] }): PatternTraceSession[] {
    const requested = new Set(input?.seriesIds ?? []);
    const counts = new Map<
      string,
      { hitCount: number; successCount: number; errorCount: number }
    >();
    for (const row of this.db.all<{
      session_id: string;
      hit_count: number;
      success_count: number;
      error_count: number;
    }>(
      `SELECT session_id, COUNT(*) AS hit_count,
       COALESCE(SUM(CASE WHEN status='success' THEN 1 ELSE 0 END),0) AS success_count,
       COALESCE(SUM(CASE WHEN status='error' THEN 1 ELSE 0 END),0) AS error_count
       FROM poll_pattern_events GROUP BY session_id`,
    )) {
      counts.set(row.session_id, {
        hitCount: row.hit_count,
        successCount: row.success_count,
        errorCount: row.error_count,
      });
    }
    return this.db
      .all<PatternTraceSessionRow>(
        'SELECT * FROM poll_pattern_sessions ORDER BY start_at DESC, created_at DESC',
      )
      .map((row) => {
        const seriesIds = JSON.parse(row.series_ids_json) as string[];
        const count = counts.get(row.id) ?? { hitCount: 0, successCount: 0, errorCount: 0 };
        return { row, seriesIds, count };
      })
      .filter(({ seriesIds }) =>
        requested.size === 0 ? true : seriesIds.some((id) => requested.has(id)),
      )
      .map(({ row, seriesIds, count }) => publicPatternSession(row, seriesIds, count));
  }

  private listPatternEvents(sessionId: string): PatternTraceEvent[] {
    return this.db
      .all<PatternTraceEventRow>(
        'SELECT * FROM poll_pattern_events WHERE session_id=? ORDER BY hit_at ASC,id ASC',
        [sessionId],
      )
      .map(publicPatternEvent);
  }

  private startPattern(input: {
    requestId?: string;
    name?: string;
    seriesIds: string[];
    cadenceMs: number;
    durationMs: number;
    color: string;
    chartId?: string;
  }): PatternTraceStartResult {
    const seriesIds = validatePatternSeries(input.seriesIds);
    validatePatternTraceWindow(input.cadenceMs, input.durationMs);
    const color = normalizePatternColor(input.color);
    const requestId = input.requestId?.trim() || undefined;
    const requestIntent = JSON.stringify({
      name: input.name?.trim() || null,
      seriesIds,
      cadenceMs: input.cadenceMs,
      durationMs: input.durationMs,
      color,
      chartId: input.chartId ?? null,
    });
    if (requestId) {
      const existing = this.db.get<PatternTraceSessionRow>(
        'SELECT * FROM poll_pattern_sessions WHERE request_id=?',
        [requestId],
      );
      if (existing && existing.request_intent_json !== requestIntent)
        throw new Error(`Pattern request identity conflict for ${requestId}`);
      if (existing?.status === 'running' && existing.operation_handle_id)
        return { handleId: existing.operation_handle_id, sessionId: existing.id };
      if (existing)
        throw new Error(
          `Pattern request ${requestId} already ended with status ${existing.status}`,
        );
    }
    const startAt = this.now();
    const handleId = this.operationId('pattern');
    const sessionId = this.createPatternSession({
      requestId,
      requestIntent,
      operationHandleId: handleId,
      name: input.name,
      mode: 'active',
      seriesIds,
      chartId: input.chartId,
      cadenceMs: input.cadenceMs,
      startAt,
      endAt: startAt + input.durationMs,
      color,
      status: 'running',
    });
    const controller = new AbortController();
    this.operations.set(handleId, controller);
    this.patternOperations.set(handleId, sessionId);
    void this.runPattern(sessionId, handleId, controller).catch((error) => {
      this.updatePatternStatus(sessionId, 'failed');
      this.emitToolError(handleId, error);
      this.finishOperation(handleId);
    });
    return { handleId, sessionId };
  }

  private annotatePattern(input: {
    requestId?: string;
    name?: string;
    seriesIds: string[];
    cadenceMs: number;
    startAt: number;
    endAt: number;
    color: string;
    chartId?: string;
  }): PatternTraceSession {
    const seriesIds = validatePatternSeries(input.seriesIds);
    if (
      !Number.isInteger(input.startAt) ||
      !Number.isInteger(input.endAt) ||
      input.endAt <= input.startAt
    )
      throw new Error('Pattern annotation requires an increasing time window');
    validatePatternTraceWindow(input.cadenceMs, input.endAt - input.startAt);
    const requestId = input.requestId?.trim() || undefined;
    const normalizedColor = normalizePatternColor(input.color);
    const requestIntent = JSON.stringify({
      name: input.name?.trim() || null,
      seriesIds,
      cadenceMs: input.cadenceMs,
      startAt: input.startAt,
      endAt: input.endAt,
      color: normalizedColor,
      chartId: input.chartId ?? null,
    });
    if (requestId) {
      const existing = this.db.get<PatternTraceSessionRow>(
        'SELECT * FROM poll_pattern_sessions WHERE request_id=?',
        [requestId],
      );
      if (existing && existing.request_intent_json !== requestIntent)
        throw new Error(`Pattern request identity conflict for ${requestId}`);
      if (existing) return this.requirePatternSession(existing.id);
    }
    const sessionId = this.db.transaction(() => {
      const id = this.createPatternSession({
        requestId,
        requestIntent,
        name: input.name,
        mode: 'passive',
        seriesIds,
        chartId: input.chartId,
        cadenceMs: input.cadenceMs,
        startAt: input.startAt,
        endAt: input.endAt,
        color: normalizedColor,
        status: 'completed',
      });
      for (const [hitIndex, hitAt] of patternHitTimes(
        input.startAt,
        input.endAt,
        input.cadenceMs,
      ).entries()) {
        for (const seriesId of seriesIds) {
          this.recordPatternEvent({
            sessionId: id,
            seriesId,
            hitIndex,
            hitAt,
            elapsedMs: hitAt - input.startAt,
            status: 'annotated',
          });
        }
      }
      return id;
    });
    return this.requirePatternSession(sessionId);
  }

  private createPatternSession(input: {
    requestId?: string;
    requestIntent?: string;
    operationHandleId?: string;
    name?: string;
    mode: PatternTraceMode;
    seriesIds: string[];
    chartId?: string;
    cadenceMs: number;
    startAt: number;
    endAt: number;
    color: string;
    status: PatternTraceSessionStatus;
  }): string {
    const id = this.id('pattern');
    const at = this.now();
    this.db.run(
      `INSERT INTO poll_pattern_sessions
      (id,request_id,request_intent_json,operation_handle_id,name,mode,series_ids_json,chart_id,cadence_ms,start_at,end_at,color,status,created_at,updated_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id,
        input.requestId ?? null,
        input.requestIntent ?? null,
        input.operationHandleId ?? null,
        input.name?.trim() || `Pattern ${new Date(input.startAt).toLocaleTimeString()}`,
        input.mode,
        JSON.stringify(input.seriesIds),
        input.chartId ?? null,
        input.cadenceMs,
        input.startAt,
        input.endAt,
        input.color,
        input.status,
        at,
        at,
      ],
    );
    return id;
  }

  private requirePatternSession(id: string): PatternTraceSession {
    const row = this.db.get<PatternTraceSessionRow>(
      'SELECT * FROM poll_pattern_sessions WHERE id=?',
      [id],
    );
    if (!row) throw new Error(`Pattern trace session ${id} does not exist`);
    const count = this.db.get<{ hitCount: number; successCount: number; errorCount: number }>(
      `SELECT COUNT(*) AS hitCount,
       COALESCE(SUM(CASE WHEN status='success' THEN 1 ELSE 0 END),0) AS successCount,
       COALESCE(SUM(CASE WHEN status='error' THEN 1 ELSE 0 END),0) AS errorCount
       FROM poll_pattern_events WHERE session_id=?`,
      [id],
    ) ?? { hitCount: 0, successCount: 0, errorCount: 0 };
    return publicPatternSession(row, JSON.parse(row.series_ids_json) as string[], count);
  }

  private removePattern(sessionId: string): void {
    const session = this.requirePatternSession(sessionId);
    if (session.status === 'running') throw new Error('Stop a running pattern before deleting it');
    this.db.run('DELETE FROM poll_pattern_sessions WHERE id=?', [sessionId]);
  }

  private async runPattern(
    sessionId: string,
    handleId: string,
    controller: AbortController,
  ): Promise<void> {
    const session = this.requirePatternSession(sessionId);
    const series = session.seriesIds.map((id) => this.requireSeries(id));
    const groups = new Map<string, PollSeries[]>();
    for (const item of series) {
      const group = groups.get(item.agentId) ?? [];
      group.push(item);
      groups.set(item.agentId, group);
    }
    const pending = new Set<Promise<void>>();
    try {
      for (const [hitIndex, hitAt] of patternHitTimes(
        session.startAt,
        session.endAt,
        session.cadenceMs,
      ).entries()) {
        await waitUntil(hitAt, controller.signal, this.now);
        if (controller.signal.aborted) break;
        for (const group of groups.values()) {
          if (pending.size >= MAX_PATTERN_TRACE_IN_FLIGHT) {
            for (const item of group) {
              this.recordPatternEvent(
                {
                  sessionId,
                  seriesId: item.id,
                  hitIndex,
                  hitAt,
                  elapsedMs: hitAt - session.startAt,
                  status: 'skipped',
                },
                handleId,
              );
            }
            continue;
          }
          const task = this.executePatternHit(session, handleId, group, hitIndex, hitAt);
          pending.add(task);
          void task.then(
            () => pending.delete(task),
            () => pending.delete(task),
          );
        }
      }
      await Promise.all([...pending]);
      const status = controller.signal.aborted ? 'cancelled' : 'completed';
      this.updatePatternStatus(sessionId, status);
      this.bus.emit({
        channel: 'tools',
        handleId,
        kind: 'pattern-finished',
        payload: this.requirePatternSession(sessionId),
      });
      if (status === 'completed') {
        this.bus.emit({
          channel: 'tools',
          handleId,
          kind: 'done',
          payload: this.requirePatternSession(sessionId),
        });
      }
    } catch (error) {
      this.updatePatternStatus(sessionId, 'failed');
      this.emitToolError(handleId, error);
    } finally {
      this.finishOperation(handleId);
    }
  }

  private async executePatternHit(
    session: PatternTraceSession,
    handleId: string,
    series: PollSeries[],
    hitIndex: number,
    hitAt: number,
  ): Promise<void> {
    let values: DecodedVarbind[] = [];
    let latencyMs: number | undefined;
    let failure: string | undefined;
    try {
      const agent = await this.agents.resolve(series[0]!.agentId);
      const startedAt = this.now();
      values = await this.get(
        agent,
        series.map((item) => item.oid),
      );
      latencyMs = Math.max(0, this.now() - startedAt);
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    const byOid = new Map(values.map((value) => [value.oid, value]));
    for (const item of series) {
      const varbind = byOid.get(item.oid);
      const errorMessage =
        failure ??
        (varbind?.isError ? varbind.errorText : undefined) ??
        (!varbind ? `No value for ${item.oid}` : undefined);
      this.recordPatternEvent(
        {
          sessionId: session.id,
          seriesId: item.id,
          hitIndex,
          hitAt,
          elapsedMs: hitAt - session.startAt,
          ...(errorMessage ? {} : { latencyMs }),
          status: errorMessage ? 'error' : 'success',
          ...(errorMessage ? { errorMessage } : {}),
        },
        handleId,
      );
    }
  }

  private recordPatternEvent(
    input: {
      sessionId: string;
      seriesId: string;
      hitIndex: number;
      hitAt: number;
      elapsedMs: number;
      latencyMs?: number;
      status: PatternTraceEventStatus;
      errorMessage?: string;
    },
    handleId?: string,
  ): void {
    this.db.run(
      `INSERT INTO poll_pattern_events
       (session_id,series_id,hit_index,hit_at,elapsed_ms,latency_ms,status,error_message)
       VALUES(?,?,?,?,?,?,?,?)`,
      [
        input.sessionId,
        input.seriesId,
        input.hitIndex,
        input.hitAt,
        input.elapsedMs,
        input.latencyMs ?? null,
        input.status,
        input.errorMessage ?? null,
      ],
    );
    if (handleId) {
      const event = this.db.get<PatternTraceEventRow>(
        'SELECT * FROM poll_pattern_events WHERE id=last_insert_rowid()',
      );
      if (event) {
        this.bus.emit({
          channel: 'tools',
          handleId,
          kind: 'pattern-event',
          payload: publicPatternEvent(event),
        });
      }
    }
  }

  private updatePatternStatus(sessionId: string, status: PatternTraceSessionStatus): void {
    this.db.run(
      'UPDATE poll_pattern_sessions SET status=?,operation_handle_id=NULL,updated_at=? WHERE id=?',
      [status, this.now(), sessionId],
    );
  }

  private startDiscovery(input: {
    target: string;
    credentials: DiscoveryCredential[];
    concurrency?: number;
    allowLargeMobileRange?: boolean;
    prePing?: boolean;
  }): { handleId: string } {
    if (input.credentials.length === 0) throw new Error('Choose at least one discovery credential');
    const maxHosts =
      this.transport.platform === 'react-native' && !input.allowLargeMobileRange ? 254 : 65_536;
    const hosts = expandIpv4Target(input.target, { maxHosts });
    const handleId = this.operationId('discovery');
    const controller = new AbortController();
    this.operations.set(handleId, controller);
    void this.runDiscovery(
      handleId,
      hosts,
      input.credentials,
      Math.max(1, Math.min(64, input.concurrency ?? 32)),
      controller,
      Boolean(input.prePing),
    )
      .catch((error) => {
        if (controller.signal.aborted) {
          this.emitCancelled(handleId);
        } else {
          this.emitToolError(handleId, error);
        }
      })
      .finally(() => this.finishOperation(handleId));
    return { handleId };
  }

  private async runDiscovery(
    handleId: string,
    hosts: string[],
    credentials: DiscoveryCredential[],
    concurrency: number,
    controller: AbortController,
    prePing: boolean,
  ): Promise<void> {
    let cursor = 0;
    let found = 0;
    let completed = 0;
    this.bus.emit({
      channel: 'tools',
      handleId,
      kind: 'discovery-started',
      payload: { total: hosts.length, concurrency },
    });
    const worker = async () => {
      while (!controller.signal.aborted) {
        const index = cursor++;
        const host = hosts[index];
        if (!host) return;
        const reachable =
          !prePing || !this.transport.commands
            ? true
            : await this.prePingHost(host, controller.signal);
        const result = reachable
          ? await this.probeHost(host, credentials, controller.signal)
          : null;
        if (result) {
          found += 1;
          this.bus.emit({ channel: 'tools', handleId, kind: 'discovery-result', payload: result });
        }
        this.bus.emit({
          channel: 'tools',
          handleId,
          kind: 'discovery-progress',
          payload: { completed: ++completed, total: hosts.length, found },
        });
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, hosts.length) }, worker));
    if (controller.signal.aborted) {
      this.emitCancelled(handleId);
    } else {
      this.bus.emit({
        channel: 'tools',
        handleId,
        kind: 'done',
        payload: { found, total: hosts.length },
      });
    }
  }

  private async prePingHost(host: string, signal: AbortSignal): Promise<boolean> {
    if (!this.transport.commands) return true;
    try {
      const result = await this.transport.commands.run(
        'ping',
        buildPingArgs(this.transport.hostOs, host, 1, 1_000),
        { signal },
      );
      return result.exitCode === 0;
    } catch {
      // Pre-ping is only an optimization. A missing/blocked ping binary must not
      // prevent the authoritative SNMP probe from running.
      return true;
    }
  }

  private async probeHost(
    host: string,
    credentials: DiscoveryCredential[],
    signal: AbortSignal,
  ): Promise<DiscoveryResult | null> {
    const oids = [
      '1.3.6.1.2.1.1.1.0',
      '1.3.6.1.2.1.1.2.0',
      '1.3.6.1.2.1.1.3.0',
      '1.3.6.1.2.1.1.5.0',
    ];
    for (const credential of credentials) {
      if (signal.aborted) return null;
      try {
        const template = credential.agentId
          ? await this.agents.resolve(credential.agentId)
          : {
              host,
              version: 'v2c' as const,
              community: credential.community ?? '',
              timeoutMs: 800,
              retries: 0,
            };
        const agent: AgentSpec = {
          ...template,
          host,
          timeoutMs: Math.min(template.timeoutMs ?? 800, 1_500),
          retries: 0,
        };
        const started = this.now();
        const values = await this.get(agent, oids);
        const byOid = new Map(
          values.map((value) => [value.oid, String(value.formattedValue ?? value.value)]),
        );
        return {
          ip: host,
          credentialLabel: credential.label,
          ...(credential.agentId ? { credentialAgentId: credential.agentId } : {}),
          version: agent.version,
          port: agent.port ?? 161,
          latencyMs: Math.max(0, this.now() - started),
          sysDescr: byOid.get(oids[0]!),
          sysObjectId: byOid.get(oids[1]!),
          sysUpTime: byOid.get(oids[2]!),
          sysName: byOid.get(oids[3]!),
        };
      } catch {
        // Try the next credential without disclosing its secret in events.
      }
    }
    return null;
  }

  private async saveDiscoveredAgent(input: {
    ip: string;
    name?: string;
    credentialAgentId?: string;
    community?: string;
  }) {
    const template = input.credentialAgentId
      ? await this.agents.resolve(input.credentialAgentId)
      : { host: input.ip, version: 'v2c' as const, community: input.community ?? '' };
    if (template.version !== 'v3' && !template.community) {
      throw new Error('A community or saved credential profile is required');
    }
    return this.agents.api.create({
      profile: {
        name: input.name?.trim() || input.ip,
        host: input.ip,
        port: template.port,
        transport: template.transport,
        version: template.version,
        timeoutMs: template.timeoutMs,
        retries: template.retries,
      },
      ...(template.v3
        ? {
            v3: {
              user: template.v3.user,
              level: template.v3.level,
              authProtocol: template.v3.authProtocol,
              privProtocol: template.v3.privProtocol,
              context: template.v3.context,
            },
          }
        : {}),
      secrets: {
        ...(template.community ? { community: template.community } : {}),
        ...(template.v3?.authKey ? { authKey: template.v3.authKey } : {}),
        ...(template.v3?.privKey ? { privKey: template.v3.privKey } : {}),
      },
    });
  }

  private async liveCompare(
    agentAId: string,
    agentBId: string,
    baseOid: string,
    signal?: AbortSignal,
  ): Promise<WalkDiffRow[]> {
    const [a, b] = await Promise.all([
      this.walkAgent(agentAId, baseOid, signal),
      this.walkAgent(agentBId, baseOid, signal),
    ]);
    return diffWalks(a, b);
  }

  private startCompare(input: { agentAId: string; agentBId: string; baseOid: string }): {
    handleId: string;
  } {
    const handleId = this.operationId('compare');
    const controller = new AbortController();
    this.operations.set(handleId, controller);
    void this.liveCompare(input.agentAId, input.agentBId, input.baseOid, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        this.bus.emit({ channel: 'tools', handleId, kind: 'compare-result', payload: rows });
        this.bus.emit({ channel: 'tools', handleId, kind: 'done', payload: { rows: rows.length } });
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          this.emitCancelled(handleId);
        } else {
          this.emitToolError(handleId, error);
        }
      })
      .finally(() => this.finishOperation(handleId));
    return { handleId };
  }

  private async compareSnapshots(aId: string, bId: string): Promise<WalkDiffRow[]> {
    const [a, b] = await Promise.all([
      this.artifacts.getSnapshot(aId),
      this.artifacts.getSnapshot(bId),
    ]);
    if (!a || !b) throw new Error('Both walk snapshots must exist');
    const convert = (snapshot: NonNullable<typeof a>): WalkValue[] =>
      snapshot.results.map((value) => ({
        oid: value.oid,
        value: String(value.formattedValue ?? value.value),
        type: value.typeName,
        ...(value.name ? { name: value.name } : {}),
      }));
    return diffWalks(convert(a), convert(b));
  }

  private async walkAgent(
    agentId: string,
    baseOid: string,
    signal?: AbortSignal,
  ): Promise<WalkValue[]> {
    const agent = await this.agents.resolve(agentId);
    const session = new SnmpSession(agent, this.onPacket);
    const abort = () => session.close();
    signal?.addEventListener('abort', abort, { once: true });
    const rows: WalkValue[] = [];
    try {
      await session.walk(normalizeOid(baseOid), (batch) => {
        for (const value of batch) {
          const resolved = this.mibStore.index.resolve(value.oid);
          rows.push({
            oid: value.oid,
            value: String(value.formattedValue ?? value.value),
            type: value.typeName,
            ...(resolved ? { name: resolved.name } : {}),
          });
        }
      });
      return rows;
    } finally {
      signal?.removeEventListener('abort', abort);
      session.close();
    }
  }

  private async inspectPorts(agentId: string, signal?: AbortSignal): Promise<PortViewRow[]> {
    const [legacy, extended] = await Promise.all([
      this.walkAgent(agentId, '1.3.6.1.2.1.2.2.1', signal),
      this.walkAgent(agentId, '1.3.6.1.2.1.31.1.1.1', signal).catch(() => []),
    ]);
    return buildPortRows([...legacy, ...extended]).map((port) =>
      this.decoratePortRates(agentId, port),
    );
  }

  private startPortInspect(agentId: string): { handleId: string } {
    const handleId = this.operationId('ports');
    const controller = new AbortController();
    this.operations.set(handleId, controller);
    void this.inspectPorts(agentId, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        this.bus.emit({ channel: 'tools', handleId, kind: 'ports-result', payload: rows });
        this.bus.emit({
          channel: 'tools',
          handleId,
          kind: 'done',
          payload: { ports: rows.length },
        });
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          this.emitCancelled(handleId);
        } else {
          this.emitToolError(handleId, error);
        }
      })
      .finally(() => this.finishOperation(handleId));
    return { handleId };
  }

  private monitorPort(
    agentId: string,
    index: string,
    highCapacity: boolean,
    intervalMs = 5_000,
  ): PollSeries[] {
    if (!/^\d+$/.test(index)) throw new Error('Port index must be numeric');
    const inputs = [
      {
        name: `if${index} inbound`,
        oid: `${highCapacity ? '1.3.6.1.2.1.31.1.1.1.6' : '1.3.6.1.2.1.2.2.1.10'}.${index}`,
        bits: highCapacity ? 64 : 32,
      },
      {
        name: `if${index} outbound`,
        oid: `${highCapacity ? '1.3.6.1.2.1.31.1.1.1.10' : '1.3.6.1.2.1.2.2.1.16'}.${index}`,
        bits: highCapacity ? 64 : 32,
      },
      { name: `if${index} input errors`, oid: `1.3.6.1.2.1.2.2.1.14.${index}`, bits: 32 },
      { name: `if${index} output errors`, oid: `1.3.6.1.2.1.2.2.1.20.${index}`, bits: 32 },
    ];
    return inputs.map((input) => {
      // A raw or delta series on the same OID cannot feed a rate: keep it apart.
      const existing = this.listSeries().find(
        (series) =>
          series.agentId === agentId &&
          series.oid === input.oid &&
          series.mode === 'rate-per-sec',
      );
      return (
        existing ??
        this.createSeries({
          name: input.name,
          agentId,
          oid: input.oid,
          intervalMs,
          mode: 'rate-per-sec',
          counterBits: input.bits as 32 | 64,
        })
      );
    });
  }

  private decoratePortRates(agentId: string, port: PortViewRow): PortViewRow {
    const series = this.listSeries().filter(
      (item) => item.agentId === agentId && item.mode === 'rate-per-sec',
    );
    const latest = (column: string) => {
      const match = series.find((item) => item.oid === `1.3.6.1.2.1.${column}.${port.index}`);
      return match ? (this.listSamples(match.id, 1).at(-1)?.value ?? undefined) : undefined;
    };
    const inOctetsPerSecond = latest(port.highCapacity ? '31.1.1.1.6' : '2.2.1.10');
    const outOctetsPerSecond = latest(port.highCapacity ? '31.1.1.1.10' : '2.2.1.16');
    const inErrorRate = latest('2.2.1.14');
    const outErrorRate = latest('2.2.1.20');
    const inUtilization =
      inOctetsPerSecond === undefined || !port.speedBitsPerSecond
        ? null
        : interfaceUtilization(inOctetsPerSecond, port.speedBitsPerSecond);
    const outUtilization =
      outOctetsPerSecond === undefined || !port.speedBitsPerSecond
        ? null
        : interfaceUtilization(outOctetsPerSecond, port.speedBitsPerSecond);
    return {
      ...port,
      ...(inOctetsPerSecond === undefined ? {} : { inBitsPerSecond: inOctetsPerSecond * 8 }),
      ...(outOctetsPerSecond === undefined ? {} : { outBitsPerSecond: outOctetsPerSecond * 8 }),
      ...(inUtilization === null ? {} : { inUtilizationPercent: inUtilization }),
      ...(outUtilization === null ? {} : { outUtilizationPercent: outUtilization }),
      ...(inErrorRate === undefined ? {} : { inErrorRate }),
      ...(outErrorRate === undefined ? {} : { outErrorRate }),
    };
  }

  private startReachability(input: {
    kind: 'ping' | 'traceroute';
    target: string;
    count?: number;
    intervalMs?: number;
  }): { handleId: string } {
    if (!/^[A-Za-z0-9._:%-]+$/.test(input.target))
      throw new Error('Reachability target contains invalid characters');
    if (!this.transport.commands) {
      throw new Error('ICMP ping and traceroute are desktop-only; use SNMP discovery on mobile');
    }
    const handleId = this.operationId(input.kind);
    const controller = new AbortController();
    this.operations.set(handleId, controller);
    const windows = this.transport.hostOs === 'win32';
    const command = input.kind === 'ping' ? 'ping' : windows ? 'tracert' : 'traceroute';
    const args =
      input.kind === 'ping'
        ? buildPingArgs(this.transport.hostOs, input.target, input.count, input.intervalMs)
        : windows
          ? ['-d', input.target]
          : ['-n', input.target];
    const lines: string[] = [];
    const options = {
      signal: controller.signal,
      onLine: (line: string, stream: 'stdout' | 'stderr') => {
        lines.push(line);
        this.bus.emit({
          channel: 'tools',
          handleId,
          kind: 'reachability-line',
          payload: { line, stream },
        });
      },
    } as const;
    let run = this.transport.commands.run(command, args, options);
    if (input.kind === 'traceroute' && !windows) {
      run = run.catch(() =>
        this.transport.commands!.run('tracepath', ['-n', input.target], options),
      );
    }
    void run
      .then((result) => {
        if (controller.signal.aborted) {
          this.emitCancelled(handleId);
        } else {
          this.bus.emit({
            channel: 'tools',
            handleId,
            kind: 'done',
            payload: {
              ...result,
              ...(input.kind === 'ping' ? { summary: parsePingSummary(lines) } : {}),
            },
          });
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) {
          this.emitCancelled(handleId);
        } else {
          this.emitToolError(handleId, error);
        }
      })
      .finally(() => this.finishOperation(handleId));
    return { handleId };
  }

  private cancelOperation(handleId: string): void {
    const controller = this.operations.get(handleId);
    if (!controller) return;
    const patternSessionId = this.patternOperations.get(handleId);
    if (patternSessionId) this.updatePatternStatus(patternSessionId, 'cancelled');
    controller.abort();
    this.emitCancelled(handleId);
  }

  private emitCancelled(handleId: string): void {
    if (this.cancellationEvents.has(handleId)) return;
    this.cancellationEvents.add(handleId);
    this.bus.emit({ channel: 'tools', handleId, kind: 'cancelled', payload: {} });
  }

  private finishOperation(handleId: string): void {
    this.operations.delete(handleId);
    this.patternOperations.delete(handleId);
    this.cancellationEvents.delete(handleId);
  }

  private async get(agent: AgentSpec, oids: string[]): Promise<DecodedVarbind[]> {
    if (this.agentTester) return this.agentTester(agent, oids);
    const session = new SnmpSession(agent, this.onPacket);
    try {
      return await session.get(oids);
    } finally {
      session.close();
    }
  }

  private async probeSwitchMap(agentId: string) {
    const session = await this.switchMapSession(agentId);
    try {
      return await new SwitchMapCollectionService(session.client, { now: this.now }).probe();
    } finally {
      session.close();
    }
  }

  private moduleResolver(): { has(module: string): boolean } {
    return { has: (module) => this.mibStore.module(module) !== null };
  }

  private async probeCiscoSnapshot(agentId: string) {
    const session = await this.ciscoSnapshotSession(agentId);
    try {
      return await probeCiscoSnapshot({
        client: session.client,
        options: { modules: this.moduleResolver() },
      });
    } finally {
      session.close();
    }
  }

  private startCiscoSnapshot(input: CiscoSnapshotStartInput): { handleId: string } {
    if (!input.agentId.trim()) throw new Error('Cisco snapshot agent is required');
    const handleId = this.operationId('cisco-snapshot');
    const controller = new AbortController();
    const status: CiscoSnapshotOperationStatus = {
      handleId,
      agentId: input.agentId,
      state: 'queued',
      startedAt: this.now(),
    };
    this.ciscoSnapshotOperations.set(handleId, { controller, status });
    void this.runCiscoSnapshot(handleId, input, controller);
    return { handleId };
  }

  private async runCiscoSnapshot(
    handleId: string,
    input: CiscoSnapshotStartInput,
    controller: AbortController,
  ): Promise<void> {
    const operation = this.ciscoSnapshotOperations.get(handleId);
    if (!operation) return;
    operation.status = { ...operation.status, state: 'running' };
    this.emitCiscoSnapshotStatus(operation.status);
    let session: Awaited<ReturnType<typeof this.ciscoSnapshotSession>> | undefined;
    try {
      session = await this.ciscoSnapshotSession(input.agentId, controller.signal);
      const probe = await probeCiscoSnapshot({
        client: session.client,
        options: { modules: this.moduleResolver() },
      });
      operation.status = { ...operation.status, probe };
      this.emitCiscoSnapshotStatus(operation.status);
      assertNotAborted(controller.signal);
      const result = await collectCiscoSnapshot({
        client: session.client,
        probe,
        options: {
          signal: controller.signal,
          maxRows: input.maxRows,
          sectionTimeoutMs: input.sectionTimeoutMs,
          enabledSections: input.enabledSections,
          now: this.now,
        },
      });
      assertNotAborted(controller.signal);
      if (input.saveSnapshot) {
        this.ciscoSnapshotStore.save({
          agentId: input.agentId,
          snapshot: result,
          retention: input.snapshotRetention,
        });
      }
      const next: CiscoSnapshotOperationStatus = {
        ...operation.status,
        state: 'completed',
        finishedAt: this.now(),
        result,
      };
      operation.status = next;
      this.emitCiscoSnapshotStatus(next);
    } catch (error) {
      const next: CiscoSnapshotOperationStatus = {
        ...operation.status,
        state: controller.signal.aborted ? 'cancelled' : 'failed',
        finishedAt: this.now(),
        error: error instanceof Error ? error.message : String(error),
      };
      operation.status = next;
      this.emitCiscoSnapshotStatus(next);
    } finally {
      session?.close();
    }
  }

  private async cancelCiscoSnapshot(handleId: string): Promise<void> {
    const operation = this.ciscoSnapshotOperations.get(handleId);
    if (!operation) return;
    operation.controller.abort();
    if (operation.status.state === 'queued' || operation.status.state === 'running') {
      operation.status = { ...operation.status, state: 'cancelled', finishedAt: this.now() };
      this.emitCiscoSnapshotStatus(operation.status);
    }
  }

  private async diffCiscoSnapshotHistory(beforeId: string, afterId: string) {
    const before = this.ciscoSnapshotStore.get(beforeId);
    const after = this.ciscoSnapshotStore.get(afterId);
    if (!before || !after) throw new Error('Both Cisco snapshot histories are required');
    return diffCiscoSnapshots(before.snapshot, after.snapshot);
  }

  private async exportCiscoSnapshotHistory(
    snapshotId: string,
    format: 'json' | 'csv' | 'markdown',
  ): Promise<string> {
    const snapshot = this.ciscoSnapshotStore.get(snapshotId);
    if (!snapshot) throw new Error(`Cisco snapshot ${snapshotId} does not exist`);
    if (format === 'json') return exportCiscoSnapshotJson(snapshot.snapshot);
    if (format === 'csv') return exportCiscoSnapshotCsv(snapshot.snapshot);
    return exportCiscoSnapshotMarkdown(snapshot.snapshot);
  }

  private emitCiscoSnapshotStatus(status: CiscoSnapshotOperationStatus): void {
    this.bus.emit({ channel: 'tools', handleId: status.handleId, kind: 'cisco-snapshot-status', payload: status });
  }

  private startSwitchMap(input: {
    agentId: string;
    saveSnapshot?: boolean;
    maxRows?: number;
    staleEvidenceThresholdMs?: number;
    snapshotRetention?: number;
  }): { handleId: string } {
    if (!input.agentId.trim()) throw new Error('Switch map agent is required');
    const handleId = this.operationId('switch-map');
    const controller = new AbortController();
    const status: SwitchMapOperationStatus = {
      handleId,
      agentId: input.agentId,
      state: 'queued',
      rowsCollected: 0,
      truncated: false,
      startedAt: this.now(),
    };
    this.switchMapOperations.set(handleId, { controller, status });
    void this.runSwitchMap(handleId, input, controller);
    return { handleId };
  }

  private async runSwitchMap(
    handleId: string,
    input: {
      agentId: string;
      saveSnapshot?: boolean;
      maxRows?: number;
      staleEvidenceThresholdMs?: number;
      snapshotRetention?: number;
    },
    controller: AbortController,
  ): Promise<void> {
    const operation = this.switchMapOperations.get(handleId);
    if (!operation) return;
    operation.status = { ...operation.status, state: 'running' };
    this.emitSwitchMapStatus(operation.status);
    let session: Awaited<ReturnType<typeof this.switchMapSession>> | undefined;
    try {
      session = await this.switchMapSession(input.agentId);
      const result = await new SwitchMapCollectionService(session.client, {
        maxRows: input.maxRows,
        staleEvidenceThresholdMs: input.staleEvidenceThresholdMs,
        now: this.now,
      }).collect(controller.signal);
      const missingTables = Object.entries(result.probe.roots)
        .filter(([, capability]) => capability.state === 'unsupported' || capability.state === 'failed')
        .map(([root]) => SWITCH_MAP_ROOT_SOURCES[root as SwitchMapRoot]);
      const normalized = normalizeCollectedSwitchMapTables(result.tables, missingTables);
      const normalizedResult = {
        ...normalized,
        warnings: [...normalized.warnings, ...result.warnings],
        diagnostics: [...normalized.diagnostics, ...result.diagnostics],
      };
      const completedResult = { ...result, normalized: normalizedResult };
      const next: SwitchMapOperationStatus = {
        ...operation.status,
        state: completedResult.cancelled ? 'cancelled' : 'completed',
        rowsCollected: completedResult.rowsCollected,
        truncated: completedResult.truncated,
        finishedAt: this.now(),
        result: completedResult,
      };
      if (input.saveSnapshot && completedResult.normalized) {
        this.switchMapStore.save({
          agentId: input.agentId,
          result: completedResult.normalized,
          truncated: completedResult.truncated,
          retention: input.snapshotRetention,
        });
      }
      operation.status = next;
      this.emitSwitchMapStatus(next);
    } catch (error) {
      const next: SwitchMapOperationStatus = {
        ...operation.status,
        state: controller.signal.aborted ? 'cancelled' : 'failed',
        finishedAt: this.now(),
        error: error instanceof Error ? error.message : String(error),
      };
      operation.status = next;
      this.emitSwitchMapStatus(next);
    } finally {
      session?.close();
    }
  }

  private async cancelSwitchMap(handleId: string): Promise<void> {
    const operation = this.switchMapOperations.get(handleId);
    if (!operation) return;
    operation.controller.abort();
    if (operation.status.state === 'queued' || operation.status.state === 'running') {
      operation.status = { ...operation.status, state: 'cancelled', finishedAt: this.now() };
      this.emitSwitchMapStatus(operation.status);
    }
  }

  private async diffSwitchMapSnapshots(beforeId: string, afterId: string) {
    const before = this.switchMapStore.get(beforeId);
    const after = this.switchMapStore.get(afterId);
    if (!before || !after) throw new Error('Both switch map snapshots are required');
    return diffSwitchMaps(before.result, after.result);
  }

  private async exportSwitchMapSnapshot(snapshotId: string, format: 'json' | 'csv'): Promise<string> {
    const snapshot = this.switchMapStore.get(snapshotId);
    if (!snapshot) throw new Error(`Switch map snapshot ${snapshotId} does not exist`);
    return format === 'json' ? exportSwitchMapJson(snapshot.result) : exportSwitchMapCsv(snapshot.result);
  }

  private emitSwitchMapStatus(status: SwitchMapOperationStatus): void {
    this.bus.emit({ channel: 'tools', handleId: status.handleId, kind: 'switch-map-status', payload: status });
  }

  private async switchMapSession(agentId: string): Promise<{
    client: SwitchMapWalkClient;
    close: () => void;
  }> {
    const session = new SnmpSession(await this.agents.resolve(agentId), this.onPacket);
    const client: SwitchMapWalkClient = {
      probe: async (rootOid, signal) => {
        assertNotAborted(signal);
        // A table root has no instance to Get: GetNext shows whether rows exist below it.
        let values: DecodedVarbind[];
        try {
          values = await session.getNext([rootOid]);
        } catch (error) {
          // SNMPv1 reports the end of the MIB view as noSuchName.
          if (!/no.?such/i.test(errorText(error))) throw error;
          values = [];
        }
        assertNotAborted(signal);
        return {
          supported: values.some(
            (value) => !value.isError && value.oid.startsWith(`${rootOid}.`),
          ),
        };
      },
      walk: async (rootOid, options) => {
        assertNotAborted(options.signal);
        const rows: DecodedVarbind[] = [];
        let overflow = false;
        try {
          await session.walk(rootOid, (batch) => {
            if (options.signal.aborted) return;
            if (rows.length + batch.length > options.maxRows) {
              overflow = true;
              rows.push(...batch.slice(0, Math.max(0, options.maxRows - rows.length)));
              return;
            }
            rows.push(...batch);
          }, { maxVarbinds: options.maxRows + 1 });
        } catch (error) {
          if (options.signal.aborted) throw new Error('Operation cancelled');
          if (!/hard cap/i.test(error instanceof Error ? error.message : String(error))) throw error;
          overflow = true;
        }
        assertNotAborted(options.signal);
        return { rows, truncated: overflow };
      },
    };
    return { client, close: () => session.close() };
  }

  private async ciscoSnapshotSession(agentId: string, signal?: AbortSignal): Promise<{
    client: CiscoSnapshotProbeClient;
    close: () => void;
  }> {
    const session = new SnmpSession(await this.agents.resolve(agentId), this.onPacket);
    const close = () => session.close();
    signal?.addEventListener('abort', close, { once: true });
    const client: CiscoSnapshotProbeClient = {
      get: async (oids) => {
        assertNotAborted(signal);
        const values = await session.get([...oids]);
        assertNotAborted(signal);
        return values;
      },
      getNext: async (oids) => {
        assertNotAborted(signal);
        const values = await session.getNext([...oids]);
        assertNotAborted(signal);
        return values;
      },
      walk: async (rootOid) => {
        assertNotAborted(signal);
        const rows: DecodedVarbind[] = [];
        try {
          await session.walk(rootOid, (batch) => {
            if (!signal?.aborted) rows.push(...batch);
          });
        } catch (error) {
          if (signal?.aborted) throw new Error('Operation cancelled');
          throw error;
        }
        assertNotAborted(signal);
        return rows;
      },
    };
    return {
      client,
      close: () => {
        if (signal) signal.removeEventListener('abort', close);
        session.close();
      },
    };
  }

  private requireSeries(id: string): PollSeries {
    const row = this.db.get<PollSeriesRow>('SELECT * FROM poll_series WHERE id=?', [id]);
    if (!row) throw new Error(`Poll series ${id} does not exist`);
    return publicSeries(row);
  }

  private reschedulePolls(): void {
    for (const timer of this.pollTimers.values()) clearInterval(timer);
    this.pollTimers.clear();
    const groups = new Map<string, PollSeries[]>();
    for (const series of this.listSeries().filter((item) => !item.paused)) {
      const key = `${series.agentId}:${series.intervalMs}`;
      const group = groups.get(key) ?? [];
      group.push(series);
      groups.set(key, group);
    }
    for (const [key, group] of groups) {
      const interval = Math.max(250, Math.min(...group.map((series) => series.intervalMs)));
      const agentId = group[0]!.agentId;
      const timer = setInterval(() => {
        if (this.pollInFlight.has(key)) return;
        const fresh = this.listSeries().filter(
          (series) =>
            !series.paused && series.agentId === agentId && series.intervalMs === interval,
        );
        if (fresh.length === 0) return;
        this.pollInFlight.add(key);
        void this.sampleGroup(fresh).finally(() => this.pollInFlight.delete(key));
      }, interval);
      unref(timer);
      this.pollTimers.set(key, timer);
    }
  }

  private operationId(kind: string): string {
    return `${kind}-${this.now()}-${this.sequence++}`;
  }

  private emitToolError(handleId: string, error: unknown): void {
    this.bus.emit({
      channel: 'tools',
      handleId,
      kind: 'error',
      payload: { message: error instanceof Error ? error.message : String(error) },
    });
  }

  private id(prefix: string): string {
    return `${prefix}-${[...this.transport.crypto.randomBytes(10)].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  }
}

const SYS_UPTIME_OID = '1.3.6.1.2.1.1.3.0';

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new Error('Operation cancelled');
}

function publicSeries(row: PollSeriesRow): PollSeries {
  return {
    id: row.id,
    name: row.name,
    agentId: row.agent_id,
    oid: row.oid,
    intervalMs: row.interval_ms,
    mode: row.mode,
    counterBits: row.counter_bits,
    retention: row.retention,
    paused: Boolean(row.paused),
    errorCount: row.error_count,
    nextDueAt: row.next_due_at,
    ...(row.last_error ? { lastError: row.last_error } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function publicSample(row: PollSampleRow): PollSample {
  return {
    id: row.id,
    seriesId: row.series_id,
    sampledAt: row.sampled_at,
    rawValue: row.raw_value,
    value: row.value,
    ...(row.type_name ? { typeName: row.type_name } : {}),
  };
}

function publicPatternSession(
  row: PatternTraceSessionRow,
  seriesIds: string[],
  count: { hitCount: number; successCount: number; errorCount: number },
): PatternTraceSession {
  return {
    id: row.id,
    ...(row.request_id ? { requestId: row.request_id } : {}),
    ...(row.status === 'running' && row.operation_handle_id
      ? { operationHandleId: row.operation_handle_id }
      : {}),
    name: row.name,
    mode: row.mode,
    seriesIds,
    ...(row.chart_id ? { chartId: row.chart_id } : {}),
    cadenceMs: row.cadence_ms,
    startAt: row.start_at,
    endAt: row.end_at,
    color: row.color,
    status: row.status,
    hitCount: count.hitCount,
    successCount: count.successCount,
    errorCount: count.errorCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function publicPatternEvent(row: PatternTraceEventRow): PatternTraceEvent {
  return {
    id: row.id,
    sessionId: row.session_id,
    seriesId: row.series_id,
    hitIndex: row.hit_index,
    hitAt: row.hit_at,
    elapsedMs: row.elapsed_ms,
    ...(row.latency_ms === null ? {} : { latencyMs: row.latency_ms }),
    status: row.status,
    ...(row.error_message ? { errorMessage: row.error_message } : {}),
  };
}

function validatePatternSeries(seriesIds: string[]): string[] {
  const unique = [...new Set(seriesIds)];
  if (unique.length < 1 || unique.length > 8) throw new Error('Patterns require 1 to 8 series');
  return unique;
}

function normalizePatternColor(value: string): string {
  if (!isPatternTraceColor(value)) throw new Error('Pattern color must be a six-digit hex color');
  return value.trim().toLowerCase();
}

async function waitUntil(targetAt: number, signal: AbortSignal, now: () => number): Promise<void> {
  const delay = Math.max(0, targetAt - now());
  if (delay === 0 || signal.aborted) return;
  await new Promise<void>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve();
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, delay);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function validateSeriesDraft(draft: PollSeriesDraft): void {
  if (!draft.name.trim()) throw new Error('Series name is required');
  if (!draft.agentId) throw new Error('Series agent is required');
  normalizeOid(draft.oid);
  if (!Number.isFinite(draft.intervalMs) || draft.intervalMs < 250)
    throw new Error('Poll interval must be at least 250 ms');
  if (!['raw', 'delta', 'rate-per-sec'].includes(draft.mode)) throw new Error('Invalid poll mode');
}

function normalizeOid(oid: string): string {
  const value = oid.trim().replace(/^\./, '');
  if (!/^\d+(?:\.\d+)+$/.test(value)) throw new Error(`Invalid numeric OID: ${oid}`);
  return value;
}

function boundedRetention(value?: number): number {
  return Math.max(10, Math.min(100_000, Math.trunc(value ?? 10_000)));
}

function csv(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function compareThreshold(
  value: number,
  operator: NonNullable<PollWatch['operator']>,
  threshold: number,
): boolean {
  if (operator === '>') return value > threshold;
  if (operator === '<') return value < threshold;
  if (operator === '==') return value === threshold;
  return value !== threshold;
}

function unref(timer: ReturnType<typeof setInterval>): void {
  if (typeof timer === 'object' && timer && 'unref' in timer) {
    (timer as unknown as { unref(): void }).unref();
  }
}

export function buildPortRows(values: WalkValue[]): PortViewRow[] {
  const columns = new Map<string, Map<string, string>>();
  const add = (base: string, column: string, index: string, value: string) => {
    const row = columns.get(index) ?? new Map<string, string>();
    row.set(`${base}:${column}`, value);
    columns.set(index, row);
  };
  for (const value of values) {
    let match = /^1\.3\.6\.1\.2\.1\.2\.2\.1\.(\d+)\.(.+)$/.exec(value.oid);
    if (match?.[1] && match[2]) add('if', match[1], match[2], value.value);
    match = /^1\.3\.6\.1\.2\.1\.31\.1\.1\.1\.(\d+)\.(.+)$/.exec(value.oid);
    if (match?.[1] && match[2]) add('ifx', match[1], match[2], value.value);
  }
  return [...columns.entries()]
    .map(([index, row]) => {
      const highCapacity = row.has('ifx:6') || row.has('ifx:10');
      const highSpeed = Number(row.get('ifx:15')) * 1_000_000;
      const legacySpeed = Number(row.get('if:5'));
      return {
        index,
        name: row.get('ifx:1') ?? row.get('if:2') ?? `if${index}`,
        ...(row.get('ifx:18') ? { alias: row.get('ifx:18') } : {}),
        ...(Number.isFinite(Number(row.get('if:7')))
          ? { adminStatus: Number(row.get('if:7')) }
          : {}),
        ...(Number.isFinite(Number(row.get('if:8')))
          ? { operStatus: Number(row.get('if:8')) }
          : {}),
        ...(Number.isFinite(highSpeed) && highSpeed > 0
          ? { speedBitsPerSecond: highSpeed }
          : Number.isFinite(legacySpeed) && legacySpeed > 0
            ? { speedBitsPerSecond: legacySpeed }
            : {}),
        ...(row.get(highCapacity ? 'ifx:6' : 'if:10')
          ? { inOctets: row.get(highCapacity ? 'ifx:6' : 'if:10') }
          : {}),
        ...(row.get(highCapacity ? 'ifx:10' : 'if:16')
          ? { outOctets: row.get(highCapacity ? 'ifx:10' : 'if:16') }
          : {}),
        ...(row.get('if:14') ? { inErrors: row.get('if:14') } : {}),
        ...(row.get('if:20') ? { outErrors: row.get('if:20') } : {}),
        highCapacity,
      };
    })
    .sort((a, b) => Number(a.index) - Number(b.index));
}
