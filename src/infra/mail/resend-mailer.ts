import type { IMailer, MagicLinkMailPayload, MailDispatchResult } from '../../domain/ports/mailer';
import { buildMagicLinkEmailTemplate } from '../../domain/services/email-template';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export interface ResendMailerOptions {
  readonly apiKey: string;
  readonly from: string;
  readonly fetchFn?: typeof fetch;
}

function parseProviderErrorMessage(raw: unknown): string | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const msg: unknown = Reflect.get(raw, 'message');
  return typeof msg === 'string' && msg.trim().length > 0 ? msg.trim() : null;
}

function formatResendFailure(status: number, providerMessage: string | null): string {
  const lower = (providerMessage ?? '').toLowerCase();
  if (
    status === 403 &&
    (lower.includes('testing emails') || lower.includes('verify a domain') || lower.includes('own email'))
  ) {
    return 'Resend en modo sandbox (403): verifica tu dominio en Resend o envía únicamente a tu correo verificado.';
  }
  if (status === 422) {
    return 'Resend rechazó el remitente o destinatario (422): verifica RESEND_FROM_EMAIL y el formato del correo.';
  }
  if (status === 401) {
    return 'Credencial RESEND_API_KEY inválida o revocada (401).';
  }
  if (status === 429) {
    return 'Límite de envíos de Resend alcanzado temporalmente (429). Intenta nuevamente en unos minutos.';
  }
  return `El proveedor de correo rechazó la solicitud (HTTP ${String(status)}).`;
}

/**
 * Production mailer adapter using Resend HTTP API via Web Standard `fetch`.
 * 100% portable between Cloudflare Workers and Node.js 22 (and swappable for AWS SES).
 * Never throws unhandled provider errors or leaks API keys.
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
    const rendered = buildMagicLinkEmailTemplate(payload);

    let response: Response;
    try {
      response = await this.fetchFn(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.from,
          to: [payload.toEmail],
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
        }),
      });
    } catch {
      return {
        mode: 'resend',
        status: 'failed',
        delivered: false,
        errorReason: 'No fue posible conectar con el proveedor de correo (Resend).',
      };
    }

    if (!response.ok) {
      let providerMessage: string | null;
      try {
        const errorBody: unknown = await response.json();
        providerMessage = parseProviderErrorMessage(errorBody);
      } catch {
        providerMessage = null;
      }

      return {
        mode: 'resend',
        status: 'failed',
        delivered: false,
        errorReason: formatResendFailure(response.status, providerMessage),
      };
    }

    return {
      mode: 'resend',
      status: 'sent',
      delivered: true,
    };
  }
}
