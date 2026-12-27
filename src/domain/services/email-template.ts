import type { MagicLinkMailPayload } from '../ports/mailer';

export interface RenderedEmailTemplate {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatExpiration(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? '1 hora' : `${String(hours)} horas`;
  }
  return minutes === 1 ? '1 minuto' : `${String(minutes)} minutos`;
}

const SAFE_HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;

function resolveSafeHex(candidate: string | undefined, fallback: string): string {
  return candidate && SAFE_HEX_COLOR.test(candidate) ? candidate.toLowerCase() : fallback;
}

/**
 * Pure White-Label HTML + plain-text email builder for Magic Links & reminders.
 * NOTE: Inline CSS is strictly confined to transactional email markup (never used in React UI).
 */
export function buildMagicLinkEmailTemplate(payload: MagicLinkMailPayload): RenderedEmailTemplate {
  const safeTenant = escapeHtml(payload.tenantName);
  const safeName = escapeHtml(payload.toName);
  const safeUrl = escapeHtml(payload.magicLinkUrl);
  const brandPrimary = resolveSafeHex(payload.brandColorHex, '#2563eb');
  const brandSoftBg = resolveSafeHex(payload.brandSoftBgHex, '#eff6ff');
  const brandSoftText = resolveSafeHex(payload.brandSoftTextHex, '#1d4ed8');
  const expirationLabel = formatExpiration(payload.expiresInMinutes);
  const isReminder = payload.isReminder === true;
  const pendingCount = payload.pendingAssignments;

  const subject = isReminder
    ? payload.projectName
      ? `Recordatorio: evaluaciones pendientes en ${payload.projectName} — ${payload.tenantName}`
      : `Recordatorio: tienes evaluaciones pendientes — ${payload.tenantName}`
    : payload.projectName
      ? `${payload.tenantName} — Invitación a evaluación 360° (${payload.projectName})`
      : `${payload.tenantName} — Tu enlace de acceso seguro`;

  const headline = isReminder
    ? 'Tienes evaluaciones 360° pendientes'
    : payload.projectName
      ? 'Invitación a Evaluación de Desempeño 360°'
      : 'Tu enlace de acceso seguro';

  const pendingSentence =
    pendingCount !== undefined && pendingCount > 0
      ? pendingCount === 1
        ? 'Actualmente tienes 1 evaluación pendiente por completar.'
        : `Actualmente tienes ${String(pendingCount)} evaluaciones pendientes por completar.`
      : null;

  const introText = isReminder
    ? `Te recordamos completar tu participación en el proceso de evaluación 360° de ${payload.tenantName}.`
    : payload.projectName
      ? `Te invitamos a participar en el proceso de evaluación 360° de ${payload.tenantName}.`
      : `Usa el siguiente enlace de un solo uso para ingresar de forma segura a ${payload.tenantName}.`;

  const projectHtmlBlock = payload.projectName
    ? `<div style="margin:16px 0;padding:12px 16px;background-color:${brandSoftBg};border-left:4px solid ${brandPrimary};border-radius:6px;color:${brandSoftText};font-size:14px;">
         <strong>Proyecto:</strong> ${escapeHtml(payload.projectName)}${
           pendingSentence ? `<br /><span>${escapeHtml(pendingSentence)}</span>` : ''
         }
       </div>`
    : pendingSentence
      ? `<p style="margin:0 0 16px;color:#334155;font-size:15px;line-height:1.6;">${escapeHtml(pendingSentence)}</p>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta http-equiv="Content-Language" content="es" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px;border-bottom:1px solid #e2e8f0;background-color:#ffffff;">
                <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${brandPrimary};">${safeTenant}</p>
                <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;color:#0f172a;">${escapeHtml(headline)}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 28px;">
                <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#0f172a;">Hola <strong>${safeName}</strong>,</p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(introText)}</p>
                ${projectHtmlBlock}
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0;">
                  <tr>
                    <td align="center" style="border-radius:8px;background-color:${brandPrimary};">
                      <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">Ingresar a mis evaluaciones</a>
                    </td>
                  </tr>
                </table>
                <p style="margin:0 0 8px;font-size:13px;color:#475569;">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
                <p style="margin:0 0 20px;font-size:12px;line-height:1.5;word-break:break-all;color:${brandPrimary};">${safeUrl}</p>
                <div style="padding:12px 14px;background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px;line-height:1.5;color:#475569;">
                  <strong>Seguridad:</strong> este enlace es personal, de <strong>un solo uso</strong> y expira en <strong>${escapeHtml(expirationLabel)}</strong>. No lo compartas con terceros.
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;border-top:1px solid #e2e8f0;background-color:#f8fafc;font-size:12px;color:#64748b;">
                Mensaje automático enviado en nombre de ${safeTenant}.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textLines = [
    `${payload.tenantName} — ${headline}`,
    `Hola ${payload.toName},`,
    introText,
    ...(payload.projectName ? [`Proyecto: ${payload.projectName}`] : []),
    ...(pendingSentence ? [pendingSentence] : []),
    `Enlace de acceso seguro (un solo uso): ${payload.magicLinkUrl}`,
    `Este enlace expira en ${expirationLabel} y solo puede utilizarse una vez.`,
  ];

  return {
    subject,
    html,
    text: textLines.join('\n\n'),
  };
}
