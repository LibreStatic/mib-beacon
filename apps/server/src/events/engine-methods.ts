/**
 * Which appliance permission each engine method needs on the tenant UI socket. Anything not
 * listed here is refused, so a new engine method is unreachable until it is classified.
 */
import { PERMISSIONS, type Permission } from '@mibbeacon/control-plane';

function classify(permission: Permission, names: string): [string, Permission][] {
  return names
    .trim()
    .split(/\s+/)
    .map((name) => [name, permission]);
}

const METHOD_PERMISSIONS: ReadonlyMap<string, Permission> = new Map([
  ...classify(
    PERMISSIONS.readTenantData,
    `system.info packets.history packets.status packets.export.create packets.export.readChunk
     packets.export.dispose logs.query logs.export automation.profiles.list automation.runs.list
     automation.runs.get automation.runs.events automation.runs.export diagnostics.preview
     diagnostics.create diagnostics.readChunk diagnostics.dispose exports.monitoring.list
     exports.monitoring.get exports.monitoring.validate exports.monitoring.preview exports.monitoring.render
     exports.monitoring.readChunk exports.monitoring.dispose mibs.replacementGroup mibs.list
     automation.settings.get mibs.dependents resolver.packs.settings resolver.packs.fingerprint
     tools.compare.textReport
     mibs.module mibs.source mibs.moduleTree mibs.tree mibs.node mibs.search mibs.moduleSearch
     mibs.resolve mibs.translate mibs.workspace.list mibs.workspace.get mibs.workspace.preview
     mibs.workspace.diff mibs.workspace.history mibs.workspace.export liveMibs.settings.get
     liveMibs.agentOverrides.get liveMibs.scan.status liveMibs.uploads.status
     liveMibs.workflows.status resolver.status resolver.settings.get resolver.sources.list
     resolver.health.summary resolver.health.schedule resolver.health.history
     resolver.cache.stats resolver.history.list resolver.packs.publishers resolver.packs.list
     resolver.packs.status tools.polls.list tools.polls.samples tools.polls.exportCsv
     tools.watches.list tools.charts.list tools.patterns.list tools.patterns.events
     tools.compare.text tools.compare.snapshots tools.switchMap.status
     tools.switchMap.snapshots.list tools.switchMap.snapshots.get tools.switchMap.diff
     tools.switchMap.export tools.cisco.status tools.cisco.snapshots.list
     tools.cisco.snapshots.get tools.cisco.diff tools.cisco.export ops.bookmarks.list
     ops.snapshots.list ops.snapshots.get agents.list agents.get agents.groups.list
     agents.groups.get traps.status traps.list traps.query traps.unreadCount
     traps.v3Users.list traps.savedFilters.list traps.presets.list traps.rules.list`,
  ),
  // Anything that sends traffic, changes a device, or runs work.
  ...classify(
    PERMISSIONS.runActions,
    `automation.test resolver.sources.probeHostKey resolver.sources.readFile
     automation.profiles.test automation.runs.retry automation.runs.cancel automation.preview
     liveMibs.scan.start liveMibs.scan.cancel liveMibs.writeCell liveMibs.uploads.create
     liveMibs.uploads.append liveMibs.uploads.complete liveMibs.uploads.dispose
     liveMibs.workflows.detect liveMibs.workflows.start liveMibs.workflows.cancel
     resolver.respondConsent resolver.cancel resolver.sources.test resolver.sources.browse
     resolver.health.check resolver.health.cancel
     resolver.resolveModules resolver.loadCachedModules resolver.lookupOid
     resolver.browseVendorMibs tools.polls.sampleNow tools.patterns.start
     tools.patterns.annotate tools.patterns.cancel tools.patterns.remove tools.discovery.start
     tools.discovery.cancel tools.compare.live tools.compare.start tools.compare.cancel
     tools.ports.inspect tools.ports.start tools.ports.cancel tools.ports.monitor
     tools.reachability.start tools.reachability.cancel tools.switchMap.probe
     tools.switchMap.start tools.switchMap.cancel tools.cisco.probe tools.cisco.start
     tools.cisco.cancel ops.get ops.getNext ops.getBulk ops.set ops.start ops.startWalk
     ops.cancel ops.snapshots.create ops.snapshots.delete ops.createTableRow
     ops.deleteTableRow agents.markUsed agents.test traps.markRead traps.send`,
  ),
  ...classify(
    PERMISSIONS.manageAgents,
    `agents.create agents.update agents.delete agents.groups.create agents.groups.update
     agents.groups.delete tools.discovery.saveAgent traps.v3Users.upsert traps.v3Users.remove`,
  ),
  ...classify(
    PERMISSIONS.manageRules,
    `automation.profiles.save automation.profiles.remove traps.rules.create traps.rules.update
     traps.rules.remove tools.watches.save tools.watches.remove`,
  ),
  ...classify(
    PERMISSIONS.manageTenantSettings,
    `automation.settings.update resolver.packs.addPublisher resolver.packs.revokePublisher
     resolver.packs.removePublisher resolver.packs.updateSettings
     packets.updateSettings packets.retryPersistence packets.clear logs.setLevel
     exports.monitoring.save exports.monitoring.remove mibs.importTexts mibs.inspectFiles
     mibs.importUrl mibs.startImport mibs.unload mibs.workspace.create mibs.workspace.clone
     mibs.workspace.saveDraft mibs.workspace.activate mibs.workspace.restore
     mibs.workspace.remove liveMibs.settings.update liveMibs.agentOverrides.update
     liveMibs.agentOverrides.reset resolver.settings.update resolver.sources.create
     resolver.sources.update resolver.sources.remove resolver.sources.reorder
     resolver.sources.preview
     resolver.sources.exportCustom resolver.sources.importCustom resolver.health.updateSchedule
     resolver.cache.clear resolver.packs.refresh resolver.packs.previewConsent
     resolver.packs.install resolver.packs.update resolver.packs.remove resolver.packs.cancel
     tools.polls.create tools.polls.update tools.polls.remove tools.charts.save
     tools.charts.remove ops.bookmarks.create ops.bookmarks.delete traps.startReceiver
     traps.stopReceiver traps.delete traps.clear traps.savedFilters.save
     traps.savedFilters.remove traps.presets.save traps.presets.remove`,
  ),
]);

