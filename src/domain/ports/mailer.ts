/**
 * Pure mailer port (hexagonal architecture).
 * Implementations live in `src/infra/mail/` (e.g. DemoPreviewMailer, ResendMailer,
 * and future AWS SES adapter). Implementations MUST NEVER log recipient emails,
 * raw tokens or Magic Link URLs (see docs/SECURITY.md §8).
 */

export interface MagicLinkMailPayload {
  readonly toEmail: string;
  readonly toName: string;
  readonly tenantName: string;
  readonly magicLinkUrl: string;
  readonly expiresInMinutes: number;
  readonly projectName?: string;
}

export interface MailDispatchResult {
  readonly mode: 'preview' | 'resend';
  readonly delivered: boolean;
  /** Populated ONLY in preview mode for live demos/tests. Never logged. */
  readonly previewUrl?: string;
}

export interface IMailer {
  sendMagicLink(payload: MagicLinkMailPayload): Promise<MailDispatchResult>;
}
