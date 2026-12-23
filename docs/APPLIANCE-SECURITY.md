# MIB Beacon appliance security

How the multi-user server identifies people and programs, and what it enforces.
Setup is described in [APPLIANCE-BOOTSTRAP.md](APPLIANCE-BOOTSTRAP.md), and
backups in [APPLIANCE-OPERATIONS.md](APPLIANCE-OPERATIONS.md).

## Roles

Access is denied unless a permission is granted.

| Action                                                                          | Allowed                                              |
| ------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Appliance settings, sign-in providers, create or disable tenants, user accounts | appliance administrator                              |
| Members and service accounts of a tenant                                        | appliance administrator, that tenant's administrator |
| Agents, rules, settings, SNMP writes and actions                                | tenant administrator, operator                       |
| View, query, export                                                             | tenant administrator, operator, viewer               |
| Preview a catalog at a URL that is not saved yet                                | tenant administrator                                 |
| Arbitrary direct or shell actions, and turning them on                          | appliance administrator                              |

Changing or removing a membership cannot leave a tenant without the administrator
it had, whoever asks. A new tenant has none until one is added. Two things still
can: disabling that person's account, and an identity provider that stops listing
their group. Both must take effect, and an appliance administrator can then name
another. The appliance always keeps an enabled appliance administrator and a
local break-glass account.

A role change applies to the next request. It ends the sessions bound to that
tenant; the person stays signed in to other tenants.

Readers who may not manage agents (viewers, and tokens without that scope) receive
captures, captured-packet exports, and received notifications with SNMP
communities and stored secrets masked, including the community that a proxy
forwards as `snmpTrapCommunity.0`; their searches do not match it. Values that a device returns to an SNMP
query are shown as they are.

## Passwords and second factor

- Local passwords have at least 12 characters and are stored as Argon2id hashes.
- Time-based one-time codes accept one time step either way and cannot be
  replayed. Recovery codes are shown once and work once.
- Failed sign-ins are delayed and limited per account and address (5 in 15
  minutes) and per address (30); at those limits nothing more is accepted until the
  15 minutes end. For the per-account limit an IPv6 /64 counts as one address.
  The per-address limit applies to each IPv6 address; a whole /64, which a LAN
  usually shares, has a higher, soft limit (300 failures, then one attempt every
  few seconds), which does not apply to an address that has signed in before.
  Wrong second-factor codes are also limited per account (10 in 15 minutes), from
  any address.
- Confirming the password inside a signed-in session is limited per account only.
- Turning on the second factor, turning it off, and linking a provider account all
  require the current password. Accounts that sign in only through a provider have
  no local second factor.
- Removing a linked provider account ends the account's other sessions.
- Above 50 failures, an account accepts one attempt every few seconds from
  elsewhere, so that an attacker cannot lock it out.
- Break-glass access from the appliance host stays available during an attack:
  sign in through the loopback interface (for example with
  `docker compose exec`). It has its own verification slots and is not subject to
  the per-account limit.
- Changing a password or the second factor revokes the other sessions.

## Sessions and requests

- Session tokens are random, stored only as hashes, and sent in `HttpOnly`,
  `SameSite=Lax` cookies that are `Secure` in production.
- Sessions expire after 12 idle hours, and after 7 days in any case. Signing in,
  confirming a second factor, and switching tenants rotate the session. Rotating it
  keeps the original 7-day limit.
- A request that changes something needs an allowed origin and the CSRF token.
- Large request bodies share 96 MiB, at most 48 MiB per tenant and 32 MiB per
  account, charged as bytes arrive. A body that pauses for 15 seconds or takes
  more than 2 minutes is refused.
- Replies kept for `Idempotency-Key` replays are encrypted and expire after 24
  hours. A reply above 64 KiB, or beyond 2 MiB per caller and 16 MiB per tenant, is
  not kept: repeating the request answers `409 reply_not_kept` and runs nothing.
  A caller can hold 2,000 keys.