/** Never available remotely: it would stop the tenant worker underneath other users. */
export const DENIED_ENGINE_METHODS: ReadonlySet<string> = new Set([
  'system.shutdown',
  // Belongs to the appliance, not to a tenant.
  'system.setDestinationPolicy',
]);

/** Profile and action kinds that execute operator-supplied code inside the tenant worker. */
const ARBITRARY_KINDS = new Set(['command-template', 'shell-script', 'command', 'shell']);

/** Methods whose arguments carry a profile or actions that may be of an arbitrary kind. */
const CARRIES_ACTIONS = new Set([
  'automation.profiles.save',
  'automation.test',
  'traps.rules.create',
  'traps.rules.update',
  'tools.watches.save',
]);

function carriesArbitraryKind(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const kind = (value as { kind?: unknown }).kind;
  if (typeof kind === 'string' && ARBITRARY_KINDS.has(kind)) return true;
  return Object.values(value).some(carriesArbitraryKind);
}

/** Turning command or shell actions on is the appliance administrator's; off is not. */
function enablesArbitraryActions(patch: unknown): boolean {
  if (typeof patch !== 'object' || patch === null) return false;
  const { commandActionsEnabled, shellActionsEnabled } = patch as Record<string, unknown>;
  return [commandActionsEnabled, shellActionsEnabled].some(
    (value) => value !== undefined && value !== false,
  );
}

/** The permissions a call needs, or null when it is never allowed. */
export function requiredPermissions(
  method: string,
  args: readonly unknown[],
): readonly Permission[] | null {
  const permission = METHOD_PERMISSIONS.get(method);
  if (!permission || DENIED_ENGINE_METHODS.has(method)) return null;
  // A path would let a remote user write files inside the worker.
  if (method === 'logs.export' && args[0] !== undefined && args[0] !== null) return null;
  if (method === 'automation.settings.update' && enablesArbitraryActions(args[0]))
    return [permission, PERMISSIONS.runArbitraryActions];
  if (CARRIES_ACTIONS.has(method) && args.some(carriesArbitraryKind))
    return [permission, PERMISSIONS.runArbitraryActions];
  return [permission];
}

export function isReadOnlyMethod(method: string): boolean {
  return METHOD_PERMISSIONS.get(method) === PERMISSIONS.readTenantData;
}
