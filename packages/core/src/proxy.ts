/**
 * Renderer-safe EngineAPI proxy. Any host that runs the engine out-of-process
 * (Electron main over IPC, a LAN server over WebSocket) exposes it to the UI via
 * a tiny transport adapter; this builds the typed EngineAPI on top. No net-snmp,
 * no node builtins — safe for the browser bundle.
 */
import { EventBus, type EngineEvent } from './events';
import { MibBeaconError, type MibBeaconErrorCode } from './errors';
import type { EngineAPI } from './api/engine-api';

/** Serialized result of an engine method call crossing a process/network boundary. */
export interface BridgeResult {
  ok: boolean;
  value?: unknown;
  error?: { code: string; message: string; hint?: string };
}

/** The per-host transport: how to invoke a method and receive engine events. */
export interface ProxyAdapter {
  invoke(method: string, ...args: unknown[]): Promise<BridgeResult>;
  subscribe(listener: (event: EngineEvent) => void): () => void;
}

export function createEngineProxy(adapter: ProxyAdapter): EngineAPI {
  const bus = new EventBus();
  adapter.subscribe((event) => {
    if (event?.channel) bus.emit(event);
  });

  async function call<T>(method: string, ...args: unknown[]): Promise<T> {
    const res = await adapter.invoke(method, ...args);
    if (!res.ok) {
      throw new MibBeaconError(
        (res.error?.code as MibBeaconErrorCode) ?? 'INTERNAL',
        res.error?.message ?? 'engine call failed',
        { hint: res.error?.hint },
      );
    }
    return res.value as T;
  }

  return {
    system: {
      info: () => call('system.info'),
      shutdown: () => call('system.shutdown'),
      setDestinationPolicy: (policy) => call('system.setDestinationPolicy', policy),
    },
    automation: {
      profiles: {
        list: () => call('automation.profiles.list'),
        save: (input) => call('automation.profiles.save', input),
        remove: (id) => call('automation.profiles.remove', id),
        test: (id) => call('automation.profiles.test', id),
      },
      runs: {
        list: (limit) => call('automation.runs.list', limit),
        get: (id) => call('automation.runs.get', id),
        events: (id) => call('automation.runs.events', id),
        retry: (id) => call('automation.runs.retry', id),
        cancel: (id) => call('automation.runs.cancel', id),
        export: (id) => call('automation.runs.export', id),
      },
      preview: (request) => call('automation.preview', request),
      settings: {
        get: () => call('automation.settings.get'),
        update: (patch) => call('automation.settings.update', patch),
      },
      test: (action, trigger) => call('automation.test', action, trigger),
    },
    diagnostics: {
      preview: (request) => call('diagnostics.preview', request),
      create: (request) => call('diagnostics.create', request),
      readChunk: (id, offset, limit) => call('diagnostics.readChunk', id, offset, limit),
      dispose: (id) => call('diagnostics.dispose', id),
    },
    exports: {
      monitoring: {
        list: () => call('exports.monitoring.list'),
        get: (id) => call('exports.monitoring.get', id),
        save: (input) => call('exports.monitoring.save', input),
        remove: (id) => call('exports.monitoring.remove', id),
        validate: (draft) => call('exports.monitoring.validate', draft),
        preview: (draft) => call('exports.monitoring.preview', draft),
        render: (request) => call('exports.monitoring.render', request),
        readChunk: (id, offset, limit) => call('exports.monitoring.readChunk', id, offset, limit),
        dispose: (id) => call('exports.monitoring.dispose', id),
      },
    },
    packets: {
      history: () => call('packets.history'),
      status: () => call('packets.status'),
      updateSettings: (patch) => call('packets.updateSettings', patch),
      retryPersistence: () => call('packets.retryPersistence'),
      clear: () => call('packets.clear'),
      export: {
        create: () => call('packets.export.create'),
        readChunk: (id, offset, limit) => call('packets.export.readChunk', id, offset, limit),
        dispose: (id) => call('packets.export.dispose', id),
      },
    },
    mibs: {
      inspectFiles: (files) => call('mibs.inspectFiles', files),
      replacementGroup: (moduleName) => call('mibs.replacementGroup', moduleName),
      importTexts: (files) => call('mibs.importTexts', files),
      importUrl: (url) => call('mibs.importUrl', url),
      startImport: (request) => call('mibs.startImport', request),
      list: () => call('mibs.list'),
      module: (name) => call('mibs.module', name),
      source: (name) => call('mibs.source', name),
      moduleTree: (name, oid) => call('mibs.moduleTree', name, oid),
      dependents: (name) => call('mibs.dependents', name),
      unload: (name, options) => call('mibs.unload', name, options),
      tree: (oid) => call('mibs.tree', oid),
      node: (oidOrName, moduleName) => call('mibs.node', oidOrName, moduleName),
      search: (query, limit) => call('mibs.search', query, limit),
      moduleSearch: (moduleName, query, limit) =>
        call('mibs.moduleSearch', moduleName, query, limit),
      resolve: (oid) => call('mibs.resolve', oid),
      translate: (oidOrName) => call('mibs.translate', oidOrName),
      workspace: {
        list: () => call('mibs.workspace.list'),
        create: (input) => call('mibs.workspace.create', input),
        clone: (input) => call('mibs.workspace.clone', input),
        get: (id) => call('mibs.workspace.get', id),
        saveDraft: (id, input) => call('mibs.workspace.saveDraft', id, input),
        preview: (id, beforeText) => call('mibs.workspace.preview', id, beforeText),
        diff: (id, beforeText) => call('mibs.workspace.diff', id, beforeText),
        activate: (id, revision, token) => call('mibs.workspace.activate', id, revision, token),
        history: (id) => call('mibs.workspace.history', id),
        restore: (id, revision, expectedRevision) =>
          call('mibs.workspace.restore', id, revision, expectedRevision),
        export: (id, revision) => call('mibs.workspace.export', id, revision),
        remove: (id) => call('mibs.workspace.remove', id),
      },
    },
    liveMibs: {
      settings: {
        get: () => call('liveMibs.settings.get'),
        update: (patch) => call('liveMibs.settings.update', patch),
      },
      agentOverrides: {
        get: (agentId) => call('liveMibs.agentOverrides.get', agentId),
        update: (agentId, patch) => call('liveMibs.agentOverrides.update', agentId, patch),
        reset: (agentId) => call('liveMibs.agentOverrides.reset', agentId),
      },
      scan: {
        start: (request) => call('liveMibs.scan.start', request),
        status: (handleId) => call('liveMibs.scan.status', handleId),
        cancel: (handleId) => call('liveMibs.scan.cancel', handleId),
      },
      writeCell: (request) => call('liveMibs.writeCell', request),
      uploads: {
        create: (input) => call('liveMibs.uploads.create', input),
        append: (id, offset, base64) => call('liveMibs.uploads.append', id, offset, base64),
        complete: (id) => call('liveMibs.uploads.complete', id),
        status: (id) => call('liveMibs.uploads.status', id),
        dispose: (id) => call('liveMibs.uploads.dispose', id),
      },
      workflows: {
        detect: (input) => call('liveMibs.workflows.detect', input),
        start: (request) => call('liveMibs.workflows.start', request),
        status: (handleId) => call('liveMibs.workflows.status', handleId),
        cancel: (handleId) => call('liveMibs.workflows.cancel', handleId),
      },
    },
    ops: {
      get: (req) => call('ops.get', req),
      getNext: (req) => call('ops.getNext', req),
      getBulk: (req) => call('ops.getBulk', req),
      set: (req) => call('ops.set', req),
      start: (req) => call('ops.start', req),
      startWalk: (req) => call('ops.startWalk', req),
      cancel: (id) => call('ops.cancel', id),
      bookmarks: {
        list: () => call('ops.bookmarks.list'),
        create: (input) => call('ops.bookmarks.create', input),
        delete: (id) => call('ops.bookmarks.delete', id),
      },
      snapshots: {
        list: () => call('ops.snapshots.list'),
        create: (input) => call('ops.snapshots.create', input),
        get: (id) => call('ops.snapshots.get', id),
        delete: (id) => call('ops.snapshots.delete', id),
      },
      createTableRow: (req) => call('ops.createTableRow', req),
      deleteTableRow: (req) => call('ops.deleteTableRow', req),
    },
    traps: {
      startReceiver: (cfg) => call('traps.startReceiver', cfg),
      stopReceiver: () => call('traps.stopReceiver'),
      status: () => call('traps.status'),
      list: () => call('traps.list'),
      query: (query) => call('traps.query', query),
      markRead: (ids, read) => call('traps.markRead', ids, read),
      delete: (ids) => call('traps.delete', ids),
      unreadCount: () => call('traps.unreadCount'),
      clear: () => call('traps.clear'),
      v3Users: {
        list: () => call('traps.v3Users.list'),
        upsert: (draft) => call('traps.v3Users.upsert', draft),
        remove: (name) => call('traps.v3Users.remove', name),
      },
      savedFilters: {
        list: () => call('traps.savedFilters.list'),
        save: (name, query) => call('traps.savedFilters.save', name, query),
        remove: (id) => call('traps.savedFilters.remove', id),
      },
      presets: {
        list: () => call('traps.presets.list'),
        save: (name, agentId, payload) => call('traps.presets.save', name, agentId, payload),
        remove: (id) => call('traps.presets.remove', id),
      },
      rules: {
        list: () => call('traps.rules.list'),
        create: (draft) => call('traps.rules.create', draft),
        update: (id, draft) => call('traps.rules.update', id, draft),
        remove: (id) => call('traps.rules.remove', id),
      },
      send: (req) => call('traps.send', req),
    },
    events: { subscribe: (channel, listener) => bus.subscribe(channel, listener) },
    agents: {
      list: () => call('agents.list'),
      get: (id) => call('agents.get', id),
      create: (draft) => call('agents.create', draft),
      update: (id, draft) => call('agents.update', id, draft),
      delete: (id) => call('agents.delete', id),
      markUsed: (id) => call('agents.markUsed', id),
      test: (id) => call('agents.test', id),
      groups: {
        list: () => call('agents.groups.list'),
        get: (id) => call('agents.groups.get', id),
        create: (input) => call('agents.groups.create', input),
        update: (id, input) => call('agents.groups.update', id, input),
        delete: (id) => call('agents.groups.delete', id),
      },
    },
    resolver: {
      respondConsent: (handleId, response) => call('resolver.respondConsent', handleId, response),
      cancel: (handleId) => call('resolver.cancel', handleId),
      status: (handleId) => call('resolver.status', handleId),
      settings: {
        get: () => call('resolver.settings.get'),
        update: (patch) => call('resolver.settings.update', patch),
      },
      sources: {
        list: () => call('resolver.sources.list'),
        create: (draft) => call('resolver.sources.create', draft),
        update: (sourceId, draft) => call('resolver.sources.update', sourceId, draft),
        remove: (sourceId) => call('resolver.sources.remove', sourceId),
        reorder: (sourceIds) => call('resolver.sources.reorder', sourceIds),
        test: (sourceId, module) => call('resolver.sources.test', sourceId, module),
        probeHostKey: (draft) => call('resolver.sources.probeHostKey', draft),
        readFile: (sourceId, path) => call('resolver.sources.readFile', sourceId, path),
        browse: (sourceIdOrDraft, path) => call('resolver.sources.browse', sourceIdOrDraft, path),
        preview: (draft) => call('resolver.sources.preview', draft),
        exportCustom: () => call('resolver.sources.exportCustom'),
        importCustom: (serialized) => call('resolver.sources.importCustom', serialized),
      },
      health: {
        schedule: () => call('resolver.health.schedule'),
        summary: () => call('resolver.health.summary'),
        history: (sourceId, limit) => call('resolver.health.history', sourceId, limit),
        check: (sourceId) => call('resolver.health.check', sourceId),
        cancel: (handleId) => call('resolver.health.cancel', handleId),
        updateSchedule: (patch) => call('resolver.health.updateSchedule', patch),
      },
      cache: {
        stats: () => call('resolver.cache.stats'),
        clear: () => call('resolver.cache.clear'),
      },
      history: { list: (limit) => call('resolver.history.list', limit) },
      resolveModules: (modules, options) => call('resolver.resolveModules', modules, options),
      loadCachedModules: (modules) => call('resolver.loadCachedModules', modules),
      lookupOid: (request) => call('resolver.lookupOid', request),
      browseVendorMibs: (request) => call('resolver.browseVendorMibs', request),
      packs: {
        publishers: () => call('resolver.packs.publishers'),
        fingerprint: (key) => call('resolver.packs.fingerprint', key),
        addPublisher: (draft) => call('resolver.packs.addPublisher', draft),
        revokePublisher: (publisher, keyId) => call('resolver.packs.revokePublisher', publisher, keyId),
        removePublisher: (publisher, keyId) => call('resolver.packs.removePublisher', publisher, keyId),
        list: () => call('resolver.packs.list'),
        refresh: (options) => call('resolver.packs.refresh', options),
        previewConsent: (id) => call('resolver.packs.previewConsent', id),
        install: (id, consent) => call('resolver.packs.install', id, consent),
        update: (id, consent) => call('resolver.packs.update', id, consent),
        remove: (id) => call('resolver.packs.remove', id),
        status: (handleId, generation) => call('resolver.packs.status', handleId, generation),
        cancel: (handleId, generation) => call('resolver.packs.cancel', handleId, generation),
        settings: () => call('resolver.packs.settings'),
        updateSettings: (patch) => call('resolver.packs.updateSettings', patch),
      },
    },
    tools: {
      polls: {
        list: () => call('tools.polls.list'),
        create: (draft) => call('tools.polls.create', draft),
        update: (id, patch) => call('tools.polls.update', id, patch),
        remove: (id) => call('tools.polls.remove', id),
        samples: (id, limit) => call('tools.polls.samples', id, limit),
        sampleNow: (ids) => call('tools.polls.sampleNow', ids),
        exportCsv: (id) => call('tools.polls.exportCsv', id),
      },
      watches: {
        list: () => call('tools.watches.list'),
        save: (input) => call('tools.watches.save', input),
        remove: (id) => call('tools.watches.remove', id),
      },
      charts: {
        list: () => call('tools.charts.list'),
        save: (input) => call('tools.charts.save', input),
        remove: (id) => call('tools.charts.remove', id),
      },
      patterns: {
        list: (input) => call('tools.patterns.list', input),
        events: (id) => call('tools.patterns.events', id),
        start: (input) => call('tools.patterns.start', input),
        annotate: (input) => call('tools.patterns.annotate', input),
        cancel: (id) => call('tools.patterns.cancel', id),
        remove: (id) => call('tools.patterns.remove', id),
      },
      discovery: {
        start: (input) => call('tools.discovery.start', input),
        cancel: (handleId) => call('tools.discovery.cancel', handleId),
        saveAgent: (input) => call('tools.discovery.saveAgent', input),
      },
      compare: {
        live: (input) => call('tools.compare.live', input),
        start: (input) => call('tools.compare.start', input),
        cancel: (handleId) => call('tools.compare.cancel', handleId),
        text: (a, b) => call('tools.compare.text', a, b),
        textReport: (a, b, options) => call('tools.compare.textReport', a, b, options),
        snapshots: (aId, bId) => call('tools.compare.snapshots', aId, bId),
      },
      ports: {
        inspect: (agentId) => call('tools.ports.inspect', agentId),
        start: (agentId) => call('tools.ports.start', agentId),
        cancel: (handleId) => call('tools.ports.cancel', handleId),
        monitor: (agentId, index, highCapacity, intervalMs) =>
          call('tools.ports.monitor', agentId, index, highCapacity, intervalMs),
      },
      reachability: {
        start: (input) => call('tools.reachability.start', input),
        cancel: (handleId) => call('tools.reachability.cancel', handleId),
      },
      switchMap: {
        probe: (input) => call('tools.switchMap.probe', input),
        start: (input) => call('tools.switchMap.start', input),
        status: (handleId) => call('tools.switchMap.status', handleId),
        cancel: (handleId) => call('tools.switchMap.cancel', handleId),
        snapshots: {
          list: (agentId) => call('tools.switchMap.snapshots.list', agentId),
          get: (id) => call('tools.switchMap.snapshots.get', id),
        },
        diff: (beforeId, afterId) => call('tools.switchMap.diff', beforeId, afterId),
        export: (id, format) => call('tools.switchMap.export', id, format),
      },
      cisco: {
        probe: (input) => call('tools.cisco.probe', input),
        start: (input) => call('tools.cisco.start', input),
        status: (handleId) => call('tools.cisco.status', handleId),
        cancel: (handleId) => call('tools.cisco.cancel', handleId),
        snapshots: {
          list: (agentId) => call('tools.cisco.snapshots.list', agentId),
          get: (id) => call('tools.cisco.snapshots.get', id),
        },
        diff: (beforeId, afterId) => call('tools.cisco.diff', beforeId, afterId),
        export: (id, format) => call('tools.cisco.export', id, format),
      },
    },
    logs: {
      query: (filter) => call('logs.query', filter),
      setLevel: (level) => call('logs.setLevel', level),
      export: (path) => call('logs.export', path),
    },
  };
}
