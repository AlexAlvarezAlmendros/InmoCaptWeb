import { Resend } from "resend";
import { env } from "../config/env.js";

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

// ─── Core Send ────────────────────────────────────────────────────

export interface SendEmailParams {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  /** Where replies go (defaults to the From address). */
  replyTo?: string;
}

export async function sendEmail(params: SendEmailParams): Promise<boolean> {
  if (!resend) {
    console.warn(
      "[Email] RESEND_API_KEY not configured, skipping:",
      params.subject,
    );
    return false;
  }

  try {
    const { error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
      ...(params.replyTo ? { replyTo: params.replyTo } : {}),
    });

    if (error) {
      console.error("[Email] Failed to send:", error);
      return false;
    }

    console.log("[Email] Sent to:", params.to);
    return true;
  } catch (err) {
    console.error("[Email] Error:", err);
    return false;
  }
}

// ─── HTML Escaping ────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// ─── Shared Layout ────────────────────────────────────────────────

function emailLayout(
  content: string,
  options: { preferencesLink?: boolean } = {},
): string {
  const { preferencesLink = true } = options;
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px;">
  <div style="max-width: 560px; margin: 0 auto; background: white; border-radius: 12px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
    ${content}
    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 32px 0 16px;">
    <p style="color: #94a3b8; font-size: 12px; margin: 0; text-align: center;">
      InmoCapt &mdash; Captación de particulares para agentes inmobiliarios
      ${
        preferencesLink
          ? `<br>
      <a href="${env.FRONTEND_URL}/app/account" style="color: #94a3b8;">Gestionar preferencias de notificación</a>`
          : ""
      }
    </p>
  </div>
</body>
</html>`;
}

function primaryButton(text: string, href: string): string {
  return `<a href="${href}" style="display: inline-block; background-color: #3BB273; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 500; font-size: 14px;">${text}</a>`;
}

function secondaryButton(text: string, href: string): string {
  return `<a href="${href}" style="display: inline-block; background-color: #1E3A5F; color: white; text-decoration: none; padding: 12px 24px; border-radius: 8px; font-weight: 500; font-size: 14px;">${text}</a>`;
}

function paragraph(html: string, marginBottom = 16): string {
  if (!html) return "";
  return `<p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 ${marginBottom}px;">${html}</p>`;
}

function heading(text: string): string {
  return `<h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">${text}</h1>`;
}

function note(html: string): string {
  return `<p style="color: #94a3b8; font-size: 13px; line-height: 1.5; margin: 16px 0 0;">${html}</p>`;
}

/**
 * App URL tagged with UTM parameters, so Umami attributes the visit to the
 * email that brought it (utm_campaign = trial_<step>, welcome…).
 */
function trackedUrl(path: string, campaign: string): string {
  const params = new URLSearchParams({
    utm_source: "email",
    utm_medium: "lifecycle",
    utm_campaign: campaign,
  });
  return `${env.FRONTEND_URL}${path}?${params.toString()}`;
}

function formatEuros(cents: number): string {
  const euros = cents / 100;
  return `${Number.isInteger(euros) ? euros : euros.toFixed(2).replace(".", ",")} €`;
}

/** "miércoles 16 de diciembre" (es-ES adds a comma after the weekday). */
function formatLongDate(date: Date): string {
  const part = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString("es-ES", { ...options, timeZone: "Europe/Madrid" });
  return `${part({ weekday: "long" })} ${part({ day: "numeric", month: "long" })}`;
}

function formatCount(n: number): string {
  return n.toLocaleString("es-ES");
}

// ─── Email Templates ──────────────────────────────────────────────

/**
 * Welcome email sent when a new user is created. Every new account starts
 * on the free trial, so it walks them to their first revealed contact.
 */
