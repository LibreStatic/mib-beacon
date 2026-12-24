import { describe, expect, it, vi } from 'vitest';
import { ApplianceApiError } from '@mibbeacon/appliance-client';

import {
  adminSections,
  createMutationQueue,
  createResource,
  errorKey,
} from './appliance-admin-state';
import { createI18n, createTypedTranslator } from './i18n';
import { applianceAdmin } from './i18n/locales/appliance-admin';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};
const refusal = (status: number, code: string) => new ApplianceApiError(status, code, code);

describe('administration state', () => {
  it('never lets a stale load overwrite a newer one, and keeps data after a failure', async () => {
    const loads = [deferred<string>(), deferred<string>(), deferred<string>()];
    let next = 0;
    const resource = createResource(() => loads[next++]!.promise);
    const first = resource.reload();
    const second = resource.reload();
    loads[1]!.resolve('new');
    await second;
    loads[0]!.resolve('old');
    await first;
    expect(resource.state()).toMatchObject({ status: 'ready', data: 'new' });
    const third = resource.reload();
    loads[2]!.reject(refusal(503, 'worker_unavailable'));
    await third;
    expect(resource.state()).toMatchObject({ status: 'error', data: 'new' });
  });

  it('reports an expired session found while loading', async () => {
    const resource = createResource(async () => {
      throw refusal(401, 'unauthorized');
    });
    await resource.reload();
    expect(resource.state().expired).toBe(true);
  });

  it('shows queued, updating, success, rejection, and uncertainty, reconciling each time', async () => {
    const reconcile = vi.fn(async () => {});
    const expired = vi.fn();
    const queue = createMutationQueue({ reconcile, onSessionExpired: expired });
    const seen: string[] = [];
    queue.subscribe(() => seen.push(queue.state().phase));
    const gate = deferred<void>();
    const first = queue.run(() => gate.promise);
    const second = queue.run(async () => {
      throw refusal(409, 'revision_conflict');
    });
    expect(queue.state().phase).toBe('queued');
    gate.resolve();
    expect(await first).toBe(true);
    expect(await second).toBe(false);
    expect(seen).toContain('updating');
    expect(queue.state()).toEqual({
      phase: 'error',
      message: 'appliance.admin.errorConflict',
    });
    await queue.run(async () => {
      throw refusal(0, 'network');
    });
    expect(queue.state().phase).toBe('uncertain');
    expect(reconcile).toHaveBeenCalledTimes(3);
    await queue.run(async () => {
      throw refusal(401, 'unauthorized');
    });
    expect(expired).toHaveBeenCalledOnce();
  });

  it('opens only the sections a role may use', () => {
    expect(adminSections({ applianceAdmin: true, tenants: [] })).toContain('providers');
    expect(adminSections({ applianceAdmin: false, tenants: [{ role: 'tenant-admin' }] })).toEqual([
      'account',
      'members',
      'serviceAccounts',
      'audit',
      'security',
    ]);
    expect(adminSections({ applianceAdmin: false, tenants: [{ role: 'operator' }] })).toEqual([
      'account',
      'security',
    ]);
  });

  it('translates every administration string in every language', async () => {
    const keys = Object.keys(applianceAdmin.en);
    for (const locale of ['es', 'pt', 'fr', 'ar'] as const) {
      expect(Object.keys(applianceAdmin[locale])).toEqual(keys);
      const translate = createTypedTranslator(
        await createI18n({ preference: { mode: 'explicit', locale }, systemLocales: ['en'] }),
      );
      expect(translate(errorKey(refusal(429, 'rate_limited'), 'change'))).toBe(
        applianceAdmin[locale].errorRateLimited,
      );
    }
  });
});
