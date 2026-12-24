export type RedactionCategory = 'secret' | 'network' | 'filesystem' | 'identity' | 'command';

/** Only identifiers can be preserved. Secrets and commands are always redacted. */
export type PreservableCategory = 'network' | 'filesystem' | 'identity';

export interface RedactionOptions {
  /** Explicitly preserve identifiers only when the user opts in per category. */
  preserve?: Partial<Record<PreservableCategory, boolean>>;
}

/** Values actually stored on this installation, redacted wherever they appear. */
export interface KnownSensitiveValues {
  secrets?: readonly string[];
  hosts?: readonly string[];
  identities?: readonly string[];
}

export interface RedactionContext extends RedactionOptions {
  known?: KnownSensitiveValues;
  /** Set to false only for schema-controlled sections whose keys are not user data. */
  classifyKeys?: boolean;
}

export interface RedactionResult<T> {
  value: T;
  counts: Record<RedactionCategory, number>;
}

type Counts = Record<RedactionCategory, number>;

const PRESERVABLE: readonly RedactionCategory[] = ['network', 'filesystem', 'identity'];

export function emptyRedactionCounts(): Counts {
  return { secret: 0, network: 0, filesystem: 0, identity: 0, command: 0 };
}

function marker(category: RedactionCategory): string {
  return `[REDACTED:${category}]`;
}

function shouldPreserve(context: RedactionContext, category: RedactionCategory): boolean {
  return PRESERVABLE.includes(category) && context.preserve?.[category as PreservableCategory] === true;
}

// ---------------------------------------------------------------------------
// Structured keys
// ---------------------------------------------------------------------------

const SECRET_KEY =
  /password|passwd|passphrase|passcode|secret|token|cookie|authorization|communit(?:y|ies)|credential|apikey|accesskey|privatekey|authkey|privkey|authpass|privpass|signature|sessionid/;
const COMMAND_WORDS = new Set(['command', 'commands', 'script', 'executable', 'argv', 'args', 'argument', 'arguments']);
const NETWORK_WORDS = new Set([
  'address', 'addresses', 'host', 'hosts', 'hostname', 'hostnames', 'mac', 'url', 'urls', 'uri',
  'endpoint', 'endpoints', 'ip', 'ips', 'ipv4', 'ipv6', 'server', 'servers', 'peer',
]);
const FILESYSTEM_WORDS = new Set(['path', 'paths', 'file', 'files', 'directory', 'dir', 'cwd', 'workspace', 'home', 'filename']);
const IDENTITY_WORDS = new Set(['user', 'users', 'email', 'account', 'tenant', 'owner', 'login']);

function classifyKey(key: string): RedactionCategory | undefined {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const compact = words.join('');
  const last = words.at(-1) ?? '';
  if (SECRET_KEY.test(compact) || last === 'pwd' || last === 'pass') return 'secret';
  if (COMMAND_WORDS.has(last)) return 'command';
  if (NETWORK_WORDS.has(last) || compact === 'source' || compact === 'destination') return 'network';
  if (FILESYSTEM_WORDS.has(last)) return 'filesystem';
  if (IDENTITY_WORDS.has(last) || compact.endsWith('username') || compact.endsWith('securityname'))
    return 'identity';
  return undefined;
}

// ---------------------------------------------------------------------------
// Known values
// ---------------------------------------------------------------------------

/** Well-known defaults are not secrets; replacing them literally would destroy ordinary prose. */
const UNINFORMATIVE = new Set(['public', 'private', 'localhost', '127.0.0.1', '::1', '0.0.0.0', '::']);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function knownPattern(values: readonly string[] | undefined, ignoreCase: boolean): RegExp | undefined {
  const usable = [
    ...new Set(
      (values ?? []).filter((value) => value.length >= 2 && !UNINFORMATIVE.has(value.toLowerCase())),
    ),
  ].sort((a, b) => b.length - a.length);
  if (!usable.length) return undefined;
  const alternatives = usable.map((value) => {
    const escaped = escapeRegExp(value);
    // Long values are distinctive enough to match anywhere; short ones only as whole tokens.
    return value.length >= 8 ? escaped : `(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`;
  });
  return new RegExp(alternatives.join('|'), ignoreCase ? 'gi' : 'g');
}

