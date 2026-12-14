import type { FastifyInstance, FastifyRequest } from "fastify";
import { zodValidate, zoneAlertSchema } from "../schemas/validation.js";
import { addZoneAlert, getPublicZones } from "../services/zoneService.js";
import { sendAdminListRequestEmail } from "../services/emailService.js";

/** Client IP behind Vercel's proxy (it sets x-real-ip itself). */
function clientIp(request: FastifyRequest): string {
  const real = request.headers["x-real-ip"];
  return (Array.isArray(real) ? real[0] : real) || request.ip;
}

/**
 * Endpoints for the public site, without authentication: aggregated figures
 * only, never anything about a property or a user.
 */
export async function publicRoutes(fastify: FastifyInstance) {
  // Zones with a list, for the landing ("Zonas disponibles" and the hero)
  fastify.get("/zones", async (_request, reply) => {
    reply.header(
      "Cache-Control",
      "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
    );
    return { data: await getPublicZones() };
  });

  // "Avísame cuando abráis mi zona" (visitors without an account)
  fastify.post(
    "/zone-alerts",
    {
      config: {
        rateLimit: { max: 5, timeWindow: "1 hour", keyGenerator: clientIp },
      },
    },
    async (request, reply) => {
      const parsed = zodValidate(zoneAlertSchema, request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: parsed.error });
      }

      // Bots fill the hidden field: answer as usual, store nothing
      if (parsed.data.website) {
        return reply.code(201).send({ ok: true });
      }

      const { created } = await addZoneAlert({
        email: parsed.data.email,
        zone: parsed.data.zone,
      });

      // Same answer for a repeated request, so the form reveals nothing
      if (created) {
        sendAdminListRequestEmail(
          parsed.data.email,
          parsed.data.zone,
          "Aviso desde la web, sin cuenta (Admin → Solicitudes → Avisos de zona)",
        ).catch((err) =>
          request.log.warn({ err }, "[ZoneAlert] admin notification failed"),
        );
      }
      return reply.code(201).send({ ok: true });
    },
  );
}
