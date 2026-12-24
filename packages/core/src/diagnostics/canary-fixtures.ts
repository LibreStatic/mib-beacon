export const DIAGNOSTIC_CANARIES = [
  'super-secret-community',
  'auth-password-value',
  'Bearer diagnostic-token',
  '192.0.2.77',
  '2001:db8::77',
  'aa:bb:cc:dd:ee:ff',
  '/home/alice/private-mib.txt',
  'alice@example.test',
  'rm -rf /',
] as const;

export const CANARY_DIAGNOSTIC_INPUT = {
  settings: {
    community: 'super-secret-community',
    password: 'auth-password-value',
    authorization: 'Bearer diagnostic-token',
  },
  network: {
    sourceAddress: '192.0.2.77',
    ipv6: '2001:db8::77',
    mac: 'aa:bb:cc:dd:ee:ff',
    url: 'https://user:pass@example.test/api?token=secret',
  },
  filesystem: { path: '/home/alice/private-mib.txt' },
  identity: { username: 'alice', email: 'alice@example.test' },
  command: { command: 'rm -rf /' },
  safe: { version: '0.6.0', count: 3 },
} as const;
