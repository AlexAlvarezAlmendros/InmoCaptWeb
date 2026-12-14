import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { authenticateApiKey, authenticateJobTrigger } from "../plugins/auth.js";
import { db } from "../config/database.js";
import {
  getListById,
  findListByNameAndLocation,
  findOrCreateList,
  updateListPriceByPropertyCount,
} from "../services/listService.js";
import {
  uploadProperties,
  updateProperties,
  isIdealistaFormat,
  isFotocasaFormat,
  parseIdealistaUpload,
  parseFotocasaUpload,
  bulkDiscontinueByUrls,
  dedupeLists,
  parseRawPatch,
  toPropertyPatch,
  type PropertyInput,
  type PropertyPatch,
} from "../services/propertyService.js";
import {
  automationUploadSimplifiedSchema,
  automationUploadIdealistaSchema,
  automationUploadFotocasaSchema,
  automationUpdateSimplifiedSchema,
  automationUpdateIdealistaSchema,
  automationUpdateFotocasaSchema,
  discontinuedPropertyParamSchema,
  discontinuedPropertyBodySchema,
  bulkDiscontinuedSchema,
  dedupeListsSchema,
  zodValidate,
} from "../schemas/validation.js";
import {
  sendWelcomeEmail,
  sendSubscriptionActivatedEmail,
  sendSubscriptionCancelledEmail,
  sendListUpdatedEmail,
  sendListRequestApprovedEmail,
  sendListRequestRejectedEmail,
  sendFirstChargeReminderEmail,
  notifyListSubscribers,
} from "../services/emailService.js";
import { runTrialExpirationSweep } from "../services/trialExpirationJob.js";
import { runRenewalReminderSweep } from "../services/renewalReminderJob.js";
import { runTrialEmailSweep } from "../services/trialEmailJob.js";
import { purgeOldZoneAlerts } from "../services/zoneService.js";
import { getListSubscribersWithNotifications } from "../services/subscriptionService.js";

interface AutomationUploadBody {
  listId?: string;
  listName?: string;
  location?: string;
  ubicacion?: string;
  properties?: PropertyInput[];
  viviendas?: { todas: unknown[] } | unknown[];
}

