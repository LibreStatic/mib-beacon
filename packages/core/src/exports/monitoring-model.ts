import type { MibNodeDetail } from '@mibbeacon/smi';

export type MonitoringExportFormat = 'prometheus' | 'zabbix';

export interface MonitoringNodeSelection {
  node: MibNodeDetail;
  /** Optional stable user-facing name; otherwise derived from the MIB symbol. */
  name?: string;
  /** Include this node in the generated walk set. */
  walk?: boolean;
  /** User corrections applied on top of the MIB definition. */
  override?: MonitoringMetricOverride;
}

export const METRIC_OVERRIDE_TYPES = ['gauge', 'counter', 'DisplayString', 'OctetString'] as const;

export interface MonitoringMetricOverride {
  type?: (typeof METRIC_OVERRIDE_TYPES)[number];
  scale?: number;
  help?: string;
}

export interface MonitoringExportDraft {
  name: string;
  format: MonitoringExportFormat;
  version: '0.30.1' | '7.4';
  selectedNodes: MonitoringNodeSelection[];
  intervalSeconds?: number;
  labels?: Record<string, string>;
  walkRoots?: string[];
  lookups?: { source: string; target: string }[];
  includeDescriptions?: boolean;
}

export interface MonitoringExportNode {
  name: string;
  oid: string;
  kind: MibNodeDetail['kind'];
  syntax?: string;
  access?: string;
  units?: string;
  displayHint?: string;
  enumValues?: Record<string, number>;
  indexes?: string[];
  impliedIndexes?: string[];
  augments?: string[];
  description?: string;
  /** Module that defines the object; the Prometheus generator must load it. */
  module?: string;
  override?: MonitoringMetricOverride;
  walk: boolean;
}

export interface MonitoringExportModel {
  name: string;
  format: MonitoringExportFormat;
  version: MonitoringExportDraft['version'];
  intervalSeconds: number;
  labels: Record<string, string>;
  nodes: MonitoringExportNode[];
  walkRoots: string[];
  lookups: { source: string; target: string }[];
  includeDescriptions: boolean;
}

export interface MonitoringExportValidation {
  errors: string[];
  warnings: string[];
}

export interface MonitoringExportBuildResult {
  model?: MonitoringExportModel;
  validation: MonitoringExportValidation;
}

const OID = /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))*$/;
const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_LABEL = /(community|password|secret|token|credential|auth|priv)/i;
const VALID_KINDS = new Set<MibNodeDetail['kind']>(['scalar', 'column', 'table', 'entry']);

function identifier(value: string, fallback: string): string {
  const ascii = value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]/g, '_');
  const compact = ascii.replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  const candidate = compact || fallback;
  return /^[A-Za-z_]/.test(candidate) ? candidate : `mib_${candidate}`;
}

function normalizedName(selection: MonitoringNodeSelection): string {
  return identifier(selection.name?.trim() || selection.node.name, `oid_${selection.node.oid.replaceAll('.', '_')}`);
}

/** OID a GET can actually read: scalar objects need their ".0" instance. */
export function exportOid(node: Pick<MibNodeDetail, 'oid' | 'kind'>): string {
  return node.kind === 'scalar' && !node.oid.endsWith('.0') ? `${node.oid}.0` : node.oid;
}

/** Conceptual tables and rows are never read directly, so not-accessible is expected on them. */
function isContainer(node: MibNodeDetail): boolean {
  return node.kind === 'table' || node.kind === 'entry';
}

function hasNotAccessible(node: MibNodeDetail): boolean {
  return node.access?.toLocaleLowerCase().includes('not-accessible') ?? false;
}

function validateVersion(draft: MonitoringExportDraft, errors: string[]): void {
  if (draft.format === 'prometheus' && draft.version !== '0.30.1') {
    errors.push('Prometheus exports require generator version 0.30.1.');
  }
  if (draft.format === 'zabbix' && draft.version !== '7.4') {
    errors.push('Zabbix exports require YAML version 7.4.');
  }
}

function hasColumnOf(draft: MonitoringExportDraft, oid: string): boolean {
  return draft.selectedNodes.some(
    (selection) => selection?.node?.kind === 'column' && selection.node.oid.startsWith(`${oid}.`),
  );
}

