import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import nodemailer from 'nodemailer';
import type { EmailClient, EmailRequest, EmailResult, SmtpDeliveryError } from '../types';

export type SmtpTransportFactory = (options: {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
  requireTLS: boolean;
  connectionTimeout: number;
  greetingTimeout: number;
  socketTimeout: number;
  tls: { rejectUnauthorized: true; ca?: string; servername?: string };
}) => {
  sendMail(message: {
    from: string;
    to: string[];
    subject: string;
    text: string | Readable;
  }): Promise<{ accepted?: unknown[]; rejected?: unknown[] }>;
};

/** Where a delivery stopped, and whether the server may have accepted the message. */
function classifyError(error: unknown, bodyStarted: boolean): SmtpDeliveryError {
  const detail = (error ?? {}) as { code?: unknown; responseCode?: unknown };
  const code = typeof detail.code === 'string' ? detail.code : '';
  const status = typeof detail.responseCode === 'number' ? detail.responseCode : undefined;
  const phase: SmtpDeliveryError['phase'] =
    code === 'EAUTH'
      ? 'auth'
      : code === 'ETLS'
        ? 'tls'
        : code === 'EENVELOPE' || code === 'EMESSAGE'
          ? 'rejected'
          : !bodyStarted
            ? 'connect'
            : 'data';
  // Once the body is on the wire, only an explicit SMTP status proves refusal.
  const notAccepted = !bodyStarted || status !== undefined;
  const permanent = status !== undefined ? status >= 500 : phase === 'auth';
  const message = `SMTP ${phase}: ${error instanceof Error ? error.message : String(error)}`;
  return Object.assign(new Error(message), {
    phase,
    notAccepted,
    retryable: notAccepted && !permanent,
  });
}

export function createNodeEmailClient(
  createTransport: SmtpTransportFactory = nodemailer.createTransport as unknown as SmtpTransportFactory,
  /** Checks a destination and returns the address to connect to. */
  resolveHost?: (host: string) => Promise<string>,
): EmailClient {
  return {
    async send(request: EmailRequest): Promise<EmailResult> {
      if (!request.host || !request.username || !request.password || request.to.length === 0) {
        throw Object.assign(new Error('SMTP configuration: incomplete delivery profile'), {
          phase: 'configuration',
          notAccepted: true,
          retryable: false,
        });
      }
      // The body is only read after the server answers DATA, which tells us
      // whether a later failure could have followed an accepted message.
      let bodyStarted = false;
      const body = new Readable({
        read() {
          bodyStarted = true;
          this.push(request.text);
          this.push(null);
        },
      });
      try {
        const address = resolveHost ? await resolveHost(request.host) : request.host;
        // The certificate is still checked against the name, not the address.
        const servername =
          address !== request.host && !isIP(request.host) ? { servername: request.host } : {};
        const transport = createTransport({
          host: address,
          port: request.port,
          secure: request.secure,
          // Without implicit TLS, never authenticate unless STARTTLS succeeded.
          requireTLS: !request.secure,
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
          auth: { user: request.username, pass: request.password },
          tls: {
            rejectUnauthorized: true,
            ...(request.ca ? { ca: request.ca } : {}),
            ...servername,
          },
        });
        const result = await transport.sendMail({
          from: request.username,
          to: request.to,
          subject: request.subject,
          text: body,
        });
        return {
          accepted: (result.accepted ?? []).map(String),
          rejected: (result.rejected ?? []).map(String),
        };
      } catch (error) {
        throw classifyError(error, bodyStarted);
      }
    },
  };
}
