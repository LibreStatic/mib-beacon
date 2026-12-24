import type { AgentSpec, DecodedVarbind } from '../../snmp/types';

export type CiscoSnapshotSectionState =
  | 'supported'
  | 'partial'
  | 'unsupported'
  | 'failed'
  | 'missing-mib';

export type CiscoSnapshotDiagnosticCode =
  | 'access-denied'
  | 'timeout'
  | 'not-found'
  | 'missing-mib'
  | 'non-cisco'
  | 'probe-failed'
  | 'numeric-oid-only'
  | 'small-business'
  | 'standards-only';

export interface CiscoSnapshotDiagnostic {
  code: CiscoSnapshotDiagnosticCode;
  message: string;
  oid?: string;
  module?: string;
  cause?: string;
}

export interface CiscoSnapshotSource {
  oid: string;
  module?: string;
  kind: 'scalar' | 'table-root' | 'identity';
  resolvedName?: string;
}

export interface CiscoSnapshotSectionCapability {
  section: string;
  state: CiscoSnapshotSectionState;
  sources: CiscoSnapshotSource[];
  diagnostics: CiscoSnapshotDiagnostic[];
}

export interface CiscoSnapshotProbeResponse {
  varbinds: DecodedVarbind[];
}

export interface CiscoSnapshotProbeClient {
  get(oids: readonly string[]): Promise<CiscoSnapshotProbeResponse | readonly DecodedVarbind[]>;
  getNext(oids: readonly string[]): Promise<CiscoSnapshotProbeResponse | readonly DecodedVarbind[]>;
  walk?(rootOid: string): Promise<CiscoSnapshotProbeResponse | readonly DecodedVarbind[]>;
}

export interface CiscoSnapshotModuleResolver {
  has(module: string): boolean;
}

export interface CiscoSnapshotProbeOptions {
  modules?: CiscoSnapshotModuleResolver;
  now?: () => number;
}

export interface CiscoSnapshotDetection {
  vendor: 'cisco' | 'non-cisco' | 'unknown';
  family: 'ios' | 'small-business' | 'unknown';
  isCiscoEnterprise: boolean;
  standardsOnly: boolean;
  sysObjectId?: string;
  sysDescr?: string;
  diagnostics: CiscoSnapshotDiagnostic[];
}

export interface CiscoSnapshotProbeResult {
  collectedAt: number;
  detection: CiscoSnapshotDetection;
  sections: CiscoSnapshotSectionCapability[];
}

export interface CiscoSnapshotProbeInput {
  agent?: AgentSpec;
  client: CiscoSnapshotProbeClient;
  options?: CiscoSnapshotProbeOptions;
}
