/** The outbound clients of an appliance, all behind one destination guard. */
import { isIP } from 'node:net';
import { createFetchHttpClient } from '../fetch-http';
import type {
  EmailClient,
  HttpClient,
  SshFileClient,
  SecretStore,
  TcpSocketFactory,
} from '../types';
import type { DestinationGuard } from './destinations';
import { createNodeEmailClient, type SmtpTransportFactory } from './email';
import { createGuardedFetch } from './guarded-fetch';
import { classify } from './http';
import { createNodeSshFileClient } from './ssh';
import { createNodeTcpFactory } from './tcp';

export function createGuardedClients(
  guard: DestinationGuard,
  secrets: SecretStore,
  smtp?: SmtpTransportFactory,
): { http: HttpClient; tcp: TcpSocketFactory; ssh: SshFileClient; email: EmailClient } {
  const resolveHost = async (host: string) => (await guard.resolve(host))[0]!;
  return {
    http: {
      async fetch(req) {
        const client = createFetchHttpClient({
          assertPublicHost: async (url) =>
            void (await guard.resolve(url.hostname, { publicOnly: true })),
          fetch: (input, init) =>
            createGuardedFetch(guard, {
              publicOnly: req.denyPrivateAddresses?.(new URL(String(input))) ?? false,
            })(input, init),
        });
        try {
          return await client.fetch(req);
        } catch (error) {
          throw classify(error, req.signal);
        }
      },
    },
    tcp: createNodeTcpFactory(async (host) => {
      if (isIP(host)) await guard.resolve(host);
      return guard.lookupFor();
    }),
    ssh: createNodeSshFileClient({ secrets, resolveHost }),
    email: createNodeEmailClient(smtp, resolveHost),
  };
}