export function validateMonitoringExportDraft(draft: MonitoringExportDraft): MonitoringExportValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!draft || typeof draft !== 'object') return { errors: ['An export draft is required.'], warnings };
  if (!draft.name?.trim()) errors.push('An export name is required.');
  if (draft.format !== 'prometheus' && draft.format !== 'zabbix') errors.push('Unsupported export format.');
  else validateVersion(draft, errors);
  if (!Array.isArray(draft.selectedNodes) || draft.selectedNodes.length === 0) {
    errors.push('Select at least one supported MIB node.');
  }
  const interval = draft.intervalSeconds ?? 60;
  if (!Number.isSafeInteger(interval) || interval < 5 || interval > 86_400) {
    errors.push('Polling interval must be an integer between 5 and 86400 seconds.');
  }
  const names = new Map<string, string>();
  const oids = new Set<string>();
  for (const selection of draft.selectedNodes ?? []) {
    const node = selection?.node;
    if (!node || typeof node !== 'object') {
      errors.push('Every selection must include MIB node metadata.');
      continue;
    }
    if (!OID.test(node.oid)) errors.push(`Invalid numeric OID: ${node.oid}`);
    if (oids.has(node.oid)) errors.push(`Duplicate selected OID: ${node.oid}`);
    const override = selection.override;
    if (override?.type && !METRIC_OVERRIDE_TYPES.includes(override.type))
      errors.push(`Unsupported type override for ${node.name}: ${override.type}`);
    if (override?.scale !== undefined && !(Number.isFinite(override.scale) && override.scale > 0))
      errors.push(`Scale override for ${node.name} must be a positive number.`);
    oids.add(node.oid);
    if (!VALID_KINDS.has(node.kind)) errors.push(`Unsupported node kind for export: ${node.kind}`);
    if (!isContainer(node) && hasNotAccessible(node)) errors.push(`Node ${node.name} is not accessible and cannot be polled.`);
    if (draft.format === 'zabbix' && isContainer(node) && !hasColumnOf(draft, node.oid)) {
      errors.push(`Table ${node.name} needs at least one of its columns for a Zabbix discovery rule.`);
    }
    const name = normalizedName(selection);
    const previous = names.get(name);
    if (previous && previous !== node.oid) errors.push(`Duplicate generated metric name: ${name}`);
    names.set(name, node.oid);
    if (!node.description) warnings.push(`Node ${node.name} has no description.`);
    if (node.kind === 'column' && (!node.indexes || node.indexes.length === 0)) {
      warnings.push(`Column ${node.name} has no index metadata; it will be exported as a raw column.`);
    }
  }
  for (const [key] of Object.entries(draft.labels ?? {})) {
    if (!IDENTIFIER.test(key)) errors.push(`Label key is not an ASCII identifier: ${key}`);
    if (RESERVED_LABEL.test(key)) errors.push(`Label key is reserved for secret material: ${key}`);
  }
  for (const root of draft.walkRoots ?? []) {
    if (!OID.test(root) || !oids.has(root)) errors.push(`Walk root must reference a selected numeric OID: ${root}`);
  }
  const columns = new Map(
    (draft.selectedNodes ?? [])
      .filter((selection) => selection?.node?.kind === 'column')
      .map((selection) => [selection.node.oid, selection.node]),
  );
  for (const lookup of draft.lookups ?? []) {
    if (!oids.has(lookup.source) || !oids.has(lookup.target)) {
      errors.push('Lookup source and target must reference selected nodes.');
      continue;
    }
    const source = columns.get(lookup.source);
    const target = columns.get(lookup.target);
    if (!source?.indexes?.length || !target) {
      errors.push('Lookups need an indexed source column and a target column.');
    } else if (target.indexes?.join() !== source.indexes.join()) {
      errors.push(`Lookup ${source.name} to ${target.name} needs columns that share the same indexes.`);
    }
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}

export function buildMonitoringExportModel(draft: MonitoringExportDraft): MonitoringExportBuildResult {
  const validation = validateMonitoringExportDraft(draft);
  if (validation.errors.length) return { validation };
  const nodes = [...draft.selectedNodes]
    .sort((left, right) => left.node.oid.localeCompare(right.node.oid, 'en', { numeric: true }))
    .map((selection) => {
      const node = selection.node;
      return {
        name: normalizedName(selection),
        oid: exportOid(node),
        kind: node.kind,
        ...(node.module ? { module: node.module } : {}),
        ...(selection.override ? { override: { ...selection.override } } : {}),
        ...(node.syntax ? { syntax: node.syntax } : {}),
        ...(node.access ? { access: node.access } : {}),
        ...(node.units ? { units: node.units } : {}),
        ...(node.displayHint ? { displayHint: node.displayHint } : {}),
        ...(node.enumValues ? { enumValues: Object.fromEntries(Object.entries(node.enumValues).sort()) } : {}),
        ...(node.indexes ? { indexes: [...node.indexes] } : {}),
        ...(node.impliedIndexes ? { impliedIndexes: [...node.impliedIndexes] } : {}),
        ...(node.augments ? { augments: [...node.augments] } : {}),
        ...(draft.includeDescriptions && node.description ? { description: node.description } : {}),
        walk: selection.walk ?? (node.kind === 'table' || node.kind === 'column'),
      } satisfies MonitoringExportNode;
    });
  return {
    model: {
      name: draft.name.trim(),
      format: draft.format,
      version: draft.version,
      intervalSeconds: draft.intervalSeconds ?? 60,
      labels: Object.fromEntries(Object.entries(draft.labels ?? {}).sort(([a], [b]) => a.localeCompare(b))),
      nodes,
      walkRoots: [...(draft.walkRoots ?? [])].sort(),
      lookups: [...(draft.lookups ?? [])].sort((a, b) => a.source.localeCompare(b.source) || a.target.localeCompare(b.target)),
      includeDescriptions: draft.includeDescriptions ?? false,
    },
    validation,
  };
}
