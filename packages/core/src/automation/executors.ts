import type {
  EmailClient,
  EmailRequest,
  NotificationSink,
  SecretStore,
  SmtpDeliveryError,
  SoundPlayer,
} from '@mibbeacon/transport';
import type { AutomationRun } from './types';
import type { AutomationExecutor, AutomationExecutionResult } from './scheduler';

export interface AutomationSmtpProfile {
  host: string;
  port: number;
  secure: boolean;
  username: string;
  passwordRef: string;
  ca?: string;
}

export interface AutomationExecutorDependencies {
  notifications?: NotificationSink;
  sounds?: SoundPlayer;
  email?: EmailClient;
  secrets?: SecretStore;
  smtpProfile?: (profileId: string) => Promise<AutomationSmtpProfile | null>;
  /** False when the user turned off notifications for this kind of trigger. */
  notificationsAllowed?: (trigger: AutomationRun['trigger']) => boolean;
  forwardTrap?: (snapshot: Record<string, unknown>) => Promise<void>;
  runCommand?: (kind: 'command' | 'shell', snapshot: Record<string, unknown>) => Promise<void>;
}

/** A failure whose outcome is known: the side effect did not happen. */
export class AutomationActionError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'AutomationActionError';
  }
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function unavailable(what: string): never {
  throw new AutomationActionError('CAPABILITY_UNAVAILABLE', `${what} capability unavailable.`);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function deliver(
  run: AutomationRun,
  dependencies: AutomationExecutorDependencies,
): Promise<AutomationExecutionResult> {
  const snapshot = run.snapshot;
  switch (run.actionKind) {
    case 'notify':
      if (!dependencies.notifications) unavailable('Notification');
      if (dependencies.notificationsAllowed?.(run.trigger) === false) {
        throw new AutomationActionError(
          'NOTIFICATIONS_DISABLED',
          'Notifications for this trigger are turned off in Settings.',
        );
      }
      try {
        await dependencies.notifications.notify({
          title: text(snapshot.title, 'MIB Beacon'),
          body: text(snapshot.body),
        });
      } catch (error) {
        throw new AutomationActionError('NOTIFICATION_FAILED', messageOf(error));
      }
      return { state: 'succeeded' };
    case 'sound':
      if (!dependencies.sounds) unavailable('Sound');
      try {
        await dependencies.sounds.play(
          text(snapshot.soundId),
          Math.max(1, Math.min(3, Number(snapshot.repeat) || 1)) as 1 | 2 | 3,
        );
      } catch (error) {
        throw new AutomationActionError('SOUND_FAILED', messageOf(error));
      }
      return { state: 'succeeded' };
    case 'email': {
      if (!dependencies.email || !dependencies.secrets || !dependencies.smtpProfile) {
        unavailable('SMTP');
      }
      const profile = await dependencies.smtpProfile(text(snapshot.profileId));
      if (!profile) {
        throw new AutomationActionError('SMTP_PROFILE', 'SMTP profile not found or incomplete.');
      }
      const password = await dependencies.secrets.get(profile.passwordRef);
      if (!password) throw new AutomationActionError('SMTP_SECRET', 'SMTP secret unavailable.');
      const request: EmailRequest = {
        host: profile.host,
        port: profile.port,
        secure: profile.secure,
        username: profile.username,
        password,
        to: Array.isArray(snapshot.to) ? snapshot.to.map(String) : [],
        subject: text(snapshot.subject),
        text: text(snapshot.body),
        ...(profile.ca ? { ca: profile.ca } : {}),
      };
      const result = await dependencies.email.send(request);
      if (result.rejected.length > 0) {
        return {
          state: 'failed',
          errorCode: 'SMTP_REJECTED',
          errorMessage: `${result.rejected.length} recipient(s) rejected`,
        };
      }
      return { state: 'succeeded', outputSummary: { accepted: result.accepted.length } };
    }
    case 'forward-trap':
      if (!dependencies.forwardTrap) unavailable('Trap forwarding');
      await dependencies.forwardTrap(snapshot);
      return { state: 'succeeded' };
    case 'command':
    case 'shell':
      if (!dependencies.runCommand) unavailable(run.actionKind);
      await dependencies.runCommand(run.actionKind, snapshot);
      return { state: 'succeeded' };
    default:
      return { state: 'failed', errorCode: 'UNKNOWN_ACTION', errorMessage: run.actionKind };
  }
}

/** Creates narrow action executors. It intentionally accepts only run snapshots, never EngineAPI or SQLite. */
export function createAutomationExecutor(
  dependencies: AutomationExecutorDependencies,
): AutomationExecutor {
  return {
    async execute(run: AutomationRun): Promise<AutomationExecutionResult> {
      try {
        return await deliver(run, dependencies);
      } catch (error) {
        if (error instanceof AutomationActionError) {
          return {
            state: 'failed',
            errorCode: error.code,
            errorMessage: error.message,
            retryable: error.retryable,
          };
        }
        const smtp = error as Partial<SmtpDeliveryError>;
        if (run.actionKind === 'email' && smtp.notAccepted === true) {
          return {
            state: 'failed',
            errorCode: `SMTP_${String(smtp.phase).toUpperCase()}`,
            errorMessage: messageOf(error),
            retryable: smtp.retryable === true,
          };
        }
        // Anything else may have happened after the side effect was accepted.
        throw error;
      }
    },
  };
}
