/** A local OpenID provider for tests: discovery, JWKS, and a token endpoint. Not exported. */
import {
  createHash,
  createSign,
  generateKeyPairSync,
  randomUUID,
  type KeyObject,
} from 'node:crypto';

export interface FakeIssuerOptions {
  issuer?: string;
  clientId?: string;
}

interface Key {
  kid: string;
  privateKey: KeyObject;
  publicKey: KeyObject;
}

const newKey = (): Key => ({
  kid: randomUUID(),
  ...generateKeyPairSync('rsa', { modulusLength: 2048 }),
});
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

export function createFakeIssuer(options: FakeIssuerOptions = {}) {
  const issuer = options.issuer ?? 'https://issuer.test';
  const clientId = options.clientId ?? 'mib-beacon';
  let key = newKey();
  const codes = new Map<string, { nonce: string; challenge: string; claims: object }>();
  const state = {
    /** Applied to the next ID tokens, to forge invalid ones. */
    overrides: {} as Record<string, unknown>,
    /** Sign with a key that is not published. */
    forgeSignature: false,
    down: false,
    lastSecret: null as string | null,
  };

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });

  const sign = (claims: object) => {
    const signer = state.forgeSignature ? newKey() : key;
    const input = `${encode({ alg: 'RS256', kid: key.kid, typ: 'JWT' })}.${encode(claims)}`;
    const signature = createSign('RSA-SHA256').update(input).sign(signer.privateKey);
    return `${input}.${signature.toString('base64url')}`;
  };

  return {
    issuer,
    clientId,
    state,
    rotateKey() {
      key = newKey();
    },
    /** Plays the user approving the request; returns the callback query. */
    authorize(authorizationUrl: string, claims: { sub: string } & Record<string, unknown>) {
      const url = new URL(authorizationUrl);
      const code = randomUUID();
      codes.set(code, {
        nonce: url.searchParams.get('nonce')!,
        challenge: url.searchParams.get('code_challenge')!,
        claims,
      });
      return new URLSearchParams({ code, state: url.searchParams.get('state')!, iss: issuer });
    },
    fetch: async (input: string, init: { body?: unknown } = {}) => {
      if (state.down) throw new TypeError('issuer unreachable');
      const url = new URL(input);
      if (url.origin !== new URL(issuer).origin) return json({}, 404);
      if (url.pathname === '/.well-known/openid-configuration')
        return json({
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          jwks_uri: `${issuer}/jwks`,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
          code_challenge_methods_supported: ['S256'],
          authorization_response_iss_parameter_supported: true,
        });
      if (url.pathname === '/jwks')
        return json({
          keys: [
            { ...key.publicKey.export({ format: 'jwk' }), kid: key.kid, alg: 'RS256', use: 'sig' },
          ],
        });
      if (url.pathname === '/token') {
        const body = new URLSearchParams(String(init.body));
        state.lastSecret = body.get('client_secret');
        const grant = codes.get(body.get('code') ?? '');
        codes.delete(body.get('code') ?? '');
        const verifier = createHash('sha256')
          .update(body.get('code_verifier') ?? '')
          .digest('base64url');
        if (!grant || grant.challenge !== verifier) return json({ error: 'invalid_grant' }, 400);
        const now = Math.floor(Date.now() / 1_000);
        return json({
          access_token: randomUUID(),
          token_type: 'bearer',
          id_token: sign({
            iss: issuer,
            aud: clientId,
            nonce: grant.nonce,
            iat: now,
            exp: now + 300,
            ...grant.claims,
            ...state.overrides,
          }),
        });
      }
      return json({}, 404);
    },
  };
}