export async function sendWelcomeEmail(to: string): Promise<boolean> {
  const url = trackedUrl("/app/dashboard", "welcome");
  return sendEmail({
    to,
    subject: "Tu prueba de InmoCapt: 3 pasos para tu primer contacto",
    html: emailLayout(`
      ${heading("¡Bienvenido a InmoCapt!")}
      ${paragraph(
        "Tienes <strong>7 días y 3 créditos</strong> para probar InmoCapt, sin tarjeta. Cada crédito revela el teléfono de un propietario particular que vende su inmueble sin agencia.",
      )}
      ${paragraph("<strong>1. Elige tu zona.</strong> En el panel, pulsa «Añadir listas» y elige la de tu zona. La prueba incluye una.", 8)}
      ${paragraph("<strong>2. Revela tus contactos.</strong> Dentro de la lista, busca por calle o barrio, filtra por precio y pulsa «Revelar» en los inmuebles que encajen con tu cartera.", 8)}
      ${paragraph("<strong>3. Organiza la captación.</strong> Marca cada inmueble como contactado, captado o rechazado y añade tus notas.", 24)}
      ${primaryButton("Elegir mi zona", url)}
      ${note("¿No está tu zona? Desde el panel puedes pedir una lista nueva y te avisamos cuando esté lista.")}
    `),
    text: `Bienvenido a InmoCapt. Tienes 7 días y 3 créditos para probarlo, sin tarjeta.
1. Elige tu zona: en el panel, pulsa «Añadir listas».
2. Revela tus contactos: busca por calle o barrio, filtra por precio y pulsa «Revelar».
3. Organiza la captación: marca cada inmueble y añade notas.
Empieza aquí: ${url}`,
  });
}

// ─── Trial lifecycle emails ───────────────────────────────────────

export type TrialEmailStep =
  | "activation"
  | "credits_used"
  | "ending"
  | "ended"
  | "winback";

/** Everything the trial emails can mention about the user's trial. */
export interface TrialEmailContext {
  to: string;
  trialEnd: Date;
  /** Contacts revealed so far. */
  reveals: number;
  /** Credits still available (plan + top-up). */
  creditsLeft: number;
  /** The list the user worked with (activated or revealed from). */
  list: {
    id: string;
    name: string;
    /** Active properties the user has not revealed yet. */
    unseen: number;
    /** Properties added to the list since the trial started. */
    newSinceStart: number;
  } | null;
  /** Open lists, for users who have not picked one yet. */
  catalogue: { lists: number; properties: number };
  /** Plan to suggest (Starter for one zone, Pro for more). */
  plan: { name: string; priceCents: number; credits: number } | null;
}

function daysLeftText(trialEnd: Date, now = new Date()): string {
  const days = Math.max(
    1,
    Math.round((trialEnd.getTime() - now.getTime()) / 86_400_000),
  );
  return days === 1 ? "1 día" : `${days} días`;
}

function planPitch(plan: TrialEmailContext["plan"]): string {
  if (!plan) return "";
  const perContact = formatEuros(Math.round(plan.priceCents / plan.credits));
  return `Con el plan <strong>${escapeHtml(plan.name)}</strong> tienes <strong>${plan.credits} contactos al mes por ${formatEuros(plan.priceCents)}</strong>, unos ${perContact} por contacto. Una sola captación cerrada cubre muchos meses de plan.`;
}

function planPitchText(plan: TrialEmailContext["plan"]): string {
  if (!plan) return "";
  return `Con el plan ${plan.name} tienes ${plan.credits} contactos al mes por ${formatEuros(plan.priceCents)}.`;
}

const NO_COMMITMENT = "Sin permanencia: cancelas cuando quieras desde tu cuenta.";

/** Reveals survive the end of the trial and are free again on the same list. */
const KEPT_CONTACTS =
  "Los contactos que revelaste se quedan guardados: si contratas un plan con esa lista, los vuelves a ver sin gastar créditos.";

