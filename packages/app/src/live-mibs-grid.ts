import type { DecodedVarbind, MibNodeDetail } from '@mibbeacon/core/client';

export interface LiveMibGridRow {
  oid: string;
  value: DecodedVarbind;
  metadata?: MibNodeDetail;
  updatedAt: number;
}

export interface LiveMibDocumentObject {
  id: string;
  name: string;
  definitionOid: string;
  rows: LiveMibGridRow[];
}

export interface LiveMibDocumentModule {
  id: string;
  name: string;
  objects: LiveMibDocumentObject[];
}

export function liveMibInstanceKey(row: LiveMibGridRow): string {
  const definitionOid = row.metadata?.oid;
  if (definitionOid && row.oid.startsWith(`${definitionOid}.`))
    return row.oid.slice(definitionOid.length + 1);
  const resolvedName = row.value.name;
  if (resolvedName?.includes('.')) return resolvedName.slice(resolvedName.indexOf('.') + 1);
  return row.oid;
}

export function buildLiveMibDocumentGroups(
  rows: readonly LiveMibGridRow[],
): LiveMibDocumentModule[] {
  const modules = new Map<string, Map<string, LiveMibDocumentObject>>();
  for (const row of rows) {
    const resolvedName = row.value.name?.split('.')[0];
    const moduleName = row.metadata?.module ?? 'MIB objects';
    const definitionOid = row.metadata?.oid ?? `name:${resolvedName ?? row.oid}`;
    const objectName = row.metadata?.name ?? resolvedName ?? row.oid;
    let objects = modules.get(moduleName);
    if (!objects) {
      objects = new Map();
      modules.set(moduleName, objects);
    }
    let object = objects.get(definitionOid);
    if (!object) {
      object = {
        id: `${moduleName}:${definitionOid}`,
        name: objectName,
        definitionOid,
        rows: [],
      };
      objects.set(definitionOid, object);
    }
    object.rows.push(row);
  }
  return [...modules.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, objects]) => ({
      id: `module:${name}`,
      name,
      objects: [...objects.values()]
        .sort(
          (left, right) =>
            left.name.localeCompare(right.name) ||
            left.definitionOid.localeCompare(right.definitionOid, undefined, { numeric: true }),
        )
        .map((object) => ({
          ...object,
          rows: [...object.rows].sort((left, right) =>
            left.oid.localeCompare(right.oid, undefined, { numeric: true }),
          ),
        })),
    }));
}

export function mergeLiveMibRows(
  current: ReadonlyMap<string, LiveMibGridRow>,
  batch: readonly DecodedVarbind[],
  now = Date.now(),
): Map<string, LiveMibGridRow> {
  const next = new Map(current);
  for (const value of batch) {
    const existing = next.get(value.oid);
    next.set(value.oid, { oid: value.oid, value, updatedAt: now, metadata: existing?.metadata });
  }
  return next;
}

/** Attach metadata for a whole batch with a single copy of the row map. */
export function attachLiveMibMetadata(
  current: ReadonlyMap<string, LiveMibGridRow>,
  entries: Iterable<readonly [string, MibNodeDetail]>,
): Map<string, LiveMibGridRow> {
  const next = new Map(current);
  for (const [oid, metadata] of entries) {
    const row = next.get(oid);
    if (row) next.set(oid, { ...row, metadata });
  }
  return next;
}

/** The part of a resolution that depends only on the object, not the instance. */
export interface LiveMibDefinitionRef {
  definitionOid: string;
  module?: string;
}

/**
 * Resolve metadata for a batch with one node lookup per definition. Instances of
 * a known definition are matched by OID prefix without another engine call.
 */
export function createLiveMibMetadataLoader(source: {
  resolve(oid: string): Promise<LiveMibDefinitionRef | null | undefined>;
  node(oid: string, module?: string): Promise<MibNodeDetail | null | undefined>;
}) {
  const definitions = new Map<string, Promise<MibNodeDetail | null>>();
  // Only columns and scalars own everything below them; a resolution that fell
  // back to an ancestor node must not capture its unrelated descendants.
  const leaves = new Map<string, MibNodeDetail>();
  const known = (oid: string) => {
    let end = oid.length;
    while ((end = oid.lastIndexOf('.', end - 1)) > 0) {
      const match = leaves.get(oid.slice(0, end));
      if (match) return match;
    }
    return undefined;
  };
  let chain: Promise<unknown> = Promise.resolve();
  const lookup = async (oid: string): Promise<MibNodeDetail | null> => {
    const cached = known(oid);
    if (cached) return cached;
    const resolved = await source.resolve(oid);
    if (!resolved) return null;
    let definition = definitions.get(resolved.definitionOid);
    if (!definition) {
      definition = source
        .node(resolved.definitionOid, resolved.module)
        .then((detail) => detail ?? null);
      definitions.set(resolved.definitionOid, definition);
      void definition.then(
        (detail) => {
          if (detail?.kind === 'column' || detail?.kind === 'scalar') {
            leaves.set(resolved.definitionOid, detail);
          }
        },
        () => undefined,
      );
      // A failed lookup must be retried by the next batch.
      definition.catch(() => definitions.delete(resolved.definitionOid));
    }
    return definition;
  };
  return (oids: readonly string[]): Promise<Array<[string, MibNodeDetail]>> => {
    // Batches run one after another so later ones reuse what earlier ones found.
    const run = chain.then(async () => {
      const found: Array<[string, MibNodeDetail]> = [];
      for (const oid of oids) {
        const detail = await lookup(oid);
        if (detail) found.push([oid, detail]);
      }
      return found;
    });
    chain = run.catch(() => undefined);
    return run;
  };
}

export function valueText(value: DecodedVarbind, preferFormatted = true): string {
  return String(
    preferFormatted
      ? (value.formattedValue ?? value.value)
      : (value.rawValue ?? value.value),
  );
}
