/**
 * SNMP operations started through the API. Their state is persisted, so a restart reports
 * an interrupted one instead of forgetting it. Results stay in server memory: tenant data
 * is never written to the control database.
 */
import { randomUUID } from 'node:crypto';
import type { ControlPlaneStore } from '@mibbeacon/control-plane';
import type { RawEngineEvent, TenantEventHub } from '../events/tenant-events';
import type { TenantEngineGateway } from './engine-gateway';
import { ApiError } from './router';

export const MAX_OPERATION_RESULTS = 10_000;
const MAX_OPERATIONS_PER_TENANT = 100;

const MIB = 1024 * 1024;
/** Retained result memory. A device chooses the size of its values, so counts are not enough. */
export const DEFAULT_RESULT_LIMITS = {
  operationBytes: 16 * MIB,
  tenantBytes: 48 * MIB,
  totalBytes: 160 * MIB,
} as const;

export type ResultLimits = { readonly [K in keyof typeof DEFAULT_RESULT_LIMITS]: number };

export type TruncationReason = 'result_count' | 'operation_size' | 'tenant_size' | 'server_size';

/** A close estimate of the heap a JSON value holds; strings dominate. */
function sizeOf(value: unknown): number {
  if (typeof value === 'string') return 24 + value.length * 2;
  if (value === null || typeof value !== 'object') return 16;
  let size = 48;
  for (const item of Object.values(value)) size += 16 + sizeOf(item);
  return size;
}

export type OperationState = 'running' | 'succeeded' | 'failed' | 'cancelled' | 'uncertain';

export interface OperationRecord {
  id: string;
  tenantId: string;
  kind: string;
  agentId: string;
  state: OperationState;
  revision: number;
  createdAt: number;
  updatedAt: number;
  resultCount: number;
  truncated: boolean;
  /** Which limit cut the results. */
  truncationReason: TruncationReason | null;
  error: { code: string; message: string } | null;
  results: unknown[];
  /** False after a restart: the results were held by the previous server process. */
  resultsAvailable: boolean;
  handleId: string | null;
}

/** Where operation state survives a restart. */
export type OperationJournal = Pick<
  ControlPlaneStore,
  'saveApiOperation' | 'listApiOperations' | 'deleteApiOperation'
>;

type Persisted = Omit<OperationRecord, 'results' | 'resultsAvailable' | 'handleId'>;

/** Results of these can be had again, so a full budget cancels the device exchange. */
const STREAMING_KINDS = new Set(['walk', 'table-fetch']);

export class OperationRegistry {
  private readonly operations = new Map<string, OperationRecord>();
  private readonly observers = new Map<string, () => void>();

  private readonly sizes = new Map<string, number>();
  private readonly limits: ResultLimits;

  constructor(
    private readonly gateway: TenantEngineGateway,
    private readonly hub: TenantEventHub,
    private readonly journal: OperationJournal,
    limits: Partial<ResultLimits> = {},
  ) {
    this.limits = { ...DEFAULT_RESULT_LIMITS, ...limits };
    for (const { id, record } of journal.listApiOperations()) {
      const stored: OperationRecord = {
        ...(record as Persisted),
        // Records of an earlier release have none.
        truncationReason: (record as Persisted).truncationReason ?? null,
        results: [],
        resultsAvailable: (record as Persisted).resultCount === 0,
        handleId: null,
      };
      this.operations.set(id, stored);
      // Nothing can report on it any more; a write may already have reached the device.
      if (stored.state === 'running') {
        stored.error = { code: 'SERVER_RESTARTED', message: 'The server restarted.' };
        this.finish(stored, stored.kind === 'set' ? 'uncertain' : 'failed');
      }
    }
  }

  list(tenantId: string): OperationRecord[] {
    return [...this.operations.values()].filter((item) => item.tenantId === tenantId);
  }

  get(tenantId: string, id: string): OperationRecord {
    const record = this.operations.get(id);
    if (!record || record.tenantId !== tenantId)
      throw new ApiError(404, 'not_found', 'The operation does not exist.');
    return record;
  }

  async start(
    tenantId: string,
    request: { kind: string; agentId: string } & Record<string, unknown>,
  ): Promise<OperationRecord> {
    this.evict(tenantId);
    // Events can arrive before the start call returns the engine handle.
    const early: RawEngineEvent[] = [];
    let started = false;
    let handleId: string | null = null;
    const now = Date.now();
    const record: OperationRecord = {
      id: randomUUID(),
      tenantId,
      kind: request.kind,
      agentId: request.agentId,
      state: 'running',
      revision: 1,
      createdAt: now,
      updatedAt: now,
      resultCount: 0,
      truncated: false,
      truncationReason: null,
      error: null,
      results: [],
      resultsAvailable: true,
      handleId: null,
    };
    let earlyBytes = 0;
    let earlyDropped = false;
    // The slot is taken before the first await, so parallel starts cannot pass the limit.
    this.operations.set(record.id, record);
    let release: (() => void) | undefined;
    try {
      release = await this.hub.observe(tenantId, (event) => {
        if (event === null) {
          if (started && record.state === 'running') this.lose(record);
          return;
        }
        if (event.channel !== 'ops' || !event.handleId) return;
        if (!started) {
          const size = sizeOf(event.payload);
          if (early.length < 1_000 && earlyBytes + size <= this.limits.operationBytes) {
            earlyBytes += size;
            early.push(event);
          } else earlyDropped = true;
        } else if (event.handleId === handleId) this.apply(record, event);
      });
      // Written before dispatch: a crash in between must still be reported.
      this.save(record);
      const handle = (await this.gateway.call(tenantId, 'ops.start', [request], {
        sideEffect: true,
      })) as { handleId: string };
      handleId = handle.handleId;
    } catch (error) {
      release?.();
      // A read can be repeated; a write whose outcome is unknown must be reconciled.
      if (!(error instanceof ApiError) || error.code !== 'uncertain' || request.kind !== 'set') {
        this.operations.delete(record.id);
        this.journal.deleteApiOperation(record.id);
        throw error;
      }
      record.state = 'uncertain';
      this.save(record);
    }
    started = true;
    record.handleId = handleId;
    this.observers.set(record.id, release!);
    if (earlyDropped) this.cut(record, 'operation_size');
    for (const event of early) if (event.handleId === handleId) this.apply(record, event);
    if (record.state !== 'running') this.release(record.id);
    return record;
  }