function renderTrialEmail(
  step: TrialEmailStep,
  ctx: TrialEmailContext,
): Pick<SendEmailParams, "subject" | "html" | "text" | "replyTo"> {
  const campaign = `trial_${step}`;
  const plansUrl = trackedUrl("/app/plans", campaign);
  const list = ctx.list;
  const listName = list ? escapeHtml(list.name) : null;
  const contacts = ctx.reveals === 1 ? "1 contacto" : `${ctx.reveals} contactos`;

  switch (step) {
    case "activation": {
      const url = list
        ? trackedUrl(`/app/lists/${list.id}`, campaign)
        : trackedUrl("/app/dashboard", campaign);
      const where = list
        ? `En <strong>${listName}</strong> hay <strong>${formatCount(list.unseen)} inmuebles</strong> de particulares disponibles.`
        : `Tenemos listas en <strong>${formatCount(ctx.catalogue.lists)} zonas</strong> con <strong>${formatCount(ctx.catalogue.properties)} inmuebles</strong> de particulares.`;
      return {
        subject: "Aún no has visto tu primer contacto",
        html: emailLayout(`
          ${heading("Tu primer contacto te está esperando")}
          ${paragraph(`Todavía no has revelado ningún contacto. Tienes <strong>${ctx.creditsLeft} créditos</strong> y te quedan <strong>${daysLeftText(ctx.trialEnd)}</strong> de prueba.`)}
          ${paragraph(where)}
          ${paragraph(
            list
              ? "Entra en la lista, busca por calle o barrio, filtra por precio y pulsa «Revelar» en el inmueble que más te interese."
              : "Entra en el panel, pulsa «Añadir listas», elige tu zona y pulsa «Revelar» en el inmueble que más te interese.",
            24,
          )}
          ${primaryButton("Ver mi primer contacto", url)}
          ${note("¿No está tu zona? Pide una lista nueva desde el panel y te avisamos cuando esté lista.")}
        `),
        text: `Todavía no has revelado ningún contacto. Tienes ${ctx.creditsLeft} créditos y te quedan ${daysLeftText(ctx.trialEnd)} de prueba. Empieza aquí: ${url}`,
      };
    }

    case "credits_used": {
      const unseen =
        list && list.unseen > 0
          ? ` En <strong>${listName}</strong> quedan <strong>${formatCount(list.unseen)} inmuebles</strong> que aún no has visto.`
          : "";
      return {
        subject: "Has usado tus créditos de prueba",
        html: emailLayout(`
          ${heading(`Ya has revelado ${contacts}`)}
          ${paragraph(`Has usado los créditos de tu prueba.${unseen}`)}
          ${paragraph(planPitch(ctx.plan))}
          ${paragraph(`Tu prueba sigue activa hasta el ${formatLongDate(ctx.trialEnd)}: hasta entonces puedes seguir trabajando con los contactos que ya tienes.`, 24)}
          ${primaryButton("Ver planes", plansUrl)}
          ${note(NO_COMMITMENT)}
        `),
        text: `Ya has revelado ${contacts} y has usado los créditos de tu prueba. ${planPitchText(ctx.plan)} Ver planes: ${plansUrl}`,
      };
    }

    case "ending": {
      const date = formatLongDate(ctx.trialEnd);
      const progress =
        ctx.reveals > 0
          ? `Hasta ahora has revelado <strong>${contacts}</strong>.`
          : "Todavía no has revelado ningún contacto.";
      const fresh =
        list && list.newSinceStart > 0
          ? ` Desde que empezaste, han entrado <strong>${formatCount(list.newSinceStart)} inmuebles nuevos</strong> en ${listName}.`
          : "";
      return {
        subject: `Tu prueba de InmoCapt termina el ${date}`,
        html: emailLayout(`
          ${heading(`Te quedan ${daysLeftText(ctx.trialEnd)} de prueba`)}
          ${paragraph(`${progress}${fresh}`)}
          ${paragraph(`El ${date} termina tu prueba y dejarás de tener acceso a la lista.${ctx.reveals > 0 ? ` ${KEPT_CONTACTS}` : ""}`)}
          ${paragraph(planPitch(ctx.plan), 24)}
          ${primaryButton("Elegir plan", plansUrl)}
          ${note(NO_COMMITMENT)}
        `),
        text: `Tu prueba termina el ${date}. ${planPitchText(ctx.plan)} Elegir plan: ${plansUrl}`,
      };
    }

    case "ended": {
      const progress =
        ctx.reveals > 0
          ? `En tu prueba revelaste <strong>${contacts}</strong>${listName ? ` de ${listName}` : ""}.`
          : "Tu prueba ha terminado sin que llegaras a revelar ningún contacto.";
      const fresh =
        list && list.newSinceStart > 0
          ? ` Desde que empezaste la prueba, han entrado <strong>${formatCount(list.newSinceStart)} inmuebles nuevos</strong> en la lista.`
          : "";
      return {
        subject: "Tu prueba de InmoCapt ha terminado",
        html: emailLayout(`
          ${heading("Tu prueba ha terminado")}
          ${paragraph(`${progress}${fresh}`)}
          ${ctx.reveals > 0 ? paragraph(KEPT_CONTACTS) : ""}
          ${paragraph(planPitch(ctx.plan), 24)}
          ${primaryButton("Seguir captando", plansUrl)}
          ${note(NO_COMMITMENT)}
        `),
        text: `Tu prueba de InmoCapt ha terminado. ${planPitchText(ctx.plan)} Elegir plan: ${plansUrl}`,
      };
    }

    case "winback": {
      const fresh =
        list && list.newSinceStart > 0
          ? paragraph(`Por cierto: desde que empezaste la prueba, han entrado <strong>${formatCount(list.newSinceStart)} inmuebles nuevos</strong> en ${listName}.`)
          : "";
      return {
        subject: "¿Qué te faltó para seguir con InmoCapt?",
        html: emailLayout(`
          ${heading("¿Qué te faltó?")}
          ${paragraph("Hace unos días terminó tu prueba de InmoCapt y no has seguido. Nos ayudaría mucho saber por qué: ¿no estaba tu zona, esperabas otros datos, el precio no te encaja…?")}
          ${paragraph("Responde a este email con una línea. Lo leemos todo y nos sirve para decidir qué mejorar.")}
          ${fresh}
          <div style="margin-top: 24px;">${secondaryButton("Volver a InmoCapt", plansUrl)}</div>
        `),
        text: `Hace unos días terminó tu prueba de InmoCapt. ¿Qué te faltó para seguir? Responde a este email con una línea: lo leemos todo. Volver: ${plansUrl}`,
        replyTo: env.ADMIN_EMAIL,
      };
    }
  }
}

