import { mapSnmpError } from '../../errors';
import type { DecodedVarbind } from '../../snmp/types';
import type {
  CiscoSnapshotDiagnostic,
  CiscoSnapshotDetection,
  CiscoSnapshotModuleResolver,
  CiscoSnapshotProbeClient,
  CiscoSnapshotProbeInput,
  CiscoSnapshotProbeResult,
  CiscoSnapshotSectionCapability,
  CiscoSnapshotSource,
} from './types';

export const CISCO_ENTERPRISE_OID = '1.3.6.1.4.1.9';
export const OIDS = {
  sysDescr: '1.3.6.1.2.1.1.1.0',
  sysObjectId: '1.3.6.1.2.1.1.2.0',
  entityPhysical: '1.3.6.1.2.1.47.1.1.1.1',
  ciscoProcess: '1.3.6.1.4.1.9.9.109.1.1.1',
  ciscoMemory: '1.3.6.1.4.1.9.9.221.1.1.1',
  ciscoEnvmon: '1.3.6.1.4.1.9.9.13.1',
  entitySensor: '1.3.6.1.2.1.99.1.1.1',
  ciscoEntitySensor: '1.3.6.1.4.1.9.9.91.1.1.1',
  hostStorage: '1.3.6.1.2.1.25.2.3.1',
  ciscoImage: '1.3.6.1.4.1.9.9.25.1',
  ciscoCdp: '1.3.6.1.4.1.9.9.23.1',
  lldp: '1.0.8802.1.1.2.1.4.1',
  stackwise: '1.3.6.1.4.1.9.9.500.1',
} as const;

const MODULES = {
  entity: 'ENTITY-MIB', process: 'CISCO-PROCESS-MIB', memory: 'CISCO-ENHANCED-MEMPOOL-MIB',
  envmon: 'CISCO-ENVMON-MIB', image: 'CISCO-IMAGE-MIB', cdp: 'CISCO-CDP-MIB',
  lldp: 'LLDP-MIB', stackwise: 'CISCO-STACKWISE-MIB',
} as const;

type ProbeErrorKind = 'access-denied' | 'timeout' | 'failed' | 'not-found';

function textOf(vb: DecodedVarbind | undefined): string | undefined {
  if (!vb || vb.isError) return undefined;
  return String(vb.formattedValue ?? vb.value ?? '');
}
function values(result: Awaited<ReturnType<CiscoSnapshotProbeClient['get']>>): readonly DecodedVarbind[] {
  return 'varbinds' in result ? result.varbinds : result;
}
function errorKind(error: unknown): ProbeErrorKind {
  const mapped = mapSnmpError(error);
  if (mapped.code === 'TIMEOUT') return 'timeout';
  if (mapped.code === 'SET_NOT_WRITABLE' || /access denied|not authorized|no access|authorization/i.test(mapped.message)) return 'access-denied';
  if (/no.?such|not found|unsupported/i.test(mapped.message)) return 'not-found';
  return 'failed';
}
function diagnostic(kind: ProbeErrorKind, oid: string, error?: unknown): CiscoSnapshotDiagnostic {
  const message = kind === 'access-denied' ? 'SNMP access was denied for this probe.' : kind === 'timeout' ? 'The SNMP probe timed out.' : kind === 'not-found' ? 'The agent does not implement this probe.' : 'The SNMP probe failed.';
  return { code: kind === 'failed' ? 'probe-failed' : kind, message, oid, ...(error ? { cause: mapSnmpError(error).message } : {}) };
}
async function get(client: CiscoSnapshotProbeClient, oids: readonly string[]): Promise<readonly DecodedVarbind[]> {
  return values(await client.get(oids));
}
function source(oid: string, module?: string, kind: CiscoSnapshotSource['kind'] = 'table-root'): CiscoSnapshotSource { return { oid, kind, ...(module ? { module } : {}) }; }
function moduleAvailable(modules: CiscoSnapshotModuleResolver | undefined, module: string): boolean { return modules?.has(module) ?? true; }

export function detectCisco(sysObjectId: string | undefined, sysDescr?: string): CiscoSnapshotDetection {
  const normalized = sysObjectId?.trim().replace(/^OID:/i, '');
  const isCiscoEnterprise = normalized === CISCO_ENTERPRISE_OID || normalized?.startsWith(`${CISCO_ENTERPRISE_OID}.`) === true;
  const smallBusiness = /cisco\s+(small\s+business|sg\d|sf\d|sl\d|business)/i.test(sysDescr ?? '') || normalized?.startsWith('1.3.6.1.4.1.9.6.') === true;
  const diagnostics: CiscoSnapshotDiagnostic[] = [];
  if (smallBusiness) diagnostics.push({ code: 'small-business', message: 'Cisco Small Business family detected; proprietary coverage may be limited.' });
  if (!isCiscoEnterprise) diagnostics.push({ code: 'non-cisco', message: 'sysObjectID is outside enterprise 9; use standards-only sections.' });
  if (!isCiscoEnterprise) diagnostics.push({ code: 'standards-only', message: 'Standard MIB discovery remains available as an alternative.' });
  return { vendor: isCiscoEnterprise ? 'cisco' : sysObjectId ? 'non-cisco' : 'unknown', family: smallBusiness ? 'small-business' : isCiscoEnterprise ? 'ios' : 'unknown', isCiscoEnterprise, standardsOnly: !isCiscoEnterprise, ...(normalized ? { sysObjectId: normalized } : {}), ...(sysDescr ? { sysDescr } : {}), diagnostics };
}

