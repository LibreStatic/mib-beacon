export type AutomationTrigger =
  | { kind: 'trap-rule'; trapId: string; ruleId: string }
  | { kind: 'watch-transition'; watchId: string; transition: 'entered' | 'cleared' };

export type AutomationRunState =
  'queued' | 'running' | 'succeeded' | 'failed' | 'uncertain' | 'cancelled';

export interface AutomationRunInput {
  id?: string;
  trigger: AutomationTrigger;
  actionId: string;
  actionKind: string;
  actionOrdinal: number;
  snapshot: Record<string, unknown>;
  nextAttemptAt?: number;
  retryOfRunId?: string;
  now?: number;
}

export interface AutomationRun {
  id: string;
  trigger: AutomationTrigger;
  actionId: string;
  actionKind: string;
  actionOrdinal: number;
  snapshot: Record<string, unknown>;
  state: AutomationRunState;
  attempt: number;
  nextAttemptAt: number;
  leaseOwner?: string;
  leaseExpiresAt?: number;
  createdAt: number;
  updatedAt: number;
  errorCode?: string;
  errorMessage?: string;
  retryOfRunId?: string;
  outputSummary?: Record<string, unknown>;
  revision: number;
}

export interface AutomationEvent {
  id: number;
  runId: string;
  fromState?: AutomationRunState;
  toState: AutomationRunState;
  at: number;
  detail?: Record<string, unknown>;
}

export interface AutomationProfile {
  id: string;
  kind: 'smtp' | 'command-template' | 'shell-script' | 'sound';
  name: string;
  config: Record<string, unknown>;
  /** Secret material is never returned; this only tells the UI a credential exists. */
  credentialRequired?: boolean;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

/** Write-only profile input. Secret material is consumed by the engine and never persisted in SQLite. */
export interface AutomationProfileDraft {
  id?: string;
  kind: AutomationProfile['kind'];
  name: string;
  config: Record<string, unknown>;
  secret?: string;
  clearSecret?: boolean;
  enabled?: boolean;
  /** Optimistic concurrency guard for an update. */
  expectedUpdatedAt?: number;
}

export interface AutomationProfileTestResult {
  ok: boolean;
  phase?: 'configuration' | 'secret' | 'connect' | 'tls' | 'auth' | 'accepted' | 'unknown';
  message: string;
}

export interface AutomationSettings {
  commandActionsEnabled: boolean;
  shellActionsEnabled: boolean;
  /** Maximum action runs queued per rule or watch in any 60 seconds. */
  rateLimitPerMinute: number;
  retentionDays: number;
  trapNotifications: boolean;
  watchNotifications: boolean;
  /** Holds queued runs without starting them until resumed. */
  queuePaused: boolean;
}

export class AutomationStateConflictError extends Error {
  readonly code = 'AUTOMATION_STATE_CONFLICT';

  constructor(message = 'Automation run changed before this transition completed.') {
    super(message);
    this.name = 'AutomationStateConflictError';
  }
}
