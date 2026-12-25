export interface WhatsAppLinkInput {
  readonly tenantName: string;
  readonly evaluatorName: string;
  readonly projectName: string;
  readonly pendingCount: number;
  readonly magicLinkUrl: string;
  readonly phone?: string | null;
  readonly isReminder?: boolean;
}

/**
 * Builds a concise, White-Label Spanish invitation or reminder message for WhatsApp.
 * Pure domain helper: zero framework or I/O dependencies.
 */
export function buildWhatsAppMessage(input: WhatsAppLinkInput): string {
  const pendingPhrase =
    input.pendingCount === 1
      ? 'tienes 1 evaluación pendiente'
      : `tienes ${String(input.pendingCount)} evaluaciones pendientes`;

  const intro = input.isReminder
    ? `Hola ${input.evaluatorName}, te recordamos que ${pendingPhrase} en "${input.projectName}" (${input.tenantName}).`
    : `Hola ${input.evaluatorName}, te invitamos a completar tu evaluación 360° en "${input.projectName}" (${input.tenantName}). Actualmente ${pendingPhrase}.`;

  return `${intro}\n\nIngresa de forma segura con tu enlace personal (válido por 72h, un solo uso):\n${input.magicLinkUrl}`;
}

/**
 * Generates a 1-click `wa.me` link:
 * - With a phone number: `https://wa.me/{digitsOnly}?text={encoded}`
 * - Without a phone number: `https://wa.me/?text={encoded}` (opens contact picker)
 */
export function buildWhatsAppUrl(input: WhatsAppLinkInput): string {
  const message = buildWhatsAppMessage(input);
  const encoded = encodeURIComponent(message);
  const digits = (input.phone ?? '').replace(/\D/g, '');
  if (digits.length >= 8) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