export async function automationRoutes(fastify: FastifyInstance) {
  /**
   * POST /automation/upload
   *
   * Upload properties to a list via API key authentication.
   * Supports three formats: simplified, Idealista, and Fotocasa.
   *
   * Additive: never removes what is not in the payload. Within the list a
   * property is never stored twice: the same listing (portal ad id, whatever
   * the URL variant) is updated, and a new listing whose phone an active
   * property of the list already has is skipped (`duplicates`, reason
   * "phone"). The same property may be in other lists.
   *
   * List identification (one of):
   * - listId: Direct UUID of the list
   * - listName + location: Will find or create the list
   * - ubicacion (Fotocasa): Used as both listName and location
   *
   * Headers:
   * - X-API-Key: Your automation API key
   *
   * Query params:
   * - createIfNotExists: "true" to create list if not found (default: false)
   *
   * Example (simplified format):
   * {
   *   "listId": "uuid-here",
   *   "properties": [
   *     { "price": 250000, "m2": 90, "bedrooms": 3, "sourceUrl": "https://..." }
   *   ]
   * }
   *
   * Example (Idealista format):
   * {
   *   "listName": "Particulares Madrid",
   *   "location": "Madrid",
   *   "viviendas": {
   *     "todas": [
   *       { "precio": "250.000€", "url": "https://...", ... }
   *     ]
   *   }
   * }
   *
   * Example (Fotocasa format):
   * {
   *   "ubicacion": "Igualada",
   *   "viviendas": [
   *     { "precio": "60.000 €", "url": "https://...", "telefono": "621194093", ... }
   *   ]
   * }
   */
  fastify.post(
    "/upload",
    { preHandler: [authenticateApiKey] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const body = request.body as AutomationUploadBody;
      const { createIfNotExists } = request.query as {
        createIfNotExists?: string;
      };
      const shouldCreate = createIfNotExists === "true";

      let listId: string;
      let listCreated = false;
      let properties: PropertyInput[];

      // Detect format: Fotocasa first (has ubicacion + viviendas as array), then Idealista, then simplified
      const isFotocasa = isFotocasaFormat(body);
      const isIdealista = !isFotocasa && isIdealistaFormat(body);

      if (isFotocasa) {
        // Fotocasa format: ubicacion is both listName and location
        const validation = zodValidate(automationUploadFotocasaSchema, body);
        if (!validation.success) {
          return reply.status(400).send({
            error: "Validation failed",
            details: validation.error,
          });
        }

        // Parse Fotocasa format to internal format
        properties = parseFotocasaUpload({
          ubicacion: validation.data.ubicacion,
          viviendas: validation.data.viviendas,
        });

        // Resolve list using ubicacion as both name and location
        const ubicacion = validation.data.ubicacion;

        if (validation.data.listId) {
          const list = await getListById(validation.data.listId);
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else if (shouldCreate) {
          const { list, created } = await findOrCreateList(
            ubicacion,
            ubicacion,
          );
          listId = list.id;
          listCreated = created;
        } else {
          const list = await findListByNameAndLocation(ubicacion, ubicacion);
          if (!list) {
            return reply.status(404).send({
              error: "List not found",
              hint: "Use ?createIfNotExists=true to auto-create the list",
              ubicacion,
            });
          }
          listId = list.id;
        }
      } else if (isIdealista) {
        const validation = zodValidate(automationUploadIdealistaSchema, body);
        if (!validation.success) {
          return reply.status(400).send({
            error: "Validation failed",
            details: validation.error,
          });
        }

        // Parse Idealista format to internal format
        properties = parseIdealistaUpload({
          viviendas: validation.data.viviendas,
        });

        // Resolve list
        if (validation.data.listId) {
          const list = await getListById(validation.data.listId);
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else if (validation.data.listName && validation.data.location) {
          if (shouldCreate) {
            const { list, created } = await findOrCreateList(
              validation.data.listName,
              validation.data.location,
            );
            listId = list.id;
            listCreated = created;
          } else {
            const list = await findListByNameAndLocation(
              validation.data.listName,
              validation.data.location,
            );
            if (!list) {
              return reply.status(404).send({
                error: "List not found",
                hint: "Use ?createIfNotExists=true to auto-create the list",
              });
            }
            listId = list.id;
          }
        } else {
          return reply.status(400).send({
            error: "Either listId or (listName + location) is required",
          });
        }
      } else {
        // Simplified format
        const validation = zodValidate(automationUploadSimplifiedSchema, body);
        if (!validation.success) {
          return reply.status(400).send({
            error: "Validation failed",
            details: validation.error,
          });
        }

        properties = validation.data.properties;

        // Resolve list
        if (validation.data.listId) {
          const list = await getListById(validation.data.listId);
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else if (validation.data.listName && validation.data.location) {
          if (shouldCreate) {
            const { list, created } = await findOrCreateList(
              validation.data.listName,
              validation.data.location,
            );
            listId = list.id;
            listCreated = created;
          } else {
            const list = await findListByNameAndLocation(
              validation.data.listName,
              validation.data.location,
            );
            if (!list) {
              return reply.status(404).send({
                error: "List not found",
                hint: "Use ?createIfNotExists=true to auto-create the list",
              });
            }
            listId = list.id;
          }
        } else {
          return reply.status(400).send({
            error: "Either listId or (listName + location) is required",
          });
        }
      }

      // Upload properties
      const result = await uploadProperties(
        listId,
        properties,
        request.user.sub,
      );

      request.log.info({
        msg: "Automation upload completed",
        listId,
        listCreated,
        stats: result.stats,
      });

      // Notify subscribers if new properties were added
      let emailStats: { sent: number; failed: number } | undefined;
      if (result.stats.new > 0) {
        try {
          const list = await getListById(listId);
          const subscribers = await getListSubscribersWithNotifications(listId);
          const emailResult = await notifyListSubscribers(
            subscribers,
            list?.name ?? "Lista actualizada",
            result.stats.new,
            listId,
          );
          emailStats = emailResult;
          request.log.info(
            `List update notifications: ${emailResult.sent} sent, ${emailResult.failed} failed`,
          );
        } catch (emailErr) {
          request.log.warn(
            { err: emailErr },
            "Failed to send list update notifications",
          );
        }
      }

      return {
        success: true,
        listId,
        listCreated,
        stats: result.stats,
        notifications: emailStats,
        duplicates: result.duplicates.length > 0 ? result.duplicates : undefined,
        removedDuplicateIds:
          result.removedDuplicateIds.length > 0
            ? result.removedDuplicateIds
            : undefined,
        errors: result.errors.length > 0 ? result.errors : undefined,
      };
    },
  );

  /**
   * POST /automation/update
   *
   * Update EXISTING properties in a list via API key authentication.
   * Properties are matched by their listing (same key used by /upload
   * for deduplication). Unlike /upload, nothing new is ever inserted:
   * any property whose sourceUrl is not found is skipped and reported
   * in the `notFound` array.
   *
   * Partial: each record only needs its url; the fields it carries are
   * changed and the rest are left as they are (`null` clears m2, bedrooms,
   * phone or owner). `{ "url": ..., "telefono": null, "no_contactar": true }`
   * removes the phone, redacts phones/emails from the stored text and flags
   * the property so no later upload brings the phone back.
   *
   * Supports the same three formats as /upload: simplified, Idealista,
   * and Fotocasa (auto-detected).
   *
   * Headers:
   * - X-API-Key: Your automation API key
   *
   * List identification (one of):
   * - listId: Direct UUID of the list
   * - listName + location: Existing list (never created here)
   * - ubicacion (Fotocasa): Used as both listName and location
   *
   * Returns 404 if the target list does not exist.
   */
  fastify.post(
    "/update",
    { preHandler: [authenticateApiKey] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const body = request.body as AutomationUploadBody;

      let listId: string;
      let patches: PropertyPatch[];

      // Detect format: Fotocasa first, then Idealista, then simplified
      const isFotocasa = isFotocasaFormat(body);
      const isIdealista = !isFotocasa && isIdealistaFormat(body);

      if (isFotocasa) {
        const validation = zodValidate(automationUpdateFotocasaSchema, body);
        if (!validation.success) {
          return reply.status(400).send({
            error: "Validation failed",
            details: validation.error,
          });
        }

        patches = validation.data.viviendas.map(parseRawPatch);

        const ubicacion = validation.data.ubicacion;

        if (validation.data.listId) {
          const list = await getListById(validation.data.listId);
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else {
          const list = await findListByNameAndLocation(ubicacion, ubicacion);
          if (!list) {
            return reply.status(404).send({ error: "List not found", ubicacion });
          }
          listId = list.id;
        }
      } else if (isIdealista) {
        const validation = zodValidate(automationUpdateIdealistaSchema, body);
        if (!validation.success) {
          return reply.status(400).send({
            error: "Validation failed",
            details: validation.error,
          });
        }

        patches = validation.data.viviendas.todas.map(parseRawPatch);

        if (validation.data.listId) {
          const list = await getListById(validation.data.listId);
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else if (validation.data.listName && validation.data.location) {
          const list = await findListByNameAndLocation(
            validation.data.listName,
            validation.data.location,
          );
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else {
          return reply.status(400).send({
            error: "Either listId or (listName + location) is required",
          });
        }
      } else {
        const validation = zodValidate(automationUpdateSimplifiedSchema, body);
        if (!validation.success) {
          return reply.status(400).send({
            error: "Validation failed",
            details: validation.error,
          });
        }

        patches = validation.data.properties.map(toPropertyPatch);

        if (validation.data.listId) {
          const list = await getListById(validation.data.listId);
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else if (validation.data.listName && validation.data.location) {
          const list = await findListByNameAndLocation(
            validation.data.listName,
            validation.data.location,
          );
          if (!list) {
            return reply.status(404).send({ error: "List not found" });
          }
          listId = list.id;
        } else {
          return reply.status(400).send({
            error: "Either listId or (listName + location) is required",
          });
        }
      }

      // Update existing properties (no inserts)
      const result = await updateProperties(listId, patches);

      request.log.info({
        msg: "Automation update completed",
        listId,
        stats: result.stats,
      });

      return {
        success: true,
        listId,
        stats: result.stats,
        notFound: result.notFound.length > 0 ? result.notFound : undefined,
        removedDuplicateIds:
          result.removedDuplicateIds.length > 0
            ? result.removedDuplicateIds
            : undefined,
        errors: result.errors.length > 0 ? result.errors : undefined,
      };
    },
  );

  /**
   * PATCH /automation/properties/:propertyId/discontinued
   *
   * Mark (or unmark) a property as discontinued via API key authentication.
   * Discontinued properties are excluded from the list price calculation.
   * The list price is automatically recalculated after each change.
   *
   * Headers:
   * - X-API-Key: Your automation API key
   *
   * Params:
   * - propertyId: UUID of the property to update
   *
   * Body:
   * { "discontinued": true }   // mark as discontinued
   * { "discontinued": false }  // restore as active
   */
  fastify.patch(
    "/properties/:propertyId/discontinued",
    { preHandler: [authenticateApiKey] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      // Validate params
      const paramsResult = zodValidate(
        discontinuedPropertyParamSchema,
        request.params,
      );
      if (!paramsResult.success) {
        return reply.code(400).send({ error: paramsResult.error });
      }

      // Validate body
      const bodyResult = zodValidate(
        discontinuedPropertyBodySchema,
        request.body,
      );
      if (!bodyResult.success) {
        return reply.code(400).send({ error: bodyResult.error });
      }

      const { propertyId } = paramsResult.data;
      const { discontinued } = bodyResult.data;

      // Check that the property exists and retrieve its list_id
      const propResult = await db.execute({
        sql: "SELECT id, list_id FROM properties WHERE id = ?",
        args: [propertyId],
      });

      if (propResult.rows.length === 0) {
        return reply.code(404).send({ error: "Property not found" });
      }

      const listId = propResult.rows[0].list_id as string;

      // Update the discontinued flag
      await db.execute({
        sql: "UPDATE properties SET discontinued = ? WHERE id = ?",
        args: [discontinued ? 1 : 0, propertyId],
      });

      // Recalculate list price (only active properties count)
      await updateListPriceByPropertyCount(listId);

      request.log.info(
        { propertyId, listId, discontinued },
        `Property marked as ${discontinued ? "discontinued" : "active"}`,
      );

      return {
        success: true,
        propertyId,
        listId,
        discontinued,
        message: discontinued
          ? "Property marked as discontinued and list price updated"
          : "Property restored as active and list price updated",
      };
    },
  );

  /**
   * POST /automation/discontinued
   *
   * Bulk-mark properties as discontinued by their source URLs.
   * Accepts the same JSON format as the scraper output:
   * { "urls": ["https://...", ...], ... }
   *
   * Extra fields (timestamp, total, detalle, etc.) are ignored.
   * Recalculates list prices for all affected lists.
   *
   * Headers:
   * - X-API-Key: Your automation API key
   */
  fastify.post(
    "/discontinued",
    { preHandler: [authenticateApiKey] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const body = request.body as Record<string, unknown>;

      const urls = body.urls;
      if (!urls) {
        return reply.code(400).send({ error: "Missing 'urls' field in JSON" });
      }

      const validation = zodValidate(bulkDiscontinuedSchema, { urls });
      if (!validation.success) {
        return reply.code(400).send({ error: validation.error });
      }

      const result = await bulkDiscontinueByUrls(validation.data.urls);

      request.log.info(
        {
          total: result.total,
          matched: result.matched,
          updated: result.updated,
          notFound: result.notFound.length,
          affectedLists: result.affectedListIds.length,
        },
        "Bulk discontinue completed",
      );

      return { success: true, data: result };
    },
  );

  /**
   * POST /automation/dedupe
   *
   * Consolidate duplicates already stored inside lists (e.g. uploaded before
   * /upload deduplicated by phone): active properties of the SAME list that
   * are the same listing or share a phone. Per group the property with
   * reveals/agent state survives (else the oldest); properties anyone has
   * interacted with are never deleted. Other lists are never touched.
   *
   * Body: { "listId"?: uuid (default: all lists), "dryRun"?: boolean }
   * dryRun defaults to TRUE: it only reports what would be deleted.
   *
   * Headers:
   * - X-API-Key: Your automation API key
   */
  fastify.post(
    "/dedupe",
    { preHandler: [authenticateApiKey] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const validation = zodValidate(dedupeListsSchema, request.body ?? {});
      if (!validation.success) {
        return reply.code(400).send({ error: validation.error });
      }

      const result = await dedupeLists(validation.data);

      request.log.info(
        { dryRun: result.dryRun, ...result.totals, lists: result.lists.length },
        "Dedupe lists completed",
      );

      return { success: true, data: result };
    },
  );

  /**
   * GET /automation/health
   *
   * Health check endpoint for automation (no auth required)
   */
  fastify.get(
    "/health",
    async (_request: FastifyRequest, _reply: FastifyReply) => {
      return { status: "ok", timestamp: new Date().toISOString() };
    },
  );

  /**
   * POST /automation/test-emails
   *
   * Send all email templates to a given email address for testing.
   * Requires API key authentication.
   *
   * Body: { "email": "you@example.com" }
   */
  fastify.post(
    "/test-emails",
    { preHandler: [authenticateApiKey] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const { email } = request.body as { email?: string };

      if (!email) {
        return reply.code(400).send({ error: "email is required in body" });
      }

      const results: Array<{ template: string; success: boolean }> = [];
      const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

      // 1. Welcome
      results.push({
        template: "welcome",
        success: await sendWelcomeEmail(email),
      });
      await delay(600);

      // 2. Subscription activated
      results.push({
        template: "subscription_activated",
        success: await sendSubscriptionActivatedEmail(
          email,
          "Madrid Centro",
          "test-list-123",
        ),
      });
      await delay(600);

      // 3. Subscription cancelled
      results.push({
        template: "subscription_cancelled",
        success: await sendSubscriptionCancelledEmail(email, "Madrid Centro"),
      });
      await delay(600);

      // 4. List updated
      results.push({
        template: "list_updated",
        success: await sendListUpdatedEmail(
          email,
          "Barcelona Eixample",
          15,
          "test-list-456",
        ),
      });
      await delay(600);

      // 5. List request approved
      results.push({
        template: "list_request_approved",
        success: await sendListRequestApprovedEmail(email, "Tarragona"),
      });
      await delay(600);

      // 6. List request rejected
      results.push({
        template: "list_request_rejected",
        success: await sendListRequestRejectedEmail(email, "Lleida Capital"),
      });
      await delay(600);

      // 7. First charge reminder (end of the free promo month)
      results.push({
        template: "first_charge_reminder",
        success: await sendFirstChargeReminderEmail({
          to: email,
          planName: "Starter",
          priceCents: 2900,
          currency: "EUR",
          chargeDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        }),
      });

      const sent = results.filter((r) => r.success).length;
      const failed = results.filter((r) => !r.success).length;

      return {
        message: `${sent} emails sent, ${failed} failed`,
        email,
        results,
      };
    },
  );

  /**
   * POST|GET /automation/run-jobs
   *
   * Runs the scheduled sweeps (trial expiration, first-charge reminders and
   * the trial email sequence). Needed on serverless deployments, where the
   * in-process interval jobs of server.ts never run. Called by the Vercel
   * cron defined in vercel.json, and safe to call manually — every sweep is
   * idempotent.
   *
   * Auth: X-API-Key, or `Authorization: Bearer <CRON_SECRET>` (Vercel crons).
   */
  const runJobsHandler = async (
    request: FastifyRequest,
    _reply: FastifyReply,
  ) => {
    // Expire first, so the trial emails see the up-to-date status
    const trial = await runTrialExpirationSweep();
    const reminders = await runRenewalReminderSweep();
    const trialEmails = await runTrialEmailSweep();
    const zoneAlertsPurged = await purgeOldZoneAlerts();

    request.log.info(
      `[run-jobs] expired=${trial.expiredCount} reminders_sent=${reminders.sent} reminders_failed=${reminders.failed} trial_emails_sent=${trialEmails.sent} trial_emails_failed=${trialEmails.failed} zone_alerts_purged=${zoneAlertsPurged}`,
    );

    return {
      trialExpiration: trial,
      renewalReminders: reminders,
      trialEmails,
      zoneAlertsPurged,
      timestamp: new Date().toISOString(),
    };
  };

  fastify.post(
    "/run-jobs",
    { preHandler: [authenticateJobTrigger] },
    runJobsHandler,
  );
  fastify.get(
    "/run-jobs",
    { preHandler: [authenticateJobTrigger] },
    runJobsHandler,
  );
}
