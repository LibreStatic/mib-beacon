export type SwitchMapConfidence = 'high' | 'medium' | 'low';

export type SwitchMapEvidence =
  | 'dot1d-fdb'
  | 'dot1q-fdb'
  | 'bridge-port'
  | 'ip-net-to-physical'
  | 'legacy-arp'
  | 'lldp';

export interface SwitchMapNeighbor {
  chassisId?: string;
  portId?: string;
  systemName?: string;
}

/** The immutable row exposed by the switch mapper. */
export interface SwitchMapEndpoint {
  vlanId?: number;
  /** VLANs considered when the device reports a shared or unresolved FDB. */
  vlanCandidates?: number[];
  mac: string;
  ipAddresses: string[];
  bridgePort?: number;
  ifIndex?: number;
  interfaceName?: string;
  neighbor?: SwitchMapNeighbor;
  confidence: SwitchMapConfidence;
  evidence: SwitchMapEvidence[];
  warnings?: string[];
}

export interface BridgePortEvidence {
  bridgePort: number;
  ifIndex: number;
  interfaceName?: string;
  /** Optional LAG/port-channel identity from the interface table. */
  lagIfIndex?: number;
}

export interface VlanFdbEvidence {
  vlanId: number;
  fdbId: number;
}

export interface FdbEvidence {
  mac: string | readonly number[];
  source: 'dot1d-fdb' | 'dot1q-fdb';
  bridgePort?: number;
  /** dot1qTpFdbTable's first index is an FDB ID, not a VLAN ID. */
  fdbId?: number;
  /** Candidate VLANs may be supplied by a recorded/partial table. */
  vlanCandidates?: number[];
  stale?: boolean;
  oid?: string;
}

export interface IpNeighborEvidence {
  ipAddress: string;
  mac: string | readonly number[];
  vlanId?: number;
  source: 'ip-net-to-physical' | 'legacy-arp';
  oid?: string;
}

export interface LldpEvidence {
  localBridgePort?: number;
  localIfIndex?: number;
  chassisId?: string;
  portId?: string;
  systemName?: string;
  oid?: string;
}

export interface SwitchMapInput {
  fdb: readonly FdbEvidence[];
  vlans?: readonly VlanFdbEvidence[];
  bridgePorts?: readonly BridgePortEvidence[];
  neighbors?: readonly IpNeighborEvidence[];
  lldp?: readonly LldpEvidence[];
  /** Tables that the agent explicitly reported as unsupported/unavailable. */
  missingTables?: readonly SwitchMapDiagnosticSource[];
}

export type SwitchMapDiagnosticSource =
  | 'dot1d-fdb'
  | 'dot1q-fdb'
  | 'vlan'
  | 'bridge-port'
  | 'ip-net-to-physical'
  | 'legacy-arp'
  | 'lldp';

export interface SwitchMapDiagnostic {
  source: SwitchMapDiagnosticSource;
  message: string;
  oid?: string;
}

export interface SwitchMapWarning {
  code:
    | 'ambiguous-fdb'
    | 'missing-fdb-mapping'
  | 'stale-fdb'
    | 'stale-evidence'
  | 'missing-table'
    | 'ambiguous-neighbor'
    | 'time-mark-changed'
    | 'truncated'
    | 'cancelled';
  message: string;
  source?: SwitchMapDiagnosticSource;
}

export interface SwitchMapResult {
  endpoints: SwitchMapEndpoint[];
  warnings: SwitchMapWarning[];
  diagnostics: SwitchMapDiagnostic[];
}
