import { parseToSnapshot } from '../parser';
import { validateParserRequest } from './protocol';
import type { ParserJobProgress, ParserJobRequest, ParserJobResult } from './protocol';

export type WebParserWorkerRequest =
  | { type: 'parse'; jobId: string; request: ParserJobRequest }
  | { type: 'cancel'; jobId: string; reason?: string };

export type WebParserWorkerResponse =
  | { type: 'progress'; jobId: string; progress: ParserJobProgress }
  | { type: 'result'; jobId: string; result: ParserJobResult }
  | { type: 'error'; jobId: string; error: { code: string; message: string } };

interface WorkerScope {
  postMessage(message: WebParserWorkerResponse): void;
  onmessage: ((event: { data: unknown }) => void) | null;
}

interface ActiveJob {
  jobId: string;
  cancelled: boolean;
  reason?: string;
}

const scope = globalThis as unknown as WorkerScope;
const MAX_ERROR_MESSAGE = 1_000;

function boundedMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, MAX_ERROR_MESSAGE);
}

function errorCode(error: unknown): string {
  const message = boundedMessage(error).toLowerCase();
  if (message.includes('protocol version')) return 'PARSER_PROTOCOL_VERSION';
  if (message.includes('input hash')) return 'PARSER_INPUT_HASH';
  return 'PARSER_FAILED';
}

function isRequest(value: unknown): value is WebParserWorkerRequest {
  if (!value || typeof value !== 'object') return false;
  const message = value as { type?: unknown; jobId?: unknown };
  return (message.type === 'parse' || message.type === 'cancel') && typeof message.jobId === 'string';
}

function post(message: WebParserWorkerResponse): void {
  scope.postMessage(message);
}

if (typeof scope.postMessage === 'function') {
  let active: ActiveJob | null = null;
  scope.onmessage = (event) => {
    const message = event.data;
    if (!isRequest(message)) return;
    if (message.type === 'cancel') {
      if (active?.jobId === message.jobId) {
        active.cancelled = true;
        active.reason = message.reason;
      }
      return;
    }
    if (active) {
      post({ type: 'error', jobId: message.jobId, error: { code: 'PARSER_WORKER_BUSY', message: 'Parser worker is already processing a job' } });
      return;
    }

    const job: ActiveJob = { jobId: message.jobId, cancelled: false };
    active = job;
    void (async () => {
      try {
        validateParserRequest(message.request);
        const snapshot = await parseToSnapshot(
          message.request.files,
          message.request.options,
          (progress) => {
            post({
              type: 'progress',
              jobId: job.jobId,
              progress: {
                protocolVersion: message.request.protocolVersion,
                inputHash: message.request.inputHash,
                progress,
              },
            });
          },
          () => job.cancelled,
        );
        post({
          type: 'result',
          jobId: job.jobId,
          result: { protocolVersion: message.request.protocolVersion, snapshot },
        });
      } catch (error) {
        post({ type: 'error', jobId: job.jobId, error: { code: errorCode(error), message: boundedMessage(error) } });
      } finally {
        if (active === job) active = null;
      }
    })();
  };
}