/** Section, roots the collector walks for it, and the MIB that names the primary root. */
const SECTION_DEFS = [
  ['inventory', [OIDS.entityPhysical], MODULES.entity],
  ['cpu', [OIDS.ciscoProcess], MODULES.process],
  ['memory', [OIDS.ciscoMemory, OIDS.hostStorage], MODULES.memory],
  ['sensors-power', [OIDS.ciscoEnvmon, OIDS.entitySensor, OIDS.ciscoEntitySensor], MODULES.envmon],
  ['software-images', [OIDS.ciscoImage], MODULES.image],
  ['neighbors', [OIDS.ciscoCdp], MODULES.cdp],
  ['neighbors-standards', [OIDS.lldp], MODULES.lldp],
  ['stack', [OIDS.stackwise], MODULES.stackwise],
] as const;

/** A table root has no instance to Get: GetNext shows whether anything exists below it. */
async function hasRows(client: CiscoSnapshotProbeClient, root: string): Promise<boolean> {
  try {
    const result = values(await client.getNext([root]));
    return result.some((vb) => !vb.isError && vb.oid.startsWith(`${root}.`));
  } catch (error) {
    // SNMPv1 reports the end of the MIB view as noSuchName.
    if (errorKind(error) === 'not-found') return false;
    throw error;
  }
}

async function probeSection(client: CiscoSnapshotProbeClient, name: string, roots: readonly string[], module: string, modules: CiscoSnapshotModuleResolver | undefined, cisco: boolean): Promise<CiscoSnapshotSectionCapability> {
  const sources = roots.map((oid) => source(oid, oid === roots[0] ? module : undefined));
  const usableRoots = cisco ? roots : roots.filter((oid) => !oid.startsWith(`${CISCO_ENTERPRISE_OID}.`));
  if (usableRoots.length === 0) return { section: name, state: 'unsupported', sources, diagnostics: [{ code: 'standards-only', message: 'Cisco-specific section skipped for a non-Cisco agent.', module }] };
  const missing = !moduleAvailable(modules, module);
  const absent: CiscoSnapshotDiagnostic[] = missing ? [{ code: 'missing-mib', message: `${module} text is unavailable.`, module }] : [];
  let failure: { error: unknown; oid: string } | undefined;
  for (const oid of usableRoots) {
    try {
      if (!(await hasRows(client, oid))) continue;
      // The module only names the primary root; rows from a fallback root do not need it.
      const unnamed = missing && oid === roots[0];
      return { section: name, state: unnamed ? 'missing-mib' : 'supported', sources, diagnostics: unnamed ? [{ code: 'numeric-oid-only', message: `Numeric OID responded, but ${module} text is unavailable.`, module, oid }] : [] };
    } catch (error) {
      failure ??= { error, oid };
    }
  }
  if (failure) return { section: name, state: 'failed', sources, diagnostics: [diagnostic(errorKind(failure.error), failure.oid, failure.error), ...absent] };
  return { section: name, state: 'unsupported', sources, diagnostics: [diagnostic('not-found', usableRoots[0]!), ...absent] };
}

export async function probeCiscoSnapshot(input: CiscoSnapshotProbeInput): Promise<CiscoSnapshotProbeResult> {
  const now = input.options?.now ?? Date.now;
  let valuesByOid: readonly DecodedVarbind[] = [];
  let detection: CiscoSnapshotDetection;
  try {
    valuesByOid = await get(input.client, [OIDS.sysObjectId, OIDS.sysDescr]);
    detection = detectCisco(textOf(valuesByOid.find((v) => v.oid === OIDS.sysObjectId)), textOf(valuesByOid.find((v) => v.oid === OIDS.sysDescr)));
  } catch (error) {
    const kind = errorKind(error);
    detection = detectCisco(undefined);
    detection.diagnostics.push(diagnostic(kind, OIDS.sysObjectId, error));
  }
  const sections = await Promise.all(SECTION_DEFS.map(([name, roots, module]) => probeSection(input.client, name, roots, module, input.options?.modules, detection.isCiscoEnterprise)));
  return { collectedAt: now(), detection, sections };
}
