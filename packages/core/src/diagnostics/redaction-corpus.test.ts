import { describe, expect, it } from 'vitest';
import { redactDiagnostics } from './redaction';

/**
 * Hostile corpus: each input carries secrets or identifiers in a format that
 * SNMP, HTTP, SSH or device logs really use. Every entry in "leak" must vanish
 * and every entry in "keep" (diagnostic value) must survive.
 */
const CORPUS: [name: string, input: string, leak: string[], keep?: string[]][] = [
  // SNMP command lines
  ['snmpwalk v3 flags', 'Fails with: snmpwalk -v3 -u admin -A AuthPass99 -X PrivPass99 core-sw1.corp.local', ['AuthPass99', 'PrivPass99', 'admin', 'core-sw1'], ['snmpwalk', '-v3']],
  ['snmpget v2c community', 'snmpget -v 2c -c S3cr3t 10.1.2.3 1.3.6.1.2.1.1.3.0', ['S3cr3t', '10.1.2.3'], ['1.3.6.1.2.1.1.3.0', 'snmpget']],
  ['attached community', 'snmpwalk -v2c -cS3cr3t core-sw1 system', ['S3cr3t', 'core-sw1'], ['system']],
  ['quoted passphrases', "snmpbulkwalk -v3 -l authPriv -a SHA -A 'correct horse battery' -x AES -X \"staple two words\" udp:edge-rtr:161", ['correct horse battery', 'staple two words', 'edge-rtr'], ['authPriv', 'SHA', 'AES']],
  ['localized keys', 'snmpget -v3 -3k 0xdeadbeefcafef00d -3K 0xfeedfacefeedface host7:161 sysUpTime.0', ['deadbeefcafef00d', 'feedfacefeedface', 'host7'], ['sysUpTime.0']],
  ['argv array', 'spawn snmpwalk ["-v","2c","-c","S3cr3t","-u","netops"]', ['S3cr3t', 'netops']],
  // net-snmp and device configuration
  ['rocommunity', 'rocommunity S3cr3t 10.0.0.0/8', ['S3cr3t', '10.0.0.0'], ['rocommunity']],
  ['rwcommunity6', 'rwcommunity6 hunterTwo default', ['hunterTwo']],
  ['com2sec', 'com2sec readonly default n0tPublic', ['n0tPublic'], ['com2sec']],
  ['createUser', 'createUser admin SHA "AuthPass99" AES PrivPass99', ['AuthPass99', 'PrivPass99'], ['createUser', 'SHA', 'AES']],
  ['createUser SHA-512', 'createUser -e 0x8000000001020304 bob SHA-512 authsecretvalue AES-256 privsecretvalue', ['authsecretvalue', 'privsecretvalue']],
  ['trapsink', 'trap2sink nms.corp.local trapSecret1', ['trapSecret1', 'nms.corp.local'], ['trap2sink']],
  ['cisco community', 'snmp-server community S3cr3t RO 10', ['S3cr3t'], ['RO']],
  ['cisco host', 'snmp-server host 10.0.0.5 version 2c S3cr3t', ['S3cr3t', '10.0.0.5'], ['version 2c']],
  ['cisco user', 'snmp-server user ops NETGRP v3 auth sha AuthPass99 priv aes 128 PrivPass99', ['AuthPass99', 'PrivPass99'], ['aes 128']],
  ['cisco enable', 'enable secret 5 $1$abcd$efghijklmnop', ['$1$abcd', 'efghijklmnop']],
  ['cisco password 7', 'username noc password 7 0822455D0A16', ['0822455D0A16']],
  // Key/value shapes
  ['quoted JSON', '{"community":"S3cr3t","version":"2c"}', ['S3cr3t'], ['"version":"2c"']],
  ['spaced JSON', '{ "password" : "pa\\"ss word", "retries": 3 }', ['ss word'], ['"retries": 3']],
  ['escaped JSON', 'body={\\"authKey\\":\\"AuthPass99\\",\\"privKey\\":\\"PrivPass99\\"}', ['AuthPass99', 'PrivPass99']],
  ['JSON list', '{"communities":["S3cr3t","0ther"]}', ['S3cr3t', '0ther']],
  ['camelCase suffix', 'authPassword=AuthPass99 privPassword=PrivPass99', ['AuthPass99', 'PrivPass99']],
  ['underscore suffix', 'access_token=TOK123abc refresh_token: REF456def api_key=KEY789 client_secret=shh12345', ['TOK123abc', 'REF456def', 'KEY789', 'shh12345']],
  ['passphrase', 'passphrase: open-sesame', ['open-sesame']],
  ['env vars', 'SNMP_COMMUNITY=S3cr3t MIBBEACON_AUTH_PASSWORD=AuthPass99', ['S3cr3t', 'AuthPass99']],
  ['YAML', 'auth:\n  community: S3cr3t\n  priv_password: "PrivPass99"', ['S3cr3t', 'PrivPass99'], ['auth:']],
  ['XML', '<password>AuthPass99</password><name>x</name>', ['AuthPass99'], ['<name>x</name>']],
  ['community string', 'Community string: S3cr3t rejected by agent', ['S3cr3t'], ['rejected by agent']],
  ['prose quoted', "auth failed for community 'S3cr3t'", ['S3cr3t'], ['auth failed']],
  ['prose bare', 'retrying with community S3cr3t and password Hunter2!', ['S3cr3t', 'Hunter2'], ['retrying']],
  ['long flags', 'mib-beacon --community S3cr3t --auth-password=AuthPass99 --token abc123def', ['S3cr3t', 'AuthPass99', 'abc123def']],
  ['sshpass', 'sshpass -p Hunter2 ssh ops@jump01', ['Hunter2', 'jump01', 'ops@']],
  // HTTP
  ['bearer', 'Authorization: Bearer abc.DEF-123_xyz', ['abc.DEF-123_xyz'], ['Authorization']],
  ['basic in curl', "curl -H 'Authorization: Basic YWRtaW46aHVudGVyMg==' https://nms.corp.local/api", ['YWRtaW46aHVudGVyMg', 'nms.corp.local'], ['/api']],
  ['custom header', 'X-Api-Key: 9f8e7d6c5b4a', ['9f8e7d6c5b4a']],
  ['cookie', 'Set-Cookie: session=abcdef123456; Path=/; HttpOnly', ['abcdef123456']],
  ['curl -u', 'curl -u admin:Hunter2 https://api.example.com/v1', ['Hunter2', 'api.example.com'], ['/v1']],
  ['URL token query', 'GET https://nms.corp.local/api?access_token=TOK123&page=2 -> 401', ['TOK123', 'nms.corp.local'], ['page=2', '401']],
  ['URL key query', 'https://maps.corp.local/x?key=AbCd1234&sig=zz99', ['AbCd1234', 'zz99']],
  ['URL userinfo https', 'fetch https://admin:Hunter2@10.0.0.9:8443/mibs failed', ['Hunter2', '10.0.0.9'], ['/mibs', '8443']],
  ['URL userinfo sftp', 'sftp://deploy:Hunter2@fileserver/pub/IF-MIB', ['Hunter2', 'fileserver'], ['/pub/IF-MIB']],
  ['URL password with slash', 'ftp://bob:pa/ss@mirror.local/x', ['pa/ss', 'mirror.local']],
  ['URL password with at', 'https://bob:p@ssw0rd@repo.corp/x', ['ssw0rd', 'repo.corp']],
  ['webhook', 'POST https://hooks.slack.com/services/T000/B000/XXXXsecretXXXX', ['XXXXsecretXXXX']],
  ['JWT', 'got eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl back', ['eyJhbGciOiJIUzI1NiJ9', 'c2lnbmF0dXJl']],
  ['vendor token', 'remote rejected ghp_0123456789abcdefghij0123', ['ghp_0123456789abcdefghij0123']],
  // Key material
  ['PEM', 'key:\n-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----\ndone', ['b3BlbnNzaC1rZXktdjEAAAAA', 'BEGIN OPENSSH'], ['done']],
  ['truncated PEM', '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA', ['MIIEowIBAAKCAQEA']],
  // SSH and auth logs
  ['sshd failed', 'Failed password for root from bastion.corp.local port 52144 ssh2', ['root', 'bastion'], ['port 52144']],
  ['sshd invalid', 'Invalid user oracle from 203.0.113.9', ['oracle', '203.0.113.9']],
  ['ssh connect', 'ssh: connect to host buildbox port 22: Connection refused', ['buildbox'], ['Connection refused']],
  ['ssh user@host', 'ssh netadmin@core-sw1 exited 255', ['netadmin', 'core-sw1'], ['exited 255']],
  ['username kv', 'username=netops securityName: monitor7', ['netops', 'monitor7']],
  // Network identifiers
  ['ipv4 with port', 'No Response from 192.168.10.20:161', ['192.168.10.20'], ['No Response', '161']],
  ['ipv6 loopback', 'bind ::1 failed', ['::1'], ['failed']],
  ['ipv6 compressed', 'peer fe80::1%eth0 and 2001:db8:0:1::abcd:77 timed out', ['fe80::1', '2001:db8', 'abcd:77'], ['timed out']],
  ['ipv6 full', 'addr:2001:0db8:0000:0000:0000:ff00:0042:8329', ['ff00:0042', '2001:0db8']],
  ['ipv6 bracketed', 'udp6:[2001:db8::5]:161', ['2001:db8::5'], ['161']],
  ['ipv4 mapped', '::ffff:10.1.1.1 connected', ['10.1.1.1', 'ffff']],
  ['mac colon', 'ifPhysAddress = aa:bb:cc:dd:ee:ff', ['aa:bb:cc'], ['ifPhysAddress']],
  ['mac hyphen', 'MAC AA-BB-CC-DD-EE-FF flapping', ['AA-BB-CC'], ['flapping']],
  ['mac cisco', 'learned 0011.22aa.33bb on Gi0/1', ['0011.22aa.33bb'], ['Gi0/1']],
  ['mac net-snmp short', 'STRING: 0:1a:2b:3c:4d:5e', ['0:1a:2b:3c']],
  ['mac hex string', 'Hex-STRING: 00 1A 2B 3C 4D 5E ', ['00 1A 2B'], ['Hex-STRING']],
  ['fqdn', 'getaddrinfo failed for nms01.ad.corp while loading', ['nms01'], ['getaddrinfo failed']],
  ['single label errors', 'Error: getaddrinfo ENOTFOUND core-sw1; connect ECONNREFUSED printsrv:161', ['core-sw1', 'printsrv'], ['ENOTFOUND', 'ECONNREFUSED']],
  ['host kv', 'host=core-sw2 port=161', ['core-sw2'], ['port=161']],
  // Filesystem and identity
  ['linux home', 'ENOENT /home/alice/mibs/ACME-MIB.txt', ['alice'], ['ENOENT', 'ACME-MIB.txt']],
  ['windows path JSON', 'open C:\\\\Users\\\\bob\\\\mibs\\\\a.mib', ['bob'], ['a.mib']],
  ['email', 'contact alice@example.test', ['alice@']],
];