/**
 * Send one email of the trial sequence (see trialEmailJob.ts for when each
 * step goes out).
 */
export async function sendTrialEmail(
  step: TrialEmailStep,
  ctx: TrialEmailContext,
): Promise<boolean> {
  return sendEmail({ to: ctx.to, ...renderTrialEmail(step, ctx) });
}

/** Exposed for tests: the subject and plain text of a trial email. */
export function previewTrialEmail(
  step: TrialEmailStep,
  ctx: TrialEmailContext,
): { subject: string; text: string; html: string } {
  const { subject, text, html } = renderTrialEmail(step, ctx);
  return { subject, text: text ?? "", html };
}

/**
 * Subscription activated email
 */
export async function sendSubscriptionActivatedEmail(
  to: string,
  listName: string,
  listId: string,
): Promise<boolean> {
  const listUrl = `${env.FRONTEND_URL}/app/lists/${listId}`;
  const safeName = escapeHtml(listName);

  return sendEmail({
    to,
    subject: `Suscripción activada: ${listName}`,
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        ¡Suscripción activada!
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        Tu suscripción a <strong>${safeName}</strong> está activa. Ya puedes acceder a todos los inmuebles de la lista.
      </p>
      ${primaryButton("Ver lista", listUrl)}
      <p style="color: #94a3b8; font-size: 13px; margin: 16px 0 0;">
        Recibirás notificaciones cuando esta lista se actualice con nuevos inmuebles.
      </p>
    `),
    text: `Tu suscripción a ${listName} está activa. Ver lista: ${listUrl}`,
  });
}

/**
 * Subscription cancelled email
 */
export async function sendSubscriptionCancelledEmail(
  to: string,
  listName: string,
): Promise<boolean> {
  const safeName = escapeHtml(listName);
  return sendEmail({
    to,
    subject: `Suscripción cancelada: ${listName}`,
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        Suscripción cancelada
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 8px;">
        Tu suscripción a <strong>${safeName}</strong> ha sido cancelada. Ya no tendrás acceso a los inmuebles de esta lista.
      </p>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        Si cambias de opinión, siempre puedes volver a suscribirte.
      </p>
      ${secondaryButton("Ver listas disponibles", `${env.FRONTEND_URL}/app/subscriptions`)}
    `),
    text: `Tu suscripción a ${listName} ha sido cancelada.`,
  });
}

/**
 * List updated email — sent to all subscribers when admin uploads new properties
 */
