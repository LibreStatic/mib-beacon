import nodemailer from 'nodemailer';
import type { EmailClient, EmailRequest, EmailResult } from '../types';

export type SmtpTransportFactory = (options: {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
  tls: { rejectUnauthorized: true; ca?: string };
}) => { sendMail(message: { from: string; to: string[]; subject: string; text: string }): Promise<{ accepted?: unknown[]; rejected?: unknown[] }> };

function classifyError(error: unknown): Error {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  const phase = code === 'EAUTH' ? 'auth' : code === 'ETLS' ? 'tls' : code === 'ETIMEDOUT' || code === 'ESOCKET' ? 'connect' : 'unknown';
  return new Error(`SMTP ${phase}: ${error instanceof Error ? error.message : String(error)}`);
}

export function createNodeEmailClient(
  createTransport: SmtpTransportFactory = nodemailer.createTransport as SmtpTransportFactory,
): EmailClient {
  return {
    async send(request: EmailRequest): Promise<EmailResult> {
      if (!request.host || !request.username || !request.password || request.to.length === 0) {
        throw new Error('SMTP unknown: incomplete delivery profile');
      }
      try {
        const transport = createTransport({
          host: request.host,
          port: request.port,
          secure: request.secure,
          auth: { user: request.username, pass: request.password },
          tls: { rejectUnauthorized: true, ...(request.ca ? { ca: request.ca } : {}) },
        });
        const result = await transport.sendMail({
          from: request.username,
          to: request.to,
          subject: request.subject,
          text: request.text,
        });
        return {
          accepted: (result.accepted ?? []).map(String),
          rejected: (result.rejected ?? []).map(String),
        };
      } catch (error) {
        throw classifyError(error);
      }
    },
  };
}
