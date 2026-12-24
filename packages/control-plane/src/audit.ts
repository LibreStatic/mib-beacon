import { rateAddress } from './address';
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

const COALESCE_WINDOW_MS = 15 * 60 * 1_000;
const MAX_COALESCED_KEYS = 10_000;

interface Window {
  since: number;
  written: number;
  repeats: number;
  readonly event: AuditRecordInput;
}

/**
 * Audit rows cannot be deleted, so what a caller can repeat for free is combined: the
 * first `limit` events of one actor, action, outcome, and address are written as they
 * are, and the rest of the window becomes one row with their number.
 */
export class AuditCoalescer {
  private readonly windows = new Map<string, Window>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly store: ControlPlaneStore,
    private readonly now: () => number = Date.now,
    private readonly windowMs = COALESCE_WINDOW_MS,
  ) {}

  append(event: AuditRecordInput, limit: number): void {
    this.flush();
    const key = JSON.stringify([
      event.actorIdentityId,
      event.authKind,
      // A service account has no identity; its ID is the target of its own refusals.
      event.actorIdentityId ? null : event.targetId,
      event.tenantId,
      event.action,
      event.outcome,
      event.metadata?.status ?? null,
      event.ipAddress && rateAddress(event.ipAddress),
    ]);
    let window = this.windows.get(key);
    if (!window) {
      window = { since: this.now(), written: 0, repeats: 0, event };
      this.windows.set(key, window);
      if (this.windows.size > MAX_COALESCED_KEYS) this.close(this.windows.keys().next().value!);
    }
    if (window.written < limit) {
      window.written += 1;
      this.store.appendAudit({ ...event, metadata: event.metadata ?? {} });
      return;
    }
    window.repeats += 1;
    this.schedule();
  }

  /** Writes the counts of every window that has ended. */
  flush(): void {
    const cutoff = this.now() - this.windowMs;
    // Insertion order is start order, so the first open window ends the search.
    for (const [key, window] of this.windows) {
      if (window.since > cutoff) break;
      this.close(key);
    }
  }

  private close(key: string): void {
    const window = this.windows.get(key)!;
    this.windows.delete(key);
    if (!window.repeats) return;
    this.store.appendAudit({
      ...window.event,
      requestId: null,
      metadata: { ...window.event.metadata, repeats: window.repeats, since: window.since },
    });
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      try {
        this.flush();
        if ([...this.windows.values()].some((window) => window.repeats)) this.schedule();
      } catch {
        // The store has been closed.
      }
    }, this.windowMs);
    this.timer.unref?.();
  }
}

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
