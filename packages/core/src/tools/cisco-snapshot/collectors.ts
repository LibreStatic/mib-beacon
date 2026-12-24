import { mapSnmpError } from '../../errors';
import type { DecodedVarbind } from '../../snmp/types';
import { OIDS } from './probes';
import type {
  CiscoSnapshotDiagnostic,
  CiscoSnapshotProbeClient,
  CiscoSnapshotProbeResult,
  CiscoSnapshotSectionCapability,
  CiscoSnapshotSectionState,
} from './types';

export const COLLECTOR_ROOTS = {
  inventory: ['1.3.6.1.2.1.47.1.1.1.1'] as const,
  sensors: [OIDS.entitySensor, OIDS.ciscoEntitySensor, OIDS.ciscoEnvmon] as const,
  cpu: [OIDS.ciscoProcess] as const,
  memory: [OIDS.ciscoMemory, OIDS.hostStorage] as const,
  software: [OIDS.ciscoImage] as const,
  neighbors: [OIDS.ciscoCdp, OIDS.lldp] as const,
  stack: [OIDS.stackwise] as const,
} as const;

export type CiscoSnapshotCollectorSection =
  | 'identity' | 'inventory' | 'sensors' | 'cpu' | 'memory' | 'software' | 'neighbors' | 'stack';

export interface CiscoSnapshotCollectedValue {
  oid: string;
  index?: string;
  name?: string;
  value: string | number;
  rawValue?: string | number;
  rawHex?: string;
  formattedValue?: string;
  enumLabel?: string;
  typeName: string;
  sourceOid: string;
}

export interface CiscoSnapshotCollectedSection {
  section: CiscoSnapshotCollectorSection;
  state: CiscoSnapshotSectionState;
  values: CiscoSnapshotCollectedValue[];
  sources: string[];
  diagnostics: CiscoSnapshotDiagnostic[];
  collectedAt: number;
  truncated: boolean;
}

export interface CiscoSnapshotCollected {
  collectedAt: number;
  detection: CiscoSnapshotProbeResult['detection'];
  sections: CiscoSnapshotCollectedSection[];
}

export interface CiscoSnapshotCollectorOptions {
  signal?: AbortSignal;
  maxRows?: number;
  sectionTimeoutMs?: number;
  enabledSections?: readonly CiscoSnapshotCollectorSection[];
  now?: () => number;
}

export interface CiscoSnapshotCollectorInput {
  client: CiscoSnapshotProbeClient;
  probe?: CiscoSnapshotProbeResult;
  options?: CiscoSnapshotCollectorOptions;
}

const IDENTITY = [OIDS.sysDescr, OIDS.sysObjectId, '1.3.6.1.2.1.1.4.0', '1.3.6.1.2.1.1.5.0', '1.3.6.1.2.1.1.6.0'] as const;
const DEFAULT_MAX_ROWS = 10_000;
const DEFAULT_TIMEOUT = 15_000;

function values(result: Awaited<ReturnType<CiscoSnapshotProbeClient['get']>> | Awaited<ReturnType<NonNullable<CiscoSnapshotProbeClient['walk']>>>): readonly DecodedVarbind[] {
  return 'varbinds' in result ? result.varbinds : result;
}

function indexOf(oid: string, root: string): string | undefined {
  return oid === root ? undefined : oid.startsWith(`${root}.`) ? oid.slice(root.length + 1) : undefined;
}

function usable(vb: DecodedVarbind): boolean { return !vb.isError; }

function toValue(vb: DecodedVarbind, sourceOid: string): CiscoSnapshotCollectedValue {
  return {
    oid: vb.oid, ...(indexOf(vb.oid, sourceOid) ? { index: indexOf(vb.oid, sourceOid) } : {}),
    ...(vb.name ? { name: vb.name } : {}), value: vb.value, ...(vb.rawValue !== undefined ? { rawValue: vb.rawValue } : {}),
    ...(vb.rawHex ? { rawHex: vb.rawHex } : {}), ...(vb.formattedValue ? { formattedValue: vb.formattedValue } : {}),
    ...(vb.enumLabel ? { enumLabel: vb.enumLabel } : {}), typeName: vb.typeName, sourceOid,
  };
}

