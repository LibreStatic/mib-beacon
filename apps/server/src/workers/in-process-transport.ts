import type {
  WorkerEventMessage,
  WorkerRequestMessage,
  WorkerResultMessage,
  WorkerSubscribeMessage,
  WorkerUnsubscribeMessage,
} from './protocol';
import { TenantWorkerRuntime, type TenantWorkerRuntimeOptions } from './worker-main';
import type { TenantEngineTransport } from './tenant-engine-client';

/**
 * Test/development transport proving the typed client/runtime contract without
 * pretending to be a production socket or container boundary.
 */
export class InProcessTenantWorkerTransport implements TenantEngineTransport {
  readonly runtime: TenantWorkerRuntime;
  private readonly eventListeners = new Map<string, (event: WorkerEventMessage) => void>();

  constructor(options: Omit<TenantWorkerRuntimeOptions, 'emit'>) {
    this.runtime = new TenantWorkerRuntime({
      ...options,
      emit: (message) => {
        if (message.type === 'event') this.eventListeners.get(message.subscriptionId)?.(message);
      },
    });
  }

  async request(message: WorkerRequestMessage): Promise<WorkerResultMessage> {
    const frames = await this.runtime.receive(message);
    const result = frames.find((frame): frame is WorkerResultMessage => frame.type === 'result');
    if (!result) throw new Error('Worker did not return a request result.');
    return result;
  }

  cancel(message: WorkerRequestMessage): void { this.runtime.cancelRequest(message.requestId); }

  async subscribe(message: WorkerSubscribeMessage, onEvent: (event: WorkerEventMessage) => void): Promise<void> {
    this.eventListeners.set(message.subscriptionId, onEvent);
    try {
      await this.runtime.receive(message);
    } catch (error) {
      this.eventListeners.delete(message.subscriptionId);
      throw error;
    }
  }

  async unsubscribe(message: WorkerUnsubscribeMessage): Promise<void> {
    this.eventListeners.delete(message.subscriptionId);
    await this.runtime.receive(message);
  }
}
