interface Closable {
  close(): void;
}

interface PoolEntry<T extends Closable> {
  session: T | null;
  tail: Promise<void>;
  /** The task that currently holds the session, if any. */
  running: Promise<unknown>;
}

/** Reuses a session per target and serializes work that shares that session. */
export class SerializedSessionPool<T extends Closable> {
  private readonly entries = new Map<string, PoolEntry<T>>();

  run<R>(key: string, create: () => T, task: (session: T) => Promise<R>): Promise<R> {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { session: null, tail: Promise.resolve(), running: Promise.resolve() };
      this.entries.set(key, entry);
    }
    const current = entry;
    const result = current.tail.then(() => {
      // Resolved when the task starts, not when it is queued: cancelling or
      // editing the agent must not leave pending work on a closed session.
      current.session ??= create();
      const running = task(current.session);
      current.running = running.catch(() => undefined);
      return running;
    });
    current.tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  /** Retire the session; queued and later tasks create a fresh one. */
  invalidate(key: string): void {
    const entry = this.entries.get(key);
    if (!entry?.session) return;
    const retired = entry.session;
    entry.session = null;
    void entry.running.finally(() => retired.close());
  }

  close(): void {
    for (const entry of this.entries.values()) {
      const retired = entry.session;
      entry.session = null;
      if (retired) void entry.running.finally(() => retired.close());
    }
    this.entries.clear();
  }
}