function errorKind(error: unknown): { state: CiscoSnapshotSectionState; diagnostic: CiscoSnapshotDiagnostic } {
  const mapped = mapSnmpError(error);
  const message = mapped.message;
  if (/no.?such|not found|unsupported/i.test(message)) return { state: 'unsupported', diagnostic: { code: 'not-found', message } };
  if (mapped.code === 'TIMEOUT' || /timeout/i.test(message)) return { state: 'failed', diagnostic: { code: 'timeout', message } };
  if (/access denied|not authorized|no access|authorization/i.test(message)) return { state: 'failed', diagnostic: { code: 'access-denied', message } };
  return { state: 'failed', diagnostic: { code: 'probe-failed', message } };
}

function missingDiagnostic(capability: CiscoSnapshotSectionCapability | undefined): CiscoSnapshotDiagnostic[] {
  return capability?.state === 'missing-mib' ? capability.diagnostics : [];
}

/** Probe sections that feed one collector section. */
const CAPABILITIES: Partial<Record<string, readonly string[]>> = {
  software: ['software-images'],
  sensors: ['sensors-power'],
  neighbors: ['neighbors', 'neighbors-standards'],
};

function capabilityFor(probe: CiscoSnapshotProbeResult | undefined, section: string): CiscoSnapshotSectionCapability | undefined {
  const names = CAPABILITIES[section] ?? [section];
  const found = probe?.sections.filter((candidate) => names.includes(candidate.section)) ?? [];
  // Unsupported only when every capability behind the section is.
  return found.find((candidate) => candidate.state !== 'unsupported') ?? found[0];
}

function aborted(signal?: AbortSignal): boolean { return signal?.aborted === true; }

async function withTimeout<T>(operation: Promise<T>, timeoutMs: number, signal?: AbortSignal): Promise<T> {
  if (aborted(signal)) { const error = new Error('The snapshot collector was cancelled.'); error.name = 'AbortError'; throw error; }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('SNMP collector timeout')), timeoutMs); });
  try { return await Promise.race([operation, timeout]); } finally { if (timer) clearTimeout(timer); }
}

async function collectSection(input: CiscoSnapshotCollectorInput, section: CiscoSnapshotCollectorSection, roots: readonly string[], options: Required<Pick<CiscoSnapshotCollectorOptions, 'maxRows' | 'sectionTimeoutMs' | 'now'>> & Pick<CiscoSnapshotCollectorOptions, 'signal'>): Promise<CiscoSnapshotCollectedSection> {
  const started = options.now();
  const capability = capabilityFor(input.probe, section);
  const diagnostics = [...missingDiagnostic(capability)];
  if (capability?.state === 'unsupported') return { section, state: 'unsupported', values: [], sources: [...roots], diagnostics: capability.diagnostics, collectedAt: started, truncated: false };
  const collected: CiscoSnapshotCollectedValue[] = [];
  let successfulRoots = 0;
  let truncated = false;
  for (const root of roots) {
    if (aborted(options.signal)) { diagnostics.push({ code: 'probe-failed', message: 'The snapshot collector was cancelled.' }); return { section, state: 'partial', values: collected, sources: [...roots], diagnostics, collectedAt: options.now(), truncated }; }
    if (!input.client.walk) { diagnostics.push({ code: 'probe-failed', message: `SNMP walk is unavailable for ${section}.`, oid: root }); continue; }
    try {
      const response = await withTimeout(input.client.walk(root), options.sectionTimeoutMs, options.signal);
      const rows = values(response);
      // An agent answers a walk of an absent table with no rows, not with an error.
      if (rows.some(usable)) successfulRoots += 1;
      for (const vb of rows) {
        if (!usable(vb)) continue;
        if (collected.length >= options.maxRows) { truncated = true; break; }
        collected.push(toValue(vb, root));
      }
      if (truncated) { diagnostics.push({ code: 'probe-failed', message: `Collector row cap (${options.maxRows}) reached.` }); break; }
    } catch (error) {
      const classified = errorKind(error);
      diagnostics.push({ ...classified.diagnostic, oid: root });
    }
  }
  const failed = diagnostics.some((d) => d.code === 'timeout' || d.code === 'access-denied' || d.code === 'probe-failed');
  if (successfulRoots === 0 && !failed && !diagnostics.some((d) => d.code === 'not-found')) diagnostics.push({ code: 'not-found', message: `The agent returned no rows for ${section}.` });
  const state: CiscoSnapshotSectionState = successfulRoots === 0 ? (failed ? 'failed' : 'unsupported') : failed || truncated ? 'partial' : capability?.state === 'missing-mib' ? 'missing-mib' : 'supported';
  return { section, state, values: collected, sources: [...roots], diagnostics, collectedAt: options.now(), truncated };
}

