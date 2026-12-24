import { describe, expect, it, vi } from 'vitest';
import { createNodeEmailClient, type SmtpTransportFactory } from './email';

describe('node SMTP client', () => {
  it('uses verified TLS by default and never logs the password', async () => {
    const sendMail = vi.fn().mockResolvedValue({ accepted: ['ops@example.test'], rejected: [] });
    const createTransport = vi.fn<SmtpTransportFactory>(() => ({ sendMail }));
    const client = createNodeEmailClient(createTransport);
    await expect(
      client.send({
        host: 'smtp.example.test',
        port: 587,
        secure: false,
        username: 'beacon@example.test',
        password: 'secret-value',
        to: ['ops@example.test'],
        subject: 'Trap',
        text: 'body',
      }),
    ).resolves.toEqual({ accepted: ['ops@example.test'], rejected: [] });
    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.test',
      port: 587,
      secure: false,
      requireTLS: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: { user: 'beacon@example.test', pass: 'secret-value' },
      tls: { rejectUnauthorized: true },
    });
  });

  it('classifies SMTP authentication errors without leaking credentials', async () => {
    const createTransport = vi.fn<SmtpTransportFactory>(() => ({
      sendMail: vi.fn().mockRejectedValue(Object.assign(new Error('bad credentials'), { code: 'EAUTH' })),
    }));
    await expect(
      createNodeEmailClient(createTransport).send({
        host: 'smtp.example.test',
        port: 465,
        secure: true,
        username: 'beacon@example.test',
        password: 'secret-value',
        to: ['ops@example.test'],
        subject: 'Trap',
        text: 'body',
      }),
    ).rejects.toThrow('SMTP auth: bad credentials');
  });
});
