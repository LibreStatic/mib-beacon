import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { EngineAPI } from './api/engine-api';
import { buildEngineCapabilities } from './api/engine-api';
import { dispatchEngineCall, ENGINE_EVENT_CHANNELS, ENGINE_METHODS } from './bridge';

describe('engine bridge', () => {
  it('derives host-specific capability states without booting the engine', () => {
    const commands = {} as never;
    // A host that can run commands still needs the explicit switch.
    expect(
      buildEngineCapabilities({ host: 'desktop-embedded', commands }).commandDirect.state,
    ).toBe('requires-configuration');
    expect(
      buildEngineCapabilities(
        { host: 'desktop-embedded', commands },
        { commandActionsEnabled: true },
      ).commandDirect.state,
    ).toBe('available');
    expect(buildEngineCapabilities({ host: 'android' }).commandDirect.state).toBe('unavailable');
    expect(buildEngineCapabilities({ host: 'ios' }).backgroundRuntime.state).toBe('unavailable');
    const email = {} as never;
    expect(buildEngineCapabilities({ host: 'appliance', email }).smtp.state).toBe('available');
    expect(buildEngineCapabilities({ host: 'appliance', commands }).smtp.state).toBe('unavailable');
    expect(buildEngineCapabilities({ host: 'cli-remote' }).applianceApi.state).toBe('unavailable');
  });

  it('forwards Live MIB scan events to remote clients', () => {
    expect(ENGINE_EVENT_CHANNELS).toContain('live-mibs');
  });

  it('registers every method invoked by the remote engine proxy', () => {
    const proxySource = readFileSync(new URL('./proxy.ts', import.meta.url), 'utf8');
    const proxyMethods = [
      ...new Set([...proxySource.matchAll(/call\('([^']+)'/g)].map((match) => match[1])),
    ];

    expect(proxyMethods.filter((method) => !(method in ENGINE_METHODS))).toEqual([]);
  });

  it('dispatches Cisco snapshot operations through the structured bridge', async () => {
    const start = vi.fn().mockResolvedValue({ handleId: 'cisco-1' });
    const engine = { tools: { cisco: { start } } } as unknown as EngineAPI;
    const input = { agentId: 'agent-1', saveSnapshot: true, maxRows: 100 };
    await expect(dispatchEngineCall(engine, 'tools.cisco.start', [input])).resolves.toEqual({
      ok: true,
      value: { handleId: 'cisco-1' },
    });
    expect(start).toHaveBeenCalledWith(input);
  });

  it('dispatches the in-memory logs query, level, and export methods', async () => {
    const query = vi.fn().mockResolvedValue([{ id: 'log-1', level: 'error' }]);
    const setLevel = vi.fn().mockResolvedValue(undefined);
    const exportLogs = vi.fn().mockResolvedValue({ path: '/tmp/logs.jsonl', count: 1 });
    const engine = {
      logs: { query, setLevel, export: exportLogs },
    } as unknown as EngineAPI;
    const filter = { minLevel: 'warn' as const, limit: 10 };

    await expect(dispatchEngineCall(engine, 'logs.query', [filter])).resolves.toEqual({
      ok: true,
      value: [{ id: 'log-1', level: 'error' }],
    });
    await expect(dispatchEngineCall(engine, 'logs.setLevel', ['warn'])).resolves.toEqual({
      ok: true,
      value: undefined,
    });
    await expect(dispatchEngineCall(engine, 'logs.export', ['/tmp/logs.jsonl'])).resolves.toEqual({
      ok: true,
      value: { path: '/tmp/logs.jsonl', count: 1 },
    });
    expect(query).toHaveBeenCalledWith(filter);
    expect(setLevel).toHaveBeenCalledWith('warn');
    expect(exportLogs).toHaveBeenCalledWith('/tmp/logs.jsonl');
  });

  it('dispatches local diagnostic preview, archive, chunk, and disposal methods', async () => {
    const preview = vi
      .fn()
      .mockResolvedValue({ revision: 'preview-1', sections: [], warnings: [] });
    const create = vi.fn().mockResolvedValue({ id: 'diagnostics-1' });
    const readChunk = vi.fn().mockResolvedValue({ base64: 'UEs=', nextOffset: 3, done: true });
    const dispose = vi.fn().mockResolvedValue(undefined);
    const engine = { diagnostics: { preview, create, readChunk, dispose } } as unknown as EngineAPI;
    const previewRequest = { timeoutMs: 500 };
    const createRequest = { previewRevision: 'preview-1', include: ['system'] as const };

    await expect(
      dispatchEngineCall(engine, 'diagnostics.preview', [previewRequest]),
    ).resolves.toEqual({
      ok: true,
      value: { revision: 'preview-1', sections: [], warnings: [] },
    });
    await expect(
      dispatchEngineCall(engine, 'diagnostics.create', [createRequest]),
    ).resolves.toEqual({
      ok: true,
      value: { id: 'diagnostics-1' },
    });
    await expect(
      dispatchEngineCall(engine, 'diagnostics.readChunk', ['diagnostics-1', 0, 3]),
    ).resolves.toEqual({
      ok: true,
      value: { base64: 'UEs=', nextOffset: 3, done: true },
    });
    await expect(
      dispatchEngineCall(engine, 'diagnostics.dispose', ['diagnostics-1']),
    ).resolves.toEqual({
      ok: true,
      value: undefined,
    });
    expect(preview).toHaveBeenCalledWith(previewRequest);
    expect(create).toHaveBeenCalledWith(createRequest);
    expect(readChunk).toHaveBeenCalledWith('diagnostics-1', 0, 3);
    expect(dispose).toHaveBeenCalledWith('diagnostics-1');
  });

  it('dispatches typed Set requests', async () => {
    const set = vi.fn().mockResolvedValue([{ oid: '1.3.6.1', value: 7 }]);
    const engine = { ops: { set } } as unknown as EngineAPI;
    const request = {
      agent: { host: '127.0.0.1', version: 'v2c' as const, community: 'private' },
      varbinds: [{ oid: '1.3.6.1', type: 'Integer' as const, value: '7' }],
    };

    await expect(dispatchEngineCall(engine, 'ops.set', [request])).resolves.toEqual({
      ok: true,
      value: [{ oid: '1.3.6.1', value: 7 }],
    });
    expect(set).toHaveBeenCalledWith(request);
  });

  it('dispatches notification send requests', async () => {
    const send = vi.fn().mockResolvedValue({ kind: 'trap', sentAt: 1, acknowledged: false });
    const engine = { traps: { send } } as unknown as EngineAPI;
    const request = {
      target: { host: '127.0.0.1', port: 1162, version: 'v2c' as const, community: 'public' },
      kind: 'trap' as const,
      trapOid: '1.3.6.1.6.3.1.1.5.1',
      varbinds: [],
    };
    await expect(dispatchEngineCall(engine, 'traps.send', [request])).resolves.toEqual({
      ok: true,
      value: { kind: 'trap', sentAt: 1, acknowledged: false },
    });
    expect(send).toHaveBeenCalledWith(request);
  });

  it('dispatches stateful resolver methods with structured-clone-safe values', async () => {
    const startImport = vi.fn().mockResolvedValue({ handleId: 'import-1' });
    const respondConsent = vi.fn().mockResolvedValue(undefined);
    const engine = {
      mibs: { startImport },
      resolver: { respondConsent },
    } as unknown as EngineAPI;
    const request = { files: [{ name: 'x.mib', content: 'X' }] };

    await expect(dispatchEngineCall(engine, 'mibs.startImport', [request])).resolves.toEqual({
      ok: true,
      value: { handleId: 'import-1' },
    });
    await expect(
      dispatchEngineCall(engine, 'resolver.respondConsent', [
        'import-1',
        { allow: true, askAgain: false },
      ]),
    ).resolves.toEqual({ ok: true, value: undefined });
    expect(startImport).toHaveBeenCalledWith(request);
    expect(respondConsent).toHaveBeenCalledWith('import-1', { allow: true, askAgain: false });
  });

  it('dispatches file inspection with relative paths intact', async () => {
    const inspection = { files: [], duplicateDefinitions: [], externalMissingImports: [] };
    const inspectFiles = vi.fn().mockResolvedValue(inspection);
    const engine = { mibs: { inspectFiles } } as unknown as EngineAPI;
    const files = [{ name: 'x.mib', relativePath: 'folder/x.mib', content: 'X' }];

    await expect(dispatchEngineCall(engine, 'mibs.inspectFiles', [files])).resolves.toEqual({
      ok: true,
      value: inspection,
    });
    expect(inspectFiles).toHaveBeenCalledWith(files);
  });

  it('dispatches replacement-group metadata without source bodies', async () => {
    const replacementGroup = vi.fn().mockResolvedValue(['A-MIB', 'B-MIB']);
    const engine = { mibs: { replacementGroup } } as unknown as EngineAPI;
    await expect(dispatchEngineCall(engine, 'mibs.replacementGroup', ['A-MIB'])).resolves.toEqual({
      ok: true,
      value: ['A-MIB', 'B-MIB'],
    });
    expect(replacementGroup).toHaveBeenCalledWith('A-MIB');
  });

  it('dispatches MIB translations used by remote web clients', async () => {
    const translation = { oid: '1', name: 'iso', module: 'SNMPv2-SMI' };
    const translate = vi.fn().mockResolvedValue(translation);
    const engine = { mibs: { translate } } as unknown as EngineAPI;

    await expect(dispatchEngineCall(engine, 'mibs.translate', ['iso'])).resolves.toEqual({
      ok: true,
      value: translation,
    });
    expect(translate).toHaveBeenCalledWith('iso');
  });

  it('dispatches the complete MIB workspace API, including the explicit diff call', async () => {
    const workspace = {
      list: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: 'workspace-1' }),
      clone: vi.fn().mockResolvedValue({ id: 'workspace-2' }),
      get: vi.fn().mockResolvedValue(null),
      saveDraft: vi.fn().mockResolvedValue({ id: 'workspace-1' }),
      preview: vi.fn().mockResolvedValue({ state: 'success' }),
      diff: vi.fn().mockResolvedValue({ state: 'success', diff: { symbols: [] } }),
      activate: vi.fn().mockResolvedValue({ id: 'workspace-1' }),
      history: vi.fn().mockResolvedValue([]),
      restore: vi.fn().mockResolvedValue({ id: 'workspace-1' }),
      export: vi.fn().mockResolvedValue({ fileName: 'x.mib' }),
      remove: vi.fn().mockResolvedValue(undefined),
    };
    const engine = { mibs: { workspace } } as unknown as EngineAPI;
    const input = { title: 'Draft', source: 'blank' as const };
    const draft = { text: 'X', expectedDraftRevision: 1 };

    await expect(dispatchEngineCall(engine, 'mibs.workspace.list', [])).resolves.toMatchObject({
      ok: true,
    });
    await dispatchEngineCall(engine, 'mibs.workspace.create', [input]);
    await dispatchEngineCall(engine, 'mibs.workspace.clone', [{ documentId: 'workspace-1' }]);
    await dispatchEngineCall(engine, 'mibs.workspace.get', ['workspace-1']);
    await dispatchEngineCall(engine, 'mibs.workspace.saveDraft', ['workspace-1', draft]);
    await dispatchEngineCall(engine, 'mibs.workspace.preview', ['workspace-1', 'before']);
    await dispatchEngineCall(engine, 'mibs.workspace.diff', ['workspace-1', 'before']);
    await dispatchEngineCall(engine, 'mibs.workspace.activate', ['workspace-1', 2, 'token']);
    await dispatchEngineCall(engine, 'mibs.workspace.history', ['workspace-1']);
    await dispatchEngineCall(engine, 'mibs.workspace.restore', ['workspace-1', 1, 2]);
    await dispatchEngineCall(engine, 'mibs.workspace.export', ['workspace-1', 2]);
    await dispatchEngineCall(engine, 'mibs.workspace.remove', ['workspace-1']);

    expect(workspace.diff).toHaveBeenCalledWith('workspace-1', 'before');
    expect(workspace.activate).toHaveBeenCalledWith('workspace-1', 2, 'token');
    expect(workspace.restore).toHaveBeenCalledWith('workspace-1', 1, 2);
    expect(workspace.export).toHaveBeenCalledWith('workspace-1', 2);
    expect(workspace.remove).toHaveBeenCalledWith('workspace-1');
  });

  it('dispatches unsaved resolver source previews', async () => {
    const preview = vi.fn().mockResolvedValue({ handleId: 'preview-1' });
    const engine = { resolver: { sources: { preview } } } as unknown as EngineAPI;
    const draft = { config: { id: 'draft', kind: 'json-catalog' } };
    await expect(dispatchEngineCall(engine, 'resolver.sources.preview', [draft])).resolves.toEqual({
      ok: true,
      value: { handleId: 'preview-1' },
    });
    expect(preview).toHaveBeenCalledWith(draft);
  });

  it('dispatches resolver health schedule and operation methods', async () => {
    const health = {
      schedule: vi.fn().mockResolvedValue({ enabled: false, intervalMs: 86_400_000, concurrency: 2 }),
      summary: vi.fn().mockResolvedValue([]),
      history: vi.fn().mockResolvedValue([]),
      check: vi.fn().mockResolvedValue({ handleId: 'health-1' }),
      cancel: vi.fn().mockResolvedValue(undefined),
      updateSchedule: vi.fn().mockResolvedValue({ enabled: true, intervalMs: 3_600_000, concurrency: 1 }),
    };
    const engine = { resolver: { health } } as unknown as EngineAPI;
    await expect(dispatchEngineCall(engine, 'resolver.health.schedule', [])).resolves.toMatchObject({ ok: true });
    await expect(dispatchEngineCall(engine, 'resolver.health.summary', [])).resolves.toMatchObject({ ok: true });
    await dispatchEngineCall(engine, 'resolver.health.history', ['source-1', 10]);
    await dispatchEngineCall(engine, 'resolver.health.check', ['source-1']);
    await dispatchEngineCall(engine, 'resolver.health.cancel', ['health-1']);
    await dispatchEngineCall(engine, 'resolver.health.updateSchedule', [{ enabled: true }]);
    expect(health.history).toHaveBeenCalledWith('source-1', 10);
    expect(health.check).toHaveBeenCalledWith('source-1');
    expect(health.cancel).toHaveBeenCalledWith('health-1');
    expect(health.updateSchedule).toHaveBeenCalledWith({ enabled: true });
  });

  it('dispatches agent profile and group methods without exposing a credential resolver', async () => {
    const list = vi.fn().mockResolvedValue([]);
    const createGroup = vi.fn().mockResolvedValue({ id: 'group-1', name: 'Lab', agentIds: [] });
    const engine = {
      agents: { list, groups: { create: createGroup } },
    } as unknown as EngineAPI;

    await expect(dispatchEngineCall(engine, 'agents.list', [])).resolves.toEqual({
      ok: true,
      value: [],
    });
    await expect(
      dispatchEngineCall(engine, 'agents.groups.create', [{ name: 'Lab', agentIds: [] }]),
    ).resolves.toMatchObject({ ok: true, value: { id: 'group-1' } });
    await expect(dispatchEngineCall(engine, 'agents.resolve', ['agent-1'])).resolves.toMatchObject({
      ok: false,
      error: { message: expect.stringMatching(/unknown method/i) },
    });
  });
});