  async cancel(tenantId: string, id: string): Promise<OperationRecord> {
    const record = this.get(tenantId, id);
    if (record.state !== 'running' || !record.handleId) return record;
    await this.gateway.call(tenantId, 'ops.cancel', [record.handleId], { sideEffect: true });
    if (record.state === 'running')
      // A dispatched write may already have reached the device.
      this.finish(record, record.kind === 'set' ? 'uncertain' : 'cancelled');
    return record;
  }

  private apply(record: OperationRecord, event: RawEngineEvent): void {
    if (record.state !== 'running') return;
    if (event.kind === 'batch' && Array.isArray(event.payload)) {
      let bytes = this.sizes.get(record.id) ?? 0;
      let full: TruncationReason | null = null;
      for (const item of event.payload) {
        const size = sizeOf(item);
        if (record.results.length >= MAX_OPERATION_RESULTS) full = 'result_count';
        else if (bytes + size > this.limits.operationBytes) full = 'operation_size';
        else full = this.makeRoom(record.tenantId, size);
        if (full) break;
        record.results.push(item);
        bytes += size;
        this.sizes.set(record.id, bytes);
      }
      record.resultCount = record.results.length;
      record.revision += 1;
      record.updatedAt = Date.now();
      if (full) this.cut(record, full);
    } else if (event.kind === 'done') this.finish(record, 'succeeded');
    else if (event.kind === 'error') {
      const error = event.payload as { code?: string; message?: string } | null;
      record.error = {
        code: error?.code ?? 'INTERNAL',
        message: error?.message ?? 'The operation failed.',
      };
      this.finish(
        record,
        error?.code === 'CANCELLED' && record.kind !== 'set'
          ? 'cancelled'
          : record.kind === 'set' && /TIMEOUT|CANCELLED/.test(record.error.code)
            ? 'uncertain'
            : 'failed',
      );
    }
  }

  /** Marks the results as cut, and stops a walk that has nowhere to put the rest. */
  private cut(record: OperationRecord, reason: TruncationReason): void {
    record.truncated = true;
    record.truncationReason ??= reason;
    if (record.state !== 'running' || !STREAMING_KINDS.has(record.kind)) return;
    if (record.handleId)
      void this.gateway
        .call(record.tenantId, 'ops.cancel', [record.handleId], { sideEffect: true })
        .catch(() => undefined);
    this.finish(record, 'succeeded');
  }

  /** Frees finished results until `size` more bytes fit; returns the limit that does not. */
  private makeRoom(tenantId: string, size: number): TruncationReason | null {
    for (;;) {
      let total = 0;
      const byTenant = new Map<string, number>();
      for (const [id, bytes] of this.sizes) {
        const owner = this.operations.get(id)!.tenantId;
        byTenant.set(owner, (byTenant.get(owner) ?? 0) + bytes);
        total += bytes;
      }
      if ((byTenant.get(tenantId) ?? 0) + size > this.limits.tenantBytes) {
        if (!this.dropOldestResults(tenantId)) return 'tenant_size';
      } else if (total + size > this.limits.totalBytes) {
        // The largest holder gives way first, so one tenant cannot starve the others.
        const largest = [...byTenant].sort((left, right) => right[1] - left[1]);
        if (!largest.some(([owner]) => this.dropOldestResults(owner))) return 'server_size';
      } else return null;
    }
  }

  private dropOldestResults(tenantId: string): boolean {
    for (const id of this.sizes.keys()) {
      const record = this.operations.get(id)!;
      if (record.tenantId !== tenantId || record.state === 'running') continue;
      record.results = [];
      record.resultsAvailable = false;
      record.revision += 1;
      this.sizes.delete(id);
      return true;
    }
    return false;
  }

  private lose(record: OperationRecord): void {
    record.error = { code: 'WORKER_LOST', message: 'The tenant worker was replaced.' };
    this.finish(record, record.kind === 'set' ? 'uncertain' : 'failed');
  }

  private finish(record: OperationRecord, state: OperationState): void {
    record.state = state;
    record.revision += 1;
    record.updatedAt = Date.now();
    this.save(record);
    this.release(record.id);
  }

  private save(record: OperationRecord): void {
    const { results: _results, resultsAvailable: _available, handleId: _handle, ...state } = record;
    this.journal.saveApiOperation(record.id, record.tenantId, state);
  }

  private release(id: string): void {
    this.observers.get(id)?.();
    this.observers.delete(id);
  }

  private evict(tenantId: string): void {
    const mine = this.list(tenantId);
    if (mine.length < MAX_OPERATIONS_PER_TENANT) return;
    const finished = mine.find((item) => item.state !== 'running');
    if (!finished)
      throw new ApiError(429, 'too_many_operations', 'Too many operations are running.');
    this.operations.delete(finished.id);
    this.sizes.delete(finished.id);
    this.journal.deleteApiOperation(finished.id);
  }
}