/** Useful diagnostic text that must come through untouched. */
const UNTOUCHED = [
  'snmpTimeout after 5000ms for OID 1.3.6.1.2.1.2.2.1.8.3',
  'IF-MIB::ifOperStatus.3 = INTEGER: up(1)',
  'Loaded 214 modules in 1.8s (engine 0.6.0, net-snmp 3.26.3)',
  'SQLITE_CONSTRAINT: UNIQUE constraint failed: agents.name',
  'MIB reload failed: index.ts:42 Cannot read properties of undefined',
  'at 12:30:45 resolver scheduler skipped 3 sources',
  'java.net.SocketException and std::vector are not addresses',
  'snmp v2c request-id 1234 errorStatus noSuchName errorIndex 1',
  'curl -X POST returned 500; tar -c archive',
  'authProtocol SHA privProtocol AES level authPriv',
  'community mismatch and password required',
];

describe('diagnostic redaction corpus', () => {
  it.each(CORPUS)('%s', (_name, input, leak, keep = []) => {
    const output = redactDiagnostics(input).value;
    expect(leak.filter((value) => output.includes(value)), output).toEqual([]);
    expect(keep.filter((value) => !output.includes(value)), output).toEqual([]);
  });

  it.each(UNTOUCHED)('keeps %s', (input) => {
    expect(redactDiagnostics(input).value).toBe(input);
  });

  it('propagates the key category to arrays, objects and numbers', () => {
    const { value } = redactDiagnostics({
      communities: ['S3cr3t'],
      authKey: { raw: [1, 2, 3] },
      token: 123456,
      hosts: [{ name: 'core' }],
      hasCommunity: true,
      retries: 3,
    });
    expect(value).toEqual({
      communities: '[REDACTED:secret]',
      authKey: '[REDACTED:secret]',
      token: '[REDACTED:secret]',
      hosts: [{ name: '[REDACTED:network]' }],
      hasCommunity: true,
      retries: 3,
    });
  });

  it('redacts stored values in shapes no pattern knows about', () => {
    const { value } = redactDiagnostics(
      'agent said zebra42 then monkeywrench and Core-SW9; publicKey stays public',
      {
        known: { secrets: ['zebra42', 'monkeywrench', 'public'], hosts: ['core-sw9'] },
      },
    );
    expect(value).toBe(
      'agent said [REDACTED:secret] then [REDACTED:secret] and [REDACTED:network]; publicKey stays public',
    );
  });

  it('never preserves secrets or commands, whatever the caller asks', () => {
    const { value } = redactDiagnostics(
      { message: 'community=S3cr3t', command: 'rm -rf /', password: 'x1' },
      { preserve: { secret: true, command: true } as never },
    );
    expect(value).toEqual({
      message: 'community=[REDACTED:secret]',
      command: '[REDACTED:command]',
      password: '[REDACTED:secret]',
    });
  });

  it('keeps identifiers only for the categories the user opted into', () => {
    const input = 'snmpget -v2c -c S3cr3t core-sw1.corp.local from /home/alice/x';
    const output = redactDiagnostics(input, {
      preserve: { network: true, filesystem: true },
    }).value;
    expect(output).toContain('core-sw1.corp.local');
    expect(output).toContain('/home/alice/x');
    expect(output).not.toContain('S3cr3t');
  });
});