interface Compiled extends RedactionContext {
  secretPattern?: RegExp;
  hostPattern?: RegExp;
  identityPattern?: RegExp;
}

function compile(context: RedactionContext): Compiled {
  return {
    ...context,
    secretPattern: knownPattern(context.known?.secrets, false),
    hostPattern: knownPattern(context.known?.hosts, true),
    identityPattern: knownPattern(context.known?.identities, false),
  };
}

// ---------------------------------------------------------------------------
// Free text
// ---------------------------------------------------------------------------

const SECRET_NAME =
  '(?:password|passwd|passphrase|passcode|secret|token|cookie|authorization|communit(?:y|ies)|credentials?|api[_-]?key|access[_-]?key|private[_-]?key|(?:auth|priv)[_-]?(?:key|pass|phrase|password)|pwd|signature|session[_-]?id)';
/** A value: quoted (also JSON-escaped quotes), a list, a flat object, or a bare token. */
const VALUE = String.raw`(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|\\+"[^"\r\n]*?\\+"|\\+'[^'\r\n]*?\\+'|\[[^\]\r\n]*\]|\{[^{}\r\n]*\}|[^\s,;&]+)`;
const TOKEN = String.raw`(?:"[^"\r\n]*"|'[^'\r\n]*'|[^\s,;"']+)`;

const SECRET_ASSIGNMENT = new RegExp(
  String.raw`(?<![\w.])((?:\\*["'])?[\w.-]*?` +
    SECRET_NAME +
    String.raw`(?:[\w.-]*|[ _-](?:string|key|phrase))(?:\\*["'])?[ \t]*(?:=>|:=|=|:)[ \t]*)(` +
    VALUE +
    ')',
  'gi',
);
const XML_SECRET = new RegExp(
  `(<([\\w:.-]*${SECRET_NAME}[\\w.-]*)(?:\\s[^>]*)?>)([^<]+)(?=</)`,
  'gi',
);
const IDENTITY_ASSIGNMENT = new RegExp(
  String.raw`(?<![\w.])((?:\\*["'])?(?:[\w.-]*?user(?:[_-]?name)?|security[_-]?name|sec[_-]?name|login|account|owner|tenant)(?:\\*["'])?[ \t]*(?:=>|:=|=|:)[ \t]*)(` +
    VALUE +
    ')',
  'gi',
);

const SAFE_VALUE = /^(?:true|false|null|undefined|none|\*+|\[\]|\{\})$/i;
/** Words that ordinarily follow "password", "auth key" or "community" in a message. */
const PROSE_WORD =
  /^(?:is|was|are|were|be|been|being|not|no|nor|none|null|and|or|but|the|a|an|this|that|for|of|to|in|on|at|by|as|with|without|from|than|then|if|when|has|have|had|does|do|did|can|cannot|could|may|might|must|shall|should|will|would|isn't|wasn't|invalid|missing|wrong|incorrect|unknown|bad|empty|blank|required|optional|rejected|refused|denied|failed|failure|error|mismatch|expired|locked|disabled|enabled|set|unset|changed|updated|saved|stored|removed|deleted|reset|change|update|length|too|short|long|weak|strong|authentication|authorization|auth|priv|privacy|protocol|type|level|field|file|store|manager|policy|prompt|check|verification|validation|based|protected|provided|supplied|configured|entry|value|name|string|list|access|agent|requests?|attempts?|authenticate[sd]?|encryption|decryption)$/i;