export async function sendListUpdatedEmail(
  to: string,
  listName: string,
  newPropertiesCount: number,
  listId: string,
): Promise<boolean> {
  const listUrl = `${env.FRONTEND_URL}/app/lists/${listId}`;
  const safeName = escapeHtml(listName);
  const safeCount = Number(newPropertiesCount);

  return sendEmail({
    to,
    subject: `${listName} — ${safeCount} nuevos inmuebles`,
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        Nueva actualización disponible
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        La lista <strong>${safeName}</strong> tiene
        <strong style="color: #10B981;">${safeCount} nuevos inmuebles</strong>
        disponibles para ti.
      </p>
      ${primaryButton("Ver inmuebles", listUrl)}
    `),
    text: `La lista ${listName} tiene ${safeCount} nuevos inmuebles. Ver: ${listUrl}`,
  });
}

/**
 * List request approved email
 */
export async function sendListRequestApprovedEmail(
  to: string,
  location: string,
): Promise<boolean> {
  const safeLocation = escapeHtml(location);
  return sendEmail({
    to,
    subject: `Tu solicitud de lista ha sido aprobada: ${location}`,
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        ¡Solicitud aprobada!
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        Tu solicitud de una lista para <strong>${safeLocation}</strong> ha sido aprobada.
        Te avisaremos en cuanto la lista esté disponible.
      </p>
      ${primaryButton("Ver listas disponibles", `${env.FRONTEND_URL}/app/subscriptions`)}
    `),
    text: `Tu solicitud para ${location} ha sido aprobada. Te avisaremos en cuanto la lista esté disponible.`,
  });
}

/**
 * List request rejected email
 */
export async function sendListRequestRejectedEmail(
  to: string,
  location: string,
): Promise<boolean> {
  const safeLocation = escapeHtml(location);
  return sendEmail({
    to,
    subject: "Solicitud de lista no aprobada",
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        Solicitud no aprobada
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        Lamentamos informarte de que tu solicitud de una lista para <strong>${safeLocation}</strong>
        no ha podido ser aprobada en este momento.
      </p>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        Si tienes preguntas, no dudes en contactarnos.
      </p>
    `),
    text: `Tu solicitud de lista para ${location} no ha sido aprobada.`,
  });
}

/**
 * Sent a few days before the first paid charge of a subscription whose first
 * month was free through a promo code.
 */
export async function sendFirstChargeReminderEmail(params: {
  to: string;
  planName: string;
  priceCents: number;
  currency: string;
  chargeDate: Date;
}): Promise<boolean> {
  const safePlan = escapeHtml(params.planName);
  const amount = `${(params.priceCents / 100).toFixed(2).replace(".", ",")} ${
    (params.currency || "eur").toUpperCase() === "EUR"
      ? "€"
      : (params.currency || "").toUpperCase()
  }`;
  const formattedDate = params.chargeDate.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  });

  return sendEmail({
    to: params.to,
    subject: `Tu mes gratis de ${params.planName} termina el ${formattedDate}`,
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        Tu primer mes gratuito está a punto de terminar
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 16px;">
        Has disfrutado del plan <strong>${safePlan}</strong> gratis durante el primer mes.
        El <strong>${formattedDate}</strong> se renovará automáticamente y se cargará
        <strong>${amount}</strong> en el método de pago que registraste.
      </p>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        No tienes que hacer nada: tu acceso a las listas y tus créditos mensuales continúan sin interrupción.
        Si prefieres no continuar, puedes cancelar antes de esa fecha desde tu cuenta.
      </p>
      ${primaryButton("Gestionar mi plan", `${env.FRONTEND_URL}/app/plans`)}
      <p style="color: #94a3b8; font-size: 13px; margin: 16px 0 0;">
        Revisa que tu tarjeta siga vigente para evitar que la renovación falle.
      </p>
    `),
    text: `Tu primer mes gratuito del plan ${params.planName} termina el ${formattedDate}. Ese día se renovará automáticamente y se cargarán ${amount}. Puedes gestionar o cancelar tu plan en: ${env.FRONTEND_URL}/app/plans`,
  });
}

/**
 * Sent once to a visitor who asked to be told when a zone opens (landing
 * "avísame" form). They have no account, so no preferences link: the alert
 * is deleted after this email.
 */
