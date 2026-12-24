/** Response shapes, published in OpenAPI and used to generate the client types. */
import { count, flag, list, nullable, object, oneOf, text, type Schema } from './schema';

export const ROLES = ['tenant-admin', 'operator', 'viewer'] as const;

export const identitySchema = object({
  id: text(),
  username: text(),
  displayName: text(),
  kind: oneOf('local', 'oidc'),
  applianceAdmin: flag,
  breakGlass: flag,
  enabled: flag,
  revision: count(),
});
export const tenantSchema = object({
  id: text(),
  slug: text(),
  name: text(),
  enabled: flag,
  revision: count(),
  createdAt: count(),
  updatedAt: count(),
});
export const memberSchema = object({
  tenantId: text(),
  identityId: text(),
  username: text(),
  displayName: text(),
  role: oneOf('appliance-admin', ...ROLES),
  enabled: flag,
  source: text(),
  revision: count(),
});
export const serviceAccountSchema = object({
  id: text(),
  tenantId: text(),
  name: text(),
  tokenPrefix: text(),
  scopes: list(text()),
  createdAt: count(),
  expiresAt: nullable(count()),
  revokedAt: nullable(count()),
});
export const sessionSchema = object({
  id: text(),
  identityId: text(),
  username: text(),
  createdAt: count(),
  lastSeenAt: count(),
  absoluteExpiresAt: count(),
  current: flag,
});
export const auditSchema = object({
  id: text(),
  createdAt: count(),
  actorIdentityId: nullable(text()),
  actor: nullable(text()),
  authKind: text(),
  tenantId: nullable(text()),
  action: text(),
  targetType: nullable(text()),
  targetId: nullable(text()),
  outcome: text(),
  ipAddress: nullable(text()),
  requestId: nullable(text()),
});
export const oidcGrantSchema = object({
  group: text(256),
  tenantId: text(64),
  role: oneOf(...ROLES),
});
export const oidcSettingsSchema = object({
  name: text(80),
  issuer: text(512),
  clientId: text(256),
  redirectUri: text(512),
  scopes: list(text(64), 20),
  groupsClaim: text(64, 0),
  grants: list(oidcGrantSchema, 100),
  'localSecondFactor?': oneOf('admins', 'everyone', 'off'),
});
export const oidcProviderSchema = object({
  id: text(),
  enabled: flag,
  revision: count(),
  confirmed: nullable(oidcSettingsSchema),
  draft: nullable(oidcSettingsSchema),
  draftTested: flag,
  hasClientSecret: flag,
});
export const workerSchema = object({
  tenantId: text(),
  state: text(),
  generation: count(),
  reason: nullable(text()),
  updatedAt: count(),
});

export const page = (items: Schema): Schema =>
  object({ items: list(items, 200), nextCursor: nullable(text()) });
