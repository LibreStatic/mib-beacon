import type { ControlAuditEvent, ControlAuthKind, ControlPlaneStore } from './store';

export interface AuditRecordInput {
  actorIdentityId: string | null;
  authKind: ControlAuthKind;
  tenantId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: string;
  ipAddress: string | null;
  requestId: string | null;
  metadata?: Record<string, unknown>;
  createdAt?: number;
}

export interface AuditQuery {
  tenantId?: string;
  limit?: number;
}

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
const MAX_DEPTH = 5;
const MAX_KEYS = 100;
const MAX_ARRAY_ITEMS = 100;
const MAX_STRING_LENGTH = 1_000;
const SECRET_KEY = /(password|passwd|totp|token|secret|private.?key|credential|community|auth|priv)/i;

/** Redacted, bounded audit facade shared by local and future HTTP callers. */
export class AuditService {
  constructor(private readonly store: ControlPlaneStore) {}

  record(input: AuditRecordInput): ControlAuditEvent {
    return this.store.appendAudit({ ...input, metadata: sanitizeAuditMetadata(input.metadata ?? {}) });
  }

  list(query: AuditQuery = {}): ControlAuditEvent[] {
    const limit = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(query.limit ?? DEFAULT_LIMIT)));
    const events = this.store.listAuditEvents().filter((event) => query.tenantId === undefined || event.tenantId === query.tenantId);
    return events.slice(0, limit).map((event) => ({ ...event, metadata: sanitizeAuditMetadata(event.metadata) }));
  }
}

export function sanitizeAuditMetadata(value: Record<string, unknown>): Record<string, unknown> {
  const seen = new WeakSet<object>();
  const visit = (item: unknown, keyPath: string, depth: number): unknown => {
    if (SECRET_KEY.test(keyPath)) return '[REDACTED]';
    if (typeof item === 'string') return item.length > MAX_STRING_LENGTH ? `${item.slice(0, MAX_STRING_LENGTH - 1)}…` : item;
    if (item === null || typeof item !== 'object') return item;
    if (depth >= MAX_DEPTH) return '[TRUNCATED]';
    if (seen.has(item)) return '[CIRCULAR]';
    seen.add(item);
    if (Array.isArray(item)) return item.slice(0, MAX_ARRAY_ITEMS).map((child, index) => visit(child, `${keyPath}[${index}]`, depth + 1));
    return Object.fromEntries(Object.entries(item).slice(0, MAX_KEYS).map(([key, child]) => [key, visit(child, `${keyPath}.${key}`, depth + 1)]));
  };
  const result = visit(value, 'metadata', 0);
  return result && typeof result === 'object' && !Array.isArray(result) ? result as Record<string, unknown> : {};
}
