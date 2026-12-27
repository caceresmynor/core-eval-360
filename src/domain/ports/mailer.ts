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
  readonly isReminder?: boolean;
  readonly pendingAssignments?: number;
  readonly brandColorHex?: string;
  readonly brandSoftBgHex?: string;
  readonly brandSoftTextHex?: string;
}

export type MailDeliveryStatus = 'sent' | 'preview' | 'failed';

export interface MailDispatchResult {
  readonly mode: 'preview' | 'resend';
  readonly status: MailDeliveryStatus;
  readonly delivered: boolean;
  /** Populated ONLY in preview mode for live demos/tests. Never logged. */
  readonly previewUrl?: string;
  /** Safe, human-readable error reason when `status === 'failed'`. Never contains secrets. */
  readonly errorReason?: string;
  /** Non-PII diagnostic HTTP status returned by the mail provider when failed. */
  readonly httpStatus?: number;
  /** Non-PII machine-readable failure code (e.g. NETWORK_ERROR, HTTP_403). */
  readonly errorCode?: string;
}

export interface IMailer {
  sendMagicLink(payload: MagicLinkMailPayload): Promise<MailDispatchResult>;
}