const PLAIN_PROSE_SECRETS = [
  /(\b(?:(?:auth|priv)[ _-]?(?:key|pass(?:word|phrase)?)|password)[ \t]+(?:(?:is|was)[ \t]+)?)([a-z][a-z'_-]*[a-z])(?![\w:=-])/gi,
  /(\bcommunity(?:[ \t]+string)?[ \t]+)([a-z][\w.-]*[a-z0-9])(?=[ \t]+(?:(?:is|was)[ \t]+)?(?:rejected|refused|denied|mismatch|not[ \t]+(?:accepted|recognized|allowed)))/gi,
];

const PROTOCOL_WORD = /^(?:v1|v2c|v3|snmpv[123]c?|md5|sha[-\d]*|aes[-\d]*|3?des|noauth|nopriv)$/i;

/** Replaces a value while keeping its surrounding quotes, so structured text stays readable. */
function masked(value: string, category: RedactionCategory): string {
  const quote = /^(\\*["'])[\s\S]*?(\\*["'])$/.exec(value);
  return quote ? `${quote[1]}${marker(category)}${quote[2]}` : marker(category);
}

function isRedacted(value: string): boolean {
  return value.includes('REDACTED:') || SAFE_VALUE.test(value.replace(/^\\*["']|\\*["']$/g, ''));
}

const HOST_TLD =
  '(?:com|net|org|io|local|lan|internal|corp|home|intranet|intra|test|example|invalid|localdomain|arpa|edu|gov|mil|info|biz|dev|cloud|xyz|ar|br|cl|co|uy|mx|es|fr|de|it|nl|pt|uk|us|eu|ru|cn|jp|au|ch|se|no|fi|za)';
const FQDN = new RegExp(
  String.raw`(?<![\w.-])(?:[A-Za-z0-9_](?:[A-Za-z0-9_-]{0,62})\.)+` +
    HOST_TLD +
    String.raw`(?![\w-]|\.\w)`,
  'gi',
);
/** Enumerated runtime names that look like host values but identify nobody. */
const RUNTIME_NAMES = new Set([
  'cli-local', 'cli-remote', 'desktop-embedded', 'desktop-daemon', 'appliance', 'android', 'ios', 'localhost',
]);
const NOT_A_HOST = new Set([
  'the', 'a', 'an', 'server', 'agent', 'host', 'database', 'device', 'target', 'peer', 'failed', 'error',
  'timeout', 'timed', 'unreachable', 'not', 'is', 'was', 'unknown', 'none', 'null', 'undefined',
]);

const IPV4 =
  /(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?!\.?\d)/g;
const IPV6_CANDIDATE =
  /(?<![\w.])(?<![0-9a-f]:)(?:[0-9a-f]{0,4}:){2,7}(?:(?:\d{1,3}\.){3}\d{1,3}|[0-9a-f]{0,4})(?:%[\w-]+)?(?![0-9a-z_])(?!:[0-9a-f])/gi;

function isIpv6(candidate: string): boolean {
  const address = candidate.split('%')[0]!;
  if (!/[0-9a-f]/i.test(address)) return false;
  if (address.includes('::')) return address.indexOf('::') === address.lastIndexOf('::');
  const groups = address.split(':');
  return address.includes('.') ? groups.length === 7 : groups.length === 8;
}

const SNMP_CONTEXT = /\bsnmp[a-z]*\b|(?<!\S)-v ?(?:1|2c|3)(?!\S)/i;
const SNMP_COMMAND = new RegExp(
  String.raw`\b(snmp(?:get|getnext|walk|bulkwalk|bulkget|set|table|trap|inform|status|df|delta|netstat|usm|vacm|translate)(?:\.exe)?)((?:[ \t]+-(?:[vculaAxXeEnrtmMpP]|3[kKmM])(?:[ \t]*` +
    TOKEN +
    String.raw`)|[ \t]+-[A-Za-z][\w.]*)+)([ \t]+)([^\s'"]+)`,
  'g',
);

function redactSnmpCommand(line: string, context: Compiled, hit: (c: RedactionCategory) => void): string {
  if (!SNMP_CONTEXT.test(line)) return line;
  let output = line.replace(
    new RegExp(String.raw`((?<!\S)-(?:c|A|X|3[kKmM])[ \t]*)(` + TOKEN + ')', 'g'),
    (match, flag: string, value: string) => {
      if (isRedacted(value)) return match;
      hit('secret');
      return flag + masked(value, 'secret');
    },
  );
  // Argument vectors rendered as JSON arrays: ["-c","community"].
  output = output.replace(
    /((\\*["'])-(?:c|A|X|u)\2[ \t]*,[ \t]*)(\\*["'])((?:(?!\3).)+)\3/g,
    (match, flag: string, _open: string, quote: string, value: string) => {
      if (isRedacted(value)) return match;
      hit('secret');
      return flag + quote + marker('secret') + quote;
    },
  );
  if (!shouldPreserve(context, 'identity'))
    output = output.replace(
      new RegExp(String.raw`((?<!\S)-u[ \t]*)(` + TOKEN + ')', 'g'),
      (match, flag: string, value: string) => {
        if (isRedacted(value)) return match;
        hit('identity');
        return flag + masked(value, 'identity');
      },
    );
  if (!shouldPreserve(context, 'network'))
    output = output.replace(
      SNMP_COMMAND,
      (match, command: string, flags: string, space: string, agent: string) => {
        if (agent.includes('REDACTED:') || agent.includes('::') || /^[.\d]+$/.test(agent) || RUNTIME_NAMES.has(agent))
          return match;
        hit('network');
        return command + flags + space + marker('network');
      },
    );
  return output;
}

/** Secret-bearing syntaxes that do not use a "key = value" shape. Group 1 is kept. */
const SECRET_SYNTAX: readonly RegExp[] = [
  // Command line long options and tool-specific short options.
  new RegExp(String.raw`(--[\w-]*(?:password|passwd|passphrase|token|secret|community|api-?key|auth-?key|priv-?key|auth-?pass|priv-?pass|credential)[\w-]*(?:=|[ \t]+))(` + TOKEN + ')', 'gi'),
  new RegExp(String.raw`(\bsshpass[ \t]+-p[ \t]*)(` + TOKEN + ')', 'g'),
  /(\bcurl\b[^\r\n]*?[ \t](?:-u|--user)[ \t]+["']?[^\s"':]+:)([^\s"']+)/g,
  // net-snmp configuration.
  /(\b(?:ro|rw)community6?[ \t]+)(\S+)/gi,
  /(\b(?:trapcommunity|authcommunity[ \t]+[a-z,]+)[ \t]+)(\S+)/gi,
  /(\b(?:trap2?sink|informsink)[ \t]+\S+[ \t]+)(\S+)/gi,
  /(\bcom2sec6?[ \t]+(?:-Cn[ \t]+\S+[ \t]+)?\S+[ \t]+\S+[ \t]+)(\S+)/gi,
  // Network device configuration.
  /(\bsnmp-server[ \t]+community[ \t]+(?:[078][ \t]+)?)(\S+)/gi,
  /(\bsnmp-server[ \t]+host[ \t]+\S+(?:[ \t]+(?:vrf[ \t]+\S+|informs|traps))*(?:[ \t]+version[ \t]+(?:1|2c|3[ \t]+(?:auth|noauth|priv)))?[ \t]+)(?!version\b|vrf\b|informs\b|traps\b)(\S+)/gi,
  /(\bauth[ \t]+(?:md5|sha(?:-?\d+)?)[ \t]+)(\S+)/gi,
  /(\bpriv[ \t]+(?:des|3des|aes(?:-?\d+)?)(?:[ \t]+(?:128|192|256))?[ \t]+)(?!(?:128|192|256)\b)(\S+)/gi,
  /(\b(?:enable[ \t]+)?(?:secret|password)[ \t]+[04-9][ \t]+)(\S+)/gi,
  /(\b(?:key-string|pre-shared-key|wpa-psk)[ \t]+(?:[07][ \t]+)?)(\S+)/gi,
];

const CREATE_USER =
  /(\bcreateUser[ \t]+(?:-e[ \t]+\S+[ \t]+)?\S+[ \t]+(?:MD5|SHA(?:-?\d+)?)[ \t]+(?:-[lm][ \t]+)?)("[^"\r\n]*"|'[^'\r\n]*'|\S+)(?:([ \t]+(?:DES|AES(?:-?\d+)?)(?:[ \t]+))(?:-[lm][ \t]+)?("[^"\r\n]*"|'[^'\r\n]*'|\S+))?/gi;

function redactString(input: string, context: Compiled, counts: Counts): string {
  let value = input;
  const hit = (category: RedactionCategory) => {
    counts[category]++;
  };
  const known = (pattern: RegExp | undefined, category: RedactionCategory) => {
    if (!pattern || shouldPreserve(context, category)) return;
    value = value.replace(pattern, () => {
      hit(category);
      return marker(category);
    });
  };
  /** Replaces the second capture group, keeping the first. */
  const assigned = (pattern: RegExp, category: RedactionCategory) => {
    if (shouldPreserve(context, category)) return;
    value = value.replace(pattern, (match, prefix: string, secret: string) => {
      if (isRedacted(secret) || PROTOCOL_WORD.test(secret)) return match;
      hit(category);
      return prefix + masked(secret, category);
    });
  };

  known(context.secretPattern, 'secret');

  // Key material and headers.
  value = value.replace(/-----BEGIN [A-Z0-9 ]+-----[\s\S]*?(?:-----END [A-Z0-9 ]+-----|$)/g, () => {
    hit('secret');
    return marker('secret');
  });
  value = value.replace(
    /(\b(?:(?:proxy-)?authorization|(?:set-)?cookie|x-[\w-]*(?:token|key|auth|secret)[\w-]*)(?:\\*["'])?[ \t]*[:=][ \t]*(?:\\*["'])?)([^\r\n"'\\]+)/gi,
    (match, prefix: string, secret: string) => {
      if (isRedacted(secret)) return match;
      hit('secret');
      return prefix + marker('secret');
    },
  );
  value = value.replace(
    /\b(Bearer|Basic|Digest|ApiKey)([ \t]+)([A-Za-z0-9+/_.~=-]{6,})/gi,
    (match, scheme: string, space: string, token: string) => {
      if (/^[A-Za-z][a-z]*\.?$/.test(token)) return match;
      hit('secret');
      return scheme + space + marker('secret');
    },
  );
  value = value.replace(
    /\beyJ[\w-]+\.[\w-]+\.[\w-]*|\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_\w{20,}|xox[abprs]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{16,}|glpat-[\w-]{16,}|AGE-SECRET-KEY-1[0-9A-Za-z]{16,}|mib_sa_[\w-]{16,})/g,
    () => {
      hit('secret');
      return marker('secret');
    },
  );

  // URLs of any scheme: credentials, webhook paths, then the host.
  value = value.replace(
    /\b([a-z][a-z0-9+.-]*:\/\/)(?!\[REDACTED:)([^\s"'<>/?#]*@|[^\s"'<>/:@]+:(?!\d+(?:[/?#]|$))[^\s"'<>@]*@)/gi,
    (_match, scheme: string) => {
      hit('secret');
      return `${scheme}${marker('secret')}@`;
    },
  );
  value = value.replace(
    /(\/(?:services|webhooks?|hooks)\/|\/bot(?=\d+:))([^\s"'?#]+)/gi,
    (match, prefix: string, secret: string) => {
      if (isRedacted(secret)) return match;
      hit('secret');
      return prefix + marker('secret');
    },
  );
  assigned(/([?&](?:auth|key|sig|apikey|api_key|code|jwt|sas|access)=)([^&#\s"']+)/gi, 'secret');

  value = value
    .split('\n')
    .map((line) => redactSnmpCommand(line, context, hit))
    .join('\n');
  for (const pattern of SECRET_SYNTAX) assigned(pattern, 'secret');
  // A passphrase may contain spaces and has no end marker, so the rest of the line goes.
  assigned(
    /(?<![\w.])((?:\\*["'])?[\w.-]*?passphrase(?:\\*["'])?[ \t]*[=:][ \t]*)(?!null\b|true\b|false\b)([^\s"'\\[{][^\r\n]*)/gi,
    'secret',
  );
  // "community rejected: x", "wrong community (x)"
  assigned(
    /(\bcommunity(?:[ -]string)?(?:[ \t]+(?:rejected|refused|denied|mismatch|invalid|incorrect|unknown|failed))?[ \t]*[:(][ \t]*["']?)([^\s"'(),;:]+)/gi,
    'secret',
  );
  value = value.replace(
    CREATE_USER,
    (_match, head: string, auth: string, middle: string | undefined, priv: string | undefined) => {
      hit('secret');
      return head + masked(auth, 'secret') + (middle && priv ? middle + masked(priv, 'secret') : '');
    },
  );
  assigned(SECRET_ASSIGNMENT, 'secret');
  value = value.replace(XML_SECRET, (match, open: string, _name: string, secret: string) => {
    if (isRedacted(secret)) return match;
    hit('secret');
    return open + marker('secret');
  });
  // Prose such as "community 'x'" or "password Hunter2": quoted, or visibly not an ordinary word.
  value = value.replace(
    /\b((?:community(?:[ \t]+string)?|password|passphrase|token|secret|(?:auth|priv)[ _-]?(?:key|pass(?:word|phrase)?))[ \t]+(?:(?:is|was)[ \t]+)?)("[^"\r\n]+"|'[^'\r\n]+'|[^\s,;:"']+)/gi,
    (match, prefix: string, secret: string) => {
      const quoted = /^["']/.test(secret);
      const bare = secret.replace(/[.)\]]+$/, '');
      if (isRedacted(secret) || PROTOCOL_WORD.test(bare)) return match;
      if (!quoted && !/[\d!@#$%^&*+=?~]|[a-z][A-Z]/.test(bare)) return match;
      hit('secret');
      return prefix + masked(secret, 'secret');
    },
  );

  // A plain word after a key or password, or before "rejected" after a community, is one too.
  for (const pattern of PLAIN_PROSE_SECRETS)
    value = value.replace(pattern, (match, prefix: string, secret: string) => {
      if (isRedacted(secret) || PROTOCOL_WORD.test(secret) || PROSE_WORD.test(secret)) return match;
      hit('secret');
      return prefix + masked(secret, 'secret');
    });

  // Identities.
  known(context.identityPattern, 'identity');
  if (!shouldPreserve(context, 'identity')) {
    assigned(IDENTITY_ASSIGNMENT, 'identity');
    assigned(
      /(\b(?:(?:Failed|Accepted) [\w/-]+ for (?:invalid user )?|[Ii]nvalid user |for user )["']?)([^\s"':,]+)/g,
      'identity',
    );
    value = value.replace(/\b[\w.%+-]+@(?=[\w-]*[A-Za-z])[\w-]+(?:\.[\w-]+)*/g, (match) => {
      hit('identity');
      return match.startsWith('REDACTED') ? match : marker('identity');
    });
  }

  // Filesystem: only the account-identifying prefix, so the rest of the path stays useful.
  if (!shouldPreserve(context, 'filesystem'))
    value = value.replace(
      /(?:\/(?:var\/)?home\/|\/Users\/|[A-Za-z]:(?:\\+|\/)Users(?:\\+|\/))[^\s/\\`"':]+/g,
      () => {
        hit('filesystem');
        return marker('filesystem');
      },
    );

  if (!shouldPreserve(context, 'network')) {
    known(context.hostPattern, 'network');
    const network = (pattern: RegExp) => {
      value = value.replace(pattern, () => {
        hit('network');
        return marker('network');
      });
    };
    /** Replaces the host that follows a recognisable prefix. */
    const hostAfter = (pattern: RegExp) => {
      value = value.replace(pattern, (match, prefix: string, host: string) => {
        const bare = host.replace(/[.:]+$/, '').toLowerCase();
        if (NOT_A_HOST.has(bare) || RUNTIME_NAMES.has(bare)) return match;
        hit('network');
        return prefix + marker('network') + host.slice(bare.length);
      });
    };
    hostAfter(/\b((?!file:)[a-z][a-z0-9+.-]*:\/\/(?:\[REDACTED:secret\]@)?)(\[[^\]\s]*\]|[^\s"'<>/?#:[\]]+)/gi);
    network(IPV4);
    value = value.replace(IPV6_CANDIDATE, (match) => {
      if (!isIpv6(match)) return match;
      hit('network');
      return marker('network');
    });
    network(/(?<![0-9a-f:-])(?:[0-9a-f]{1,2}:){5}[0-9a-f]{1,2}(?![0-9a-f:-])/gi);
    network(/(?<![0-9a-f-])(?:[0-9a-f]{2}-){5}[0-9a-f]{2}(?![0-9a-f-])/gi);
    network(/\b[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}\b/gi);
    value = value.replace(/(Hex-STRING: *)(?:[0-9A-F]{2} ){5}[0-9A-F]{2}(?! ?[0-9A-F])/g, (_match, prefix: string) => {
      hit('network');
      return prefix + marker('network');
    });
    network(FQDN);
    hostAfter(/(\b(?:ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|[Nn]o [Rr]esponse from|[Uu]nknown host|[Cc]ould not resolve (?:host(?:name)?:?)|[Cc]onnect(?:ing|ed)? to(?: host)?)[ \t]*:?[ \t]+["']?)([A-Za-z][\w.-]*)/g);
    hostAfter(/(\b(?:host|hostname|server|agent|target|peer)[ \t]*[=:][ \t]*(?:\\*["'])?)([A-Za-z][\w.-]*)(?![\w.[-])/gi);
    hostAfter(/(\b(?:udp|tcp)6?:(?!\/)\[?)([A-Za-z][\w.-]*)(?=\]?:\d)/g);
    hostAfter(/(\bfrom[ \t]+)([A-Za-z][\w.-]*)(?=[ \t]+port[ \t]+\d)/g);
    hostAfter(/(^|[\s(["'=])([A-Za-z][\w-]*)(?=:(?:161|162|22)\b)/g);
  }
  return value;
}

// ---------------------------------------------------------------------------
// Structured walk
// ---------------------------------------------------------------------------

function walk(
  value: unknown,
  inherited: RedactionCategory | undefined,
  context: Compiled,
  counts: Counts,
): unknown {
  if (value === null || value === undefined || typeof value === 'boolean') return value;
  if (inherited === 'secret') {
    counts.secret++;
    return marker('secret');
  }
  if (Array.isArray(value)) return value.map((item) => walk(item, inherited, context, counts));
  if (typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => {
        let category = context.classifyKeys === false ? undefined : classifyKey(key);
        if (category && shouldPreserve(context, category)) category = undefined;
        return [
          redactString(key, context, counts),
          walk(child, category === 'secret' ? category : (inherited ?? category), context, counts),
        ];
      }),
    );
  }
  if (inherited) {
    counts[inherited]++;
    return marker(inherited);
  }
  if (typeof value === 'string') return redactString(value, context, counts);
  if (context.known?.secrets?.includes(String(value))) {
    counts.secret++;
    return marker('secret');
  }
  return value;
}

export function redactDiagnostics<T>(value: T, context: RedactionContext = {}): RedactionResult<T> {
  const counts = emptyRedactionCounts();
  return { value: walk(value, undefined, compile(context), counts) as T, counts };
}

export function scanForCanaries(serialized: string, canaries: readonly string[]): string[] {
  return canaries.filter((canary) => canary.length > 0 && serialized.includes(canary));
}

export function assertNoCanaries(serialized: string, canaries: readonly string[]): void {
  const leaked = scanForCanaries(serialized, canaries);
  // Never echo the value: this message reaches the UI and the logs.
  if (leaked.length) throw new Error(`Diagnostic redaction canary survived (${leaked.length}).`);
}

/** Final fail-closed check of exported text against the values stored on this installation. */
export function assertNoKnownValues(serialized: string, context: RedactionContext): void {
  const compiled = compile(context);
  const text = serialized.replace(/\[REDACTED:[a-z]+\]/g, ' ');
  const survivors = [
    compiled.secretPattern,
    shouldPreserve(context, 'network') ? undefined : compiled.hostPattern,
    shouldPreserve(context, 'identity') ? undefined : compiled.identityPattern,
  ].filter((pattern) => pattern && text.search(pattern) !== -1);
  if (survivors.length)
    throw new Error('Diagnostic redaction failed: a stored sensitive value survived. Nothing was exported.');
}
