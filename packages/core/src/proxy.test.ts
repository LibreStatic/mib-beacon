import { describe, expect, it, vi } from 'vitest';
import { createEngineProxy } from './proxy';

describe('engine proxy', () => {
  it('forwards the logs API over the renderer-safe adapter', async () => {
    const invoke = vi.fn().mockResolvedValue({ ok: true, value: [] });
    const engine = createEngineProxy({ invoke, subscribe: () => () => undefined });
    const filter = { minLevel: 'warn' as const, limit: 25 };

    await engine.logs.query(filter);
    await engine.logs.setLevel('error');
    await engine.logs.export('/tmp/support.jsonl');

    expect(invoke).toHaveBeenNthCalledWith(1, 'logs.query', filter);
    expect(invoke).toHaveBeenNthCalledWith(2, 'logs.setLevel', 'error');
    expect(invoke).toHaveBeenNthCalledWith(3, 'logs.export', '/tmp/support.jsonl');
  });

  it('forwards the diagnostics API over the renderer-safe adapter', async () => {
    const invoke = vi.fn().mockResolvedValue({ ok: true, value: {} });
    const engine = createEngineProxy({ invoke, subscribe: () => () => undefined });

    await engine.diagnostics.preview({ timeoutMs: 500 });
    await engine.diagnostics.create({ previewRevision: 'preview-1', include: ['system'] });
    await engine.diagnostics.readChunk('artifact-1', 0, 32);
    await engine.diagnostics.dispose('artifact-1');

    expect(invoke).toHaveBeenNthCalledWith(1, 'diagnostics.preview', { timeoutMs: 500 });
    expect(invoke).toHaveBeenNthCalledWith(2, 'diagnostics.create', {
      previewRevision: 'preview-1',
      include: ['system'],
    });
    expect(invoke).toHaveBeenNthCalledWith(3, 'diagnostics.readChunk', 'artifact-1', 0, 32);
    expect(invoke).toHaveBeenNthCalledWith(4, 'diagnostics.dispose', 'artifact-1');
  });

  it('forwards the complete MIB workspace API over the renderer-safe adapter', async () => {
    const invoke = vi.fn().mockResolvedValue({ ok: true, value: {} });
    const engine = createEngineProxy({ invoke, subscribe: () => () => undefined });
    const input = { title: 'Draft', source: 'blank' as const };
    const draft = { text: 'X', expectedDraftRevision: 1 };

    await engine.mibs.workspace.list();
    await engine.mibs.workspace.create(input);
    await engine.mibs.workspace.clone({ documentId: 'workspace-1' });
    await engine.mibs.workspace.get('workspace-1');
    await engine.mibs.workspace.saveDraft('workspace-1', draft);
    await engine.mibs.workspace.preview('workspace-1', 'before');
    await engine.mibs.workspace.diff('workspace-1', 'before');
    await engine.mibs.workspace.activate('workspace-1', 2, 'token');
    await engine.mibs.workspace.history('workspace-1');
    await engine.mibs.workspace.restore('workspace-1', 1, 2);
    await engine.mibs.workspace.export('workspace-1', 2);
    await engine.mibs.workspace.remove('workspace-1');

    expect(invoke).toHaveBeenNthCalledWith(1, 'mibs.workspace.list');
    expect(invoke).toHaveBeenNthCalledWith(7, 'mibs.workspace.diff', 'workspace-1', 'before');
    expect(invoke).toHaveBeenNthCalledWith(8, 'mibs.workspace.activate', 'workspace-1', 2, 'token');
    expect(invoke).toHaveBeenNthCalledWith(12, 'mibs.workspace.remove', 'workspace-1');
  });
});
