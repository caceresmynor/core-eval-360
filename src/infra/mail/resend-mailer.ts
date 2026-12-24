import type { IMailer, MagicLinkMailPayload, MailDispatchResult } from '../../domain/ports/mailer';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export interface ResendMailerOptions {
  readonly apiKey: string;
  readonly from: string;
  readonly fetchFn?: typeof fetch;
}

/**
 * Production mailer adapter using Resend HTTP API via Web Standard `fetch`.
 * 100% portable between Cloudflare Workers and Node.js 22 (and swappable for AWS SES).
 */
export class ResendMailer implements IMailer {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly fetchFn: typeof fetch;

  constructor(options: ResendMailerOptions) {
    this.apiKey = options.apiKey;
    this.from = options.from;
    this.fetchFn = options.fetchFn ?? fetch;
  }

  async sendMagicLink(payload: MagicLinkMailPayload): Promise<MailDispatchResult> {
    const safeTenant = escapeHtml(payload.tenantName);
    const safeName = escapeHtml(payload.toName);
    const safeUrl = escapeHtml(payload.magicLinkUrl);
    const projectLine = payload.projectName
      ? `<p>Proyecto: <strong>${escapeHtml(payload.projectName)}</strong></p>`
      : '';

    const subject = payload.projectName
      ? `${payload.tenantName} — Tu enlace de acceso (${payload.projectName})`
      : `${payload.tenantName} — Tu enlace de acceso`;

    const html = [
      `<p>Hola ${safeName},</p>`,
      `<p>Usa el siguiente enlace de un solo uso para ingresar a <strong>${safeTenant}</strong>:</p>`,
      projectLine,
      `<p><a href="${safeUrl}">Ingresar ahora</a></p>`,
      `<p>Este enlace expira en ${String(payload.expiresInMinutes)} minutos.</p>`,
    ].join('');

    const text = [
      `Hola ${payload.toName},`,
      `Usa este enlace de un solo uso para ingresar a ${payload.tenantName}:`,
      payload.magicLinkUrl,
      `Este enlace expira en ${String(payload.expiresInMinutes)} minutos.`,
    ].join('\n\n');

    const response = await this.fetchFn(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [payload.toEmail],
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      throw new Error(`Email provider rejected request with status ${String(response.status)}`);
    }

    return { mode: 'resend', delivered: true };
  }
}
