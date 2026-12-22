import type { SecretStore, StorageAdapter } from '@mibbeacon/transport';
import type { KnownSensitiveValues } from './redaction';

const HOST_KEY = /^(?:host|hostname|address|sourceaddress|destination|url|baseurl|endpoint|server)$/i;
const STORED_USER_KEY = /^(?:user|username|securityname)$/i;

interface Accumulator {
  secretRefs: Set<string>;
  hosts: Set<string>;
  identities: Set<string>;
}

function addHost(hosts: Set<string>, value: string): void {
  const url = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]*@)?(\[[^\]]+\]|[^/:?#]+)/i.exec(value);
  const host = (url ? url[1]! : value).replace(/^\[|\]$/g, '').trim();
  if (host && !/\s/.test(host)) hosts.add(host);
}

function visit(value: unknown, into: Accumulator): void {
  if (Array.isArray(value)) {
    for (const item of value) visit(item, into);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (typeof child !== 'string') visit(child, into);
    else if (/ref$/i.test(key)) into.secretRefs.add(child);
    else if (HOST_KEY.test(key)) addHost(into.hosts, child);
    else if (STORED_USER_KEY.test(key)) into.identities.add(child);
  }
}

function parse(json: string | null): unknown {
  try {
    return json ? (JSON.parse(json) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * Reads every secret, host and account name stored on this installation so the
 * diagnostics redactor can match them literally. The values never leave memory.
 */
export async function collectKnownSensitiveValues(
  db: StorageAdapter,
  secrets: SecretStore,
): Promise<KnownSensitiveValues> {
  const into: Accumulator = { secretRefs: new Set(), hosts: new Set(), identities: new Set() };
  const ref = (value: string | null) => {
    if (value) into.secretRefs.add(value);
  };
  for (const row of db.all<{
    name: string;
    profile_json: string;
    community_ref: string | null;
    auth_ref: string | null;
    priv_ref: string | null;
  }>('SELECT name, profile_json, community_ref, auth_ref, priv_ref FROM agents')) {
    // Agent labels that look like machine names identify the network as much as the host does.
    if (/^[\w.-]*[\d.-][\w.-]*$/.test(row.name)) into.hosts.add(row.name);
    ref(row.community_ref);
    ref(row.auth_ref);
    ref(row.priv_ref);
    visit(parse(row.profile_json), into);
  }
  for (const row of db.all<{ name: string; auth_ref: string | null; priv_ref: string | null }>(
    'SELECT name, auth_ref, priv_ref FROM trap_v3_users',
  )) {
    ref(row.auth_ref);
    ref(row.priv_ref);
    into.identities.add(row.name);
  }
  for (const row of db.all<{ config_json: string; secret_ref: string | null }>(
    'SELECT config_json, secret_ref FROM automation_profiles',
  )) {
    ref(row.secret_ref);
    visit(parse(row.config_json), into);
  }
  for (const row of db.all<{ config_json: string }>('SELECT config_json FROM resolver_sources'))
    visit(parse(row.config_json), into);
  for (const row of db.all<{ source_address: string; security_name: string | null }>(
    'SELECT DISTINCT source_address, security_name FROM traps LIMIT 2000',
  )) {
    addHost(into.hosts, row.source_address);
    if (row.security_name) into.identities.add(row.security_name);
  }
  const values = await Promise.all(
    [...into.secretRefs].map((reference) => secrets.get(reference).catch(() => null)),
  );
  return {
    secrets: values.filter((value): value is string => Boolean(value)),
    hosts: [...into.hosts],
    identities: [...into.identities],
  };
}
