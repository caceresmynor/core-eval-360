import type { IMailer, MagicLinkMailPayload, MailDispatchResult } from '../../domain/ports/mailer';

/**
 * Demo/Preview mailer adapter.
 * Captures the Magic Link URL in-memory and returns it in `previewUrl` for
 * zero-friction demos without sending real emails. Never logs PII or tokens.
 */
export class DemoPreviewMailer implements IMailer {
  private readonly sent: { readonly tenantName: string; readonly previewUrl: string }[] = [];

  sendMagicLink(payload: MagicLinkMailPayload): Promise<MailDispatchResult> {
    this.sent.push({ tenantName: payload.tenantName, previewUrl: payload.magicLinkUrl });
    return Promise.resolve({
      mode: 'preview',
      status: 'preview',
      delivered: true,
      previewUrl: payload.magicLinkUrl,
    });
  }

  getLastPreviewUrl(): string | undefined {
    return this.sent[this.sent.length - 1]?.previewUrl;
  }
}