export async function sendZoneOpenedEmail(
  to: string,
  list: { name: string; properties: number },
): Promise<boolean> {
  const url = trackedUrl("/", "zone_opened");
  const safeName = escapeHtml(list.name);
  const count = list.properties.toLocaleString("es-ES");
  return sendEmail({
    to,
    subject: `Ya tenemos lista de ${list.name} en InmoCapt`,
    html: emailLayout(
      `
      ${heading(`Ya puedes captar en ${safeName}`)}
      ${paragraph(`Nos pediste que te avisáramos cuando abriéramos tu zona. La lista de <strong>${safeName}</strong> ya está disponible, con <strong>${count} inmuebles</strong> de propietarios que venden sin agencia.`)}
      ${paragraph("Pruébala gratis 7 días con 3 contactos, sin tarjeta.", 24)}
      ${primaryButton("Probar gratis", url)}
      ${note("Te escribimos solo esta vez, porque lo pediste en inmocapt.com. No te enviaremos nada más y borraremos tu email en 30 días.")}
    `,
      { preferencesLink: false },
    ),
    text: `Ya tenemos lista de ${list.name} en InmoCapt, con ${count} inmuebles de particulares. Pruébala gratis 7 días con 3 contactos, sin tarjeta: ${url}
Te escribimos solo esta vez porque lo pediste en inmocapt.com. No te enviaremos nada más y borraremos tu email en 30 días.`,
  });
}

/**
 * Team invitation email (the invitee may not have an account yet)
 */
