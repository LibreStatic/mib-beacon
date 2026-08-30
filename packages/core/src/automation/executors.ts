import type {
  EmailClient,
  EmailRequest,
  NotificationSink,
  SecretStore,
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
  forwardTrap?: (snapshot: Record<string, unknown>) => Promise<void>;
  runCommand?: (kind: 'command' | 'shell', snapshot: Record<string, unknown>) => Promise<void>;
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** Creates narrow action executors. It intentionally accepts only run snapshots, never EngineAPI or SQLite. */
export function createAutomationExecutor(
  dependencies: AutomationExecutorDependencies,
): AutomationExecutor {
  return {
    async execute(run: AutomationRun): Promise<AutomationExecutionResult> {
      const snapshot = run.snapshot;
      switch (run.actionKind) {
        case 'notify':
          if (!dependencies.notifications) throw new Error('Notification capability unavailable.');
          await dependencies.notifications.notify({
            title: text(snapshot.title, 'MIB Beacon'),
            body: text(snapshot.body),
          });
          return { state: 'succeeded' };
        case 'sound':
          if (!dependencies.sounds) throw new Error('Sound capability unavailable.');
          await dependencies.sounds.play(text(snapshot.soundId), Math.max(1, Math.min(3, Number(snapshot.repeat) || 1)) as 1 | 2 | 3);
          return { state: 'succeeded' };
        case 'email': {
          if (!dependencies.email || !dependencies.secrets || !dependencies.smtpProfile) {
            throw new Error('SMTP capability unavailable.');
          }
          const profile = await dependencies.smtpProfile(text(snapshot.profileId));
          if (!profile) throw new Error('SMTP profile not found.');
          const password = await dependencies.secrets.get(profile.passwordRef);
          if (!password) throw new Error('SMTP secret unavailable.');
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
          if (!dependencies.forwardTrap) throw new Error('Trap forwarding capability unavailable.');
          await dependencies.forwardTrap(snapshot);
          return { state: 'succeeded' };
        case 'command':
        case 'shell':
          if (!dependencies.runCommand) throw new Error(`${run.actionKind} capability unavailable.`);
          await dependencies.runCommand(run.actionKind, snapshot);
          return { state: 'succeeded' };
        default:
          return { state: 'failed', errorCode: 'UNKNOWN_ACTION', errorMessage: run.actionKind };
      }
    },
  };
}