- Credentials in a query string are refused.
- The server has no TLS of its own. Production start requires a trusted TLS
  proxy (`MIB_BEACON_SERVER_TRUSTED_TLS_PROXY=true`) and
  `MIB_BEACON_ALLOWED_ORIGINS`. CORS is not offered.

## Single sign-on (OpenID Connect)

- Authorization code flow with PKCE, state, nonce, and an exact redirect URI.
  The ID token signature, issuer, audience, and times are verified.
- The client secret is stored encrypted and is never returned.
- A provider is edited as a draft. The draft must pass a test before it can be
  activated. Local sign-in remains available.
- A person gets only the tenant roles that an exact group mapping names. Single
  sign-on never grants appliance administration, and never changes memberships
  that an administrator added by hand.
- Accounts are never linked by name or email. A signed-in person links a
  provider account to their own account explicitly, and confirms their password
  first. An appliance administrator can list and remove the links of another
  account, also when resetting its password.
- **Require local second factor** is a setting of each provider. It applies to people
  who have set up a local authenticator and sign in through that provider:
  appliance administrators only (the default), everyone, or nobody. With nobody, the
  provider alone is trusted, so require a second factor there. A person without a
  local authenticator is not asked for a code.

## Service accounts

- Each belongs to one tenant and has scopes that are no broader than the person
  who created it. It cannot manage members or other service accounts, and cannot
  run arbitrary actions.
- The token is shown once, stored as a prefix and an Argon2id hash, and can
  expire, be rotated, or be revoked. Rotation keeps the expiry unless a new one is
  given. Send it as `Authorization: Bearer`.
- Only an appliance administrator can grant the `appliance.metrics.read` scope,
  which reads `/metrics` (appliance-wide counts) and nothing else. Use a token
  with just that scope for Prometheus.
- After 20 rejected tokens in 15 minutes an address is answered with 429, and a
  whole IPv6 /64 after 400; tokens that already worked keep working.

## Outbound connections

Resolver sources, MIB imports from a URL, and FTP, SSH, and SMTP destinations are
opened by the tenant worker for people who do not own its network. After name
resolution, and again for every redirect, the worker refuses loopback, link-local,
multicast, and cloud metadata addresses, the addresses of its own interfaces, and
IPv6 forms that stand for any of these. It connects to the address it checked, so a
name cannot change in between. This cannot be turned off. SNMP is not affected,
and desktop and mobile apps are not restricted.

Private networks are allowed by default. Under **Administration > Action
security**, an appliance administrator can restrict them to a list of addresses and
CIDR blocks (`PUT /api/v1/appliance/network-policy`). A change applies to running
workers at once, and no worker is used under a replaced rule.

A stored password, key, or secret header of a resolver source or SMTP profile is
never sent to a new scheme, host, or port: changing them requires entering it
again.

## Audit and limits

- The control database records actor, authentication kind, tenant, action,
  target, outcome, address, and request ID, without secrets. The database refuses
  to delete audit records. Attempts without a valid credential are counted
  rather than recorded one by one when they come in bulk. So are repetitions by a
  signed-in caller: of one refused or failed request the first 5 in 15 minutes are
  written, and of a change that any account or reader can repeat (its own
  sessions, previews) the first 20. The rest of the window becomes one record with
  `repeats`, the number it stands for. A count not yet written is lost if the
  server stops. Changes that need a role above viewer are always recorded.
- Audit records are never removed by the appliance. To keep a copy elsewhere, page
  through `GET /api/v1/tenants/{tenantId}/audit` (or `/api/v1/audit` for the whole
  appliance) until `nextCursor` is `null`, and keep the appliance backups, which
  contain the database. Watch the size of the data volume.
- Results of API operations are kept in memory only: at most 10,000 values and
  16 MiB per operation, 48 MiB per tenant, and 160 MiB for the server. The oldest
  finished results give way first (`resultsAvailable: false`); an operation that
  still does not fit ends with `truncated: true` and a `truncationReason`.
- The state of long-running operations survives a restart, their results do not.
  An interrupted write is reported as uncertain: check the target before repeating
  it.
