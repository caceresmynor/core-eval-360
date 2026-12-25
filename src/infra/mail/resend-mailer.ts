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

function logMailFailure(errorCode: string, httpStatus?: number): void {
  // Structured error log strictly without PII, emails, tokens, or API keys.
  // eslint-disable-next-line no-console
  console.error(
    JSON.stringify({
      level: 'error',
      msg: 'mail.resend.failed',
      errorCode,
      ...(httpStatus !== undefined ? { httpStatus } : {}),
      timestamp: new Date().toISOString(),
    }),
  );
}

/**
 * Production mailer adapter using Resend HTTP API via Web Standard `fetch`.
 * 100% portable between Cloudflare Workers (`workerd`) and Node.js 22 (and swappable for AWS SES).
 *
 * IMPORTANT: Always invoke `globalThis.fetch` unbound (never as `this.fetchFn(...)`),
 * because Cloudflare Workers throws `TypeError: Illegal invocation` when `fetch` receives
 * a non-global `this` binding.
 */
export class ResendMailer implements IMailer {
  private readonly apiKey: string;
  private readonly from: string;
  private readonly fetchOverride: typeof fetch | undefined;

  constructor(options: ResendMailerOptions) {
    this.apiKey = options.apiKey;
    this.from = options.from;
    this.fetchOverride = options.fetchFn;
  }

  async sendMagicLink(payload: MagicLinkMailPayload): Promise<MailDispatchResult> {
    const rendered = buildMagicLinkEmailTemplate(payload);
    const requestInit: RequestInit = {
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
    };

    let response: Response;
    try {
      const fetchCall = this.fetchOverride;
      response = fetchCall
        ? await fetchCall(RESEND_ENDPOINT, requestInit)
        : await globalThis.fetch(RESEND_ENDPOINT, requestInit);
    } catch (err) {
      const errorCode =
        err instanceof TypeError && err.message.toLowerCase().includes('illegal invocation')
          ? 'FETCH_ILLEGAL_INVOCATION'
          : 'NETWORK_ERROR';
      logMailFailure(errorCode);
      return {
        mode: 'resend',
        status: 'failed',
        delivered: false,
        errorCode,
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

      const errorCode = `HTTP_${String(response.status)}`;
      logMailFailure(errorCode, response.status);

      return {
        mode: 'resend',
        status: 'failed',
        delivered: false,
        httpStatus: response.status,
        errorCode,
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