async function collectIdentity(input: CiscoSnapshotCollectorInput, options: Required<Pick<CiscoSnapshotCollectorOptions, 'sectionTimeoutMs' | 'now'>>): Promise<CiscoSnapshotCollectedSection> {
  const started = options.now();
  try {
    const rows = values(await withTimeout(input.client.get(IDENTITY), options.sectionTimeoutMs, input.options?.signal));
    const result = rows.filter(usable).map((vb) => toValue(vb, vb.oid));
    const state: CiscoSnapshotSectionState = result.length === IDENTITY.length ? 'supported' : result.length ? 'partial' : 'failed';
    return { section: 'identity', state, values: result, sources: [...IDENTITY], diagnostics: result.length ? [] : [{ code: 'probe-failed', message: 'No identity scalars were returned.' }], collectedAt: options.now(), truncated: false };
  } catch (error) {
    const classified = errorKind(error);
    return { section: 'identity', state: classified.state, values: [], sources: [...IDENTITY], diagnostics: [classified.diagnostic], collectedAt: started, truncated: false };
  }
}

export async function collectCiscoSnapshot(input: CiscoSnapshotCollectorInput): Promise<CiscoSnapshotCollected> {
  const now = input.options?.now ?? Date.now;
  const options = { maxRows: Math.max(1, input.options?.maxRows ?? DEFAULT_MAX_ROWS), sectionTimeoutMs: Math.max(1, input.options?.sectionTimeoutMs ?? DEFAULT_TIMEOUT), now };
  const sections: CiscoSnapshotCollectedSection[] = [await collectIdentity(input, options)];
  const definitions: readonly [CiscoSnapshotCollectorSection, readonly string[]][] = [
    ['inventory', COLLECTOR_ROOTS.inventory], ['sensors', COLLECTOR_ROOTS.sensors], ['cpu', COLLECTOR_ROOTS.cpu], ['memory', COLLECTOR_ROOTS.memory], ['software', COLLECTOR_ROOTS.software], ['neighbors', COLLECTOR_ROOTS.neighbors], ['stack', COLLECTOR_ROOTS.stack],
  ];
  const enabled = new Set(input.options?.enabledSections ?? definitions.map(([section]) => section));
  const rest = await Promise.all(
    definitions
      .filter(([section]) => enabled.has(section))
      .map(([section, roots]) =>
        collectSection(
          { ...input, options: { ...input.options, signal: input.options?.signal } },
          section,
          roots,
          { ...options, signal: input.options?.signal },
        ),
      ),
  );
  return { collectedAt: now(), detection: input.probe?.detection ?? { vendor: 'unknown', family: 'unknown', isCiscoEnterprise: false, standardsOnly: true, diagnostics: [] }, sections: sections.concat(rest) };
}

export const collectCiscoSnapshotSections = collectCiscoSnapshot;
