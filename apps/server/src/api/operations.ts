/**
 * SNMP operations started through the API. Results stay in server memory: tenant data is
 * never written to the control database.
 */
import { randomUUID } from 'node:crypto';
import type { RawEngineEvent, TenantEventHub } from '../events/tenant-events';
import type { TenantEngineGateway } from './engine-gateway';
import { ApiError } from './router';

export const MAX_OPERATION_RESULTS = 10_000;
const MAX_OPERATIONS_PER_TENANT = 100;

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
  error: { code: string; message: string } | null;
  results: unknown[];
  handleId: string | null;
}

export class OperationRegistry {
  private readonly operations = new Map<string, OperationRecord>();
  private readonly observers = new Map<string, () => void>();

  constructor(
    private readonly gateway: TenantEngineGateway,
    private readonly hub: TenantEventHub,
  ) {}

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
    let record: OperationRecord | null = null;
    let handleId: string | null = null;
    const release = await this.hub.observe(tenantId, (event) => {
      if (event === null) {
        if (record?.state === 'running') this.lose(record);
        return;
      }
      if (event.channel !== 'ops' || !event.handleId) return;
      if (!record) {
        if (early.length < 1_000) early.push(event);
      } else if (event.handleId === handleId) this.apply(record, event);
    });
    try {
      const handle = (await this.gateway.call(tenantId, 'ops.start', [request], {
        sideEffect: true,
      })) as { handleId: string };
      handleId = handle.handleId;
    } catch (error) {
      release();
      // A read can be repeated; a write whose outcome is unknown must be reconciled.
      if (!(error instanceof ApiError) || error.code !== 'uncertain' || request.kind !== 'set')
        throw error;
    }
    const now = Date.now();
    record = {
      id: randomUUID(),
      tenantId,
      kind: request.kind,
      agentId: request.agentId,
      state: handleId ? 'running' : 'uncertain',
      revision: 1,
      createdAt: now,
      updatedAt: now,
      resultCount: 0,
      truncated: false,
      error: null,
      results: [],
      handleId,
    };
    this.operations.set(record.id, record);
    this.observers.set(record.id, release);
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
      const room = MAX_OPERATION_RESULTS - record.results.length;
      record.results.push(...event.payload.slice(0, Math.max(0, room)));
      record.truncated ||= event.payload.length > room;
      record.resultCount = record.results.length;
      record.revision += 1;
      record.updatedAt = Date.now();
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

  private lose(record: OperationRecord): void {
    record.error = { code: 'WORKER_LOST', message: 'The tenant worker was replaced.' };
    this.finish(record, record.kind === 'set' ? 'uncertain' : 'failed');
  }

  private finish(record: OperationRecord, state: OperationState): void {
    record.state = state;
    record.revision += 1;
    record.updatedAt = Date.now();
    this.release(record.id);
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
  }
}