export async function sendTeamInvitationEmail(
  to: string,
  ownerEmail: string,
  planName: string,
): Promise<boolean> {
  const teamUrl = `${env.FRONTEND_URL}/app/team`;
  const safeOwner = escapeHtml(ownerEmail);
  const safePlan = escapeHtml(planName);

  return sendEmail({
    to,
    subject: `${ownerEmail} te invita a su equipo en InmoCapt`,
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        Te han invitado a un equipo
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 16px;">
        <strong>${safeOwner}</strong> quiere que formes parte de su equipo en InmoCapt.
        Compartiréis las listas, los contactos desbloqueados y las notas de cada inmueble.
        Cada uno mantiene sus propios créditos.
      </p>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        Para unirte necesitas tener el plan <strong>${safePlan}</strong> activo.
      </p>
      ${primaryButton("Ver invitación", teamUrl)}
    `),
    text: `${ownerEmail} te invita a su equipo en InmoCapt. Para unirte necesitas el plan ${planName}. Ver invitación: ${teamUrl}`,
  });
}

/**
 * Sent to a member who is no longer in a team because of someone else's
 * action (removed by the owner, or the team was dissolved).
 */
export async function sendRemovedFromTeamEmail(
  to: string,
  ownerEmail: string,
): Promise<boolean> {
  const safeOwner = escapeHtml(ownerEmail);

  return sendEmail({
    to,
    subject: "Ya no formas parte de un equipo en InmoCapt",
    html: emailLayout(`
      <h1 style="color: #1E3A5F; font-size: 24px; margin: 0 0 16px;">
        Has salido del equipo
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 24px;">
        Ya no formas parte del equipo de <strong>${safeOwner}</strong>.
        Conservas los contactos que desbloqueaste con tus créditos y una copia del estado y las notas de los inmuebles.
        A partir de ahora vuelves a trabajar con tus propias listas.
      </p>
      ${primaryButton("Ir a mis listas", `${env.FRONTEND_URL}/app/dashboard`)}
    `),
    text: `Ya no formas parte del equipo de ${ownerEmail}. Conservas tus contactos desbloqueados y una copia de las notas. ${env.FRONTEND_URL}/app/dashboard`,
  });
}

// ─── Admin Notifications ──────────────────────────────────────────

/**
 * Format an amount in cents into a human-readable currency string.
 */
function formatCents(
  amountCents: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (amountCents == null) return "—";
  return `${(amountCents / 100).toFixed(2)} ${(currency || "eur").toUpperCase()}`;
}

/**
 * Send a notification to the configured admin address.
 * No-op (returns false) if ADMIN_EMAIL is not configured.
 */
async function sendAdminNotification(
  subject: string,
  content: string,
  text: string,
): Promise<boolean> {
  if (!env.ADMIN_EMAIL) {
    console.warn(
      "[Email] ADMIN_EMAIL not configured, skipping admin notification:",
      subject,
    );
    return false;
  }

  return sendEmail({
    to: env.ADMIN_EMAIL,
    subject,
    html: emailLayout(content),
    text,
  });
}

/**
 * Renders a labelled detail row for admin emails.
 */
function detailRow(label: string, value: string): string {
  return `<p style="color: #475569; font-size: 15px; line-height: 1.5; margin: 0 0 8px;">
    <span style="color: #94a3b8;">${label}:</span> <strong>${value}</strong>
  </p>`;
}

/**
 * Admin notification: a new user account has been created.
 */
export async function sendAdminNewUserEmail(
  userEmail: string,
): Promise<boolean> {
  const safeEmail = escapeHtml(userEmail);
  return sendAdminNotification(
    `Nueva cuenta registrada: ${userEmail}`,
    `
      <h1 style="color: #1E3A5F; font-size: 22px; margin: 0 0 16px;">
        Nueva cuenta registrada
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
        Un nuevo usuario se ha registrado en InmoCapt.
      </p>
      ${detailRow("Email", safeEmail)}
    `,
    `Nueva cuenta registrada en InmoCapt: ${userEmail}`,
  );
}

/**
 * Admin notification: a user has requested a new list.
 */
export async function sendAdminListRequestEmail(
  userEmail: string | null,
  location: string,
  notes?: string | null,
): Promise<boolean> {
  const safeEmail = escapeHtml(userEmail || "desconocido");
  const safeLocation = escapeHtml(location);
  const safeNotes = notes ? escapeHtml(notes) : null;

  return sendAdminNotification(
    `Nueva solicitud de lista: ${location}`,
    `
      <h1 style="color: #1E3A5F; font-size: 22px; margin: 0 0 16px;">
        Nueva solicitud de lista
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
        Un usuario ha solicitado una nueva lista.
      </p>
      ${detailRow("Usuario", safeEmail)}
      ${detailRow("Ubicación", safeLocation)}
      ${safeNotes ? detailRow("Notas", safeNotes) : ""}
      ${primaryButton("Revisar solicitudes", `${env.FRONTEND_URL}/app/admin/requests`)}
    `,
    `Nueva solicitud de lista en ${location} de ${userEmail || "usuario desconocido"}.${
      notes ? ` Notas: ${notes}` : ""
    }`,
  );
}

/**
 * Admin notification: a user has completed a payment (plan or credit pack).
 */
export async function sendAdminPaymentEmail(params: {
  userEmail: string | null;
  kind: "plan" | "credits";
  description: string;
  amountCents?: number | null;
  currency?: string | null;
}): Promise<boolean> {
  const { userEmail, kind, description, amountCents, currency } = params;
  const safeEmail = escapeHtml(userEmail || "desconocido");
  const safeDescription = escapeHtml(description);
  const kindLabel = kind === "plan" ? "Suscripción a plan" : "Compra de créditos";
  const amount = formatCents(amountCents, currency);

  return sendAdminNotification(
    `Nuevo pago (${kindLabel}): ${amount}`,
    `
      <h1 style="color: #1E3A5F; font-size: 22px; margin: 0 0 16px;">
        Nuevo pago recibido
      </h1>
      <p style="color: #475569; font-size: 16px; line-height: 1.6; margin: 0 0 20px;">
        Se ha completado un pago en InmoCapt.
      </p>
      ${detailRow("Tipo", kindLabel)}
      ${detailRow("Detalle", safeDescription)}
      ${detailRow("Importe", amount)}
      ${detailRow("Usuario", safeEmail)}
    `,
    `Nuevo pago en InmoCapt (${kindLabel}): ${description}, importe ${amount}, usuario ${
      userEmail || "desconocido"
    }.`,
  );
}

// ─── Bulk Notification Helper ─────────────────────────────────────

/**
 * Send list updated email to all subscribers who have notifications enabled.
 * Sends emails in parallel but doesn't fail if individual emails fail.
 */
export async function notifyListSubscribers(
  subscribers: Array<{ email: string }>,
  listName: string,
  newPropertiesCount: number,
  listId: string,
): Promise<{ sent: number; failed: number }> {
  if (subscribers.length === 0 || newPropertiesCount === 0) {
    return { sent: 0, failed: 0 };
  }

  const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let sent = 0;
  let failed = 0;

  for (const sub of subscribers) {
    try {
      const ok = await sendListUpdatedEmail(
        sub.email,
        listName,
        newPropertiesCount,
        listId,
      );
      if (ok) sent++;
      else failed++;
    } catch {
      failed++;
    }
    // Resend rate limit: 2 req/s
    await delay(600);
  }

  console.log(
    `[Email] List update notifications for "${listName}": ${sent} sent, ${failed} failed`,
  );

  return { sent, failed };
}
