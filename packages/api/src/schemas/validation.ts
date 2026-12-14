import { z } from "zod";

// ============================================
// Me Routes
// ============================================

export const updatePreferencesSchema = z.object({
  emailNotificationsOn: z.boolean().optional(),
});

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;

// ============================================
// Billing Routes
// ============================================

export const checkoutSessionSchema = z.object({
  listId: z.string().uuid("Invalid list ID"),
});

export type CheckoutSessionInput = z.infer<typeof checkoutSessionSchema>;

// ============================================
// Lists Routes
// ============================================

export const listIdParamSchema = z.object({
  listId: z.string().uuid("Invalid list ID"),
});

export const propertyIdParamSchema = z.object({
  listId: z.string().uuid("Invalid list ID"),
  propertyId: z.string().uuid("Invalid property ID"),
});

export const propertiesQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(100).optional().default(50),
  // Free-text search over locality / street / title (Idealista rawPayload)
  search: z.string().trim().max(120).optional(),
  // Price range (in euros, matching the `price` column)
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
});

export type PropertiesQuery = z.infer<typeof propertiesQuerySchema>;

export const propertyStateSchema = z.object({
  state: z.enum(["new", "contacted", "captured", "rejected"], {
    errorMap: () => ({
      message: "State must be one of: new, contacted, captured, rejected",
    }),
  }),
});

export type PropertyStateInput = z.infer<typeof propertyStateSchema>;

export const propertyCommentSchema = z.object({
  comment: z.string().max(2000, "Comment must be 2000 characters or less"),
});

export type PropertyCommentInput = z.infer<typeof propertyCommentSchema>;

// ============================================
// List Requests Routes
// ============================================

export const createListRequestSchema = z.object({
  location: z
    .string()
    .min(1, "Location is required")
    .max(500, "Location too long"),
  notes: z
    .string()
    .max(2000, "Notes must be 2000 characters or less")
    .optional(),
});

export type CreateListRequestInput = z.infer<typeof createListRequestSchema>;

/** Public "avísame" form on the landing (no account). */
export const zoneAlertSchema = z.object({
  email: z.string().trim().email("Email no válido").max(254),
  zone: z.string().trim().min(2, "Indica tu zona").max(120, "Zona demasiado larga"),
  // Ticked privacy checkbox: the only legal basis for keeping the email
  consent: z.literal(true, {
    errorMap: () => ({ message: "Debes aceptar la política de privacidad" }),
  }),
  // Honeypot: hidden from people, filled in by bots
  website: z.string().max(500).optional(),
});

export type ZoneAlertInput = z.infer<typeof zoneAlertSchema>;

export const notifyZoneSchema = z.object({
  zoneKey: z.string().min(1).max(200),
  listId: z.string().min(1).max(100),
});

// ============================================
// Team Routes
// ============================================

export const teamInviteSchema = z.object({
  email: z.string().trim().email("Email no válido").max(254),
});

export type TeamInviteInput = z.infer<typeof teamInviteSchema>;

export const teamInvitationIdParamSchema = z.object({
  invitationId: z.string().uuid("Invalid invitation ID"),
});

export const teamMemberParamSchema = z.object({
  userId: z.string().min(1).max(255),
});

// ============================================
// Admin Routes
// ============================================

export const updateListSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  location: z.string().min(1).max(500).optional(),
  priceCents: z.number().int().min(0).optional(),
  currency: z.string().length(3).optional(),
});

export type UpdateListInput = z.infer<typeof updateListSchema>;

export const updateSettingsSchema = z.object({
  pricePerPropertyCents: z.number().int().min(0, "Price must be 0 or positive"),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

export const createListSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  location: z.string().min(1, "Location is required").max(500),
  priceCents: z.number().int().min(0, "Price must be positive"),
  currency: z.string().length(3).default("EUR"),
});

export type CreateListInput = z.infer<typeof createListSchema>;

// Schema for simplified/internal property format
export const propertyInputSchema = z.object({
  price: z.number().int().min(0),
  m2: z.number().int().min(0).optional(),
  bedrooms: z.number().int().min(0).optional(),
  phone: z.string().max(50).optional(),
  ownerName: z.string().max(200).optional(),
  sourceUrl: z.string().url().optional(),
  rawPayload: z.record(z.unknown()).optional(),
});

// Schema for Idealista raw property format
export const idealistaPropertySchema = z.object({
  titulo: z.string().optional(),
  precio: z.string(), // "90.000€"
  ubicacion: z.string().optional(),
  habitaciones: z.string().nullable().optional(), // "3 hab." or null
  metros: z.string().nullable().optional(), // "70 m²" or null
  url: z.string().url(),
  descripcion: z.string().nullable().optional(),
  anunciante: z.string().optional(),
  fecha_scraping: z.string().optional(),
});

// Schema for Fotocasa raw property format
export const fotocasaPropertySchema = z.object({
  titulo: z.string().optional(),
  precio: z.string(), // "60.000 €"
  ubicacion: z.string().optional(),
  habitaciones: z.string().nullable().optional(), // "3 habs" or null
  metros: z.string().nullable().optional(), // "65 m²" or null
  url: z.string().url(),
  descripcion: z.string().nullable().optional(),
  anunciante: z.string().optional(),
  fecha_scraping: z.string().optional(),
  telefono: z.string().nullable().optional(), // "+34621194093" or "621194093" or null
  no_contactar: z.boolean().nullable().optional(), // owner objects to being contacted
});

// /update records are partial: only the url is required and null clears a
// field ({url, telefono: null, no_contactar: true} only removes the phone)
export const rawPropertyPatchSchema = fotocasaPropertySchema.partial().extend({
  url: z.string().url(),
  precio: z.string().nullable().optional(),
  anunciante: z.string().nullable().optional(),
});

export const propertyPatchSchema = propertyInputSchema.partial().extend({
  sourceUrl: z.string().url(),
  m2: z.number().int().min(0).nullable().optional(),
  bedrooms: z.number().int().min(0).nullable().optional(),
  phone: z.string().max(50).nullable().optional(),
  ownerName: z.string().max(200).nullable().optional(),
});

// Schema for Idealista JSON format
export const idealistaUploadSchema = z.object({
  timestamp: z.string().optional(),
  url: z.string().optional(),
  total: z.number().optional(),
  particulares: z.number().optional(),
  inmobiliarias: z.number().optional(),
  viviendas: z.object({
    todas: z
      .array(idealistaPropertySchema)
      .min(1, "At least one property is required"),
  }),
});

// Schema for simplified/internal format
export const uploadPropertiesSchema = z.object({
  properties: z
    .array(propertyInputSchema)
    .min(1, "At least one property is required"),
});

// Schema for Fotocasa JSON format (viviendas is a direct array)
export const fotocasaUploadSchema = z.object({
  timestamp: z.string().optional(),
  ubicacion: z.string().min(1), // This is both listName and location
  url: z.string().optional(),
  total: z.number().optional(),
  viviendas: z
    .array(fotocasaPropertySchema)
    .min(1, "At least one property is required"),
});

export type UploadPropertiesInput = z.infer<typeof uploadPropertiesSchema>;
export type IdealistaUploadInput = z.infer<typeof idealistaUploadSchema>;
export type IdealistaProperty = z.infer<typeof idealistaPropertySchema>;
export type FotocasaUploadInput = z.infer<typeof fotocasaUploadSchema>;
export type FotocasaProperty = z.infer<typeof fotocasaPropertySchema>;

export const listRequestActionSchema = z.object({
  listId: z.string().uuid().optional(), // For approve action
});

export type ListRequestActionInput = z.infer<typeof listRequestActionSchema>;

// ============================================
// Plans & Credit Packs Management (admin)
// ============================================

export const updatePlanSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  priceCents: z.number().int().min(0).optional(),
  maxLists: z.number().int().min(1).nullable().optional(),
  monthlyCredits: z.number().int().min(0).optional(),
  trialDurationDays: z.number().int().min(1).nullable().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;

export const updateCreditPackSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  credits: z.number().int().min(1).optional(),
  priceCents: z.number().int().min(0).optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export type UpdateCreditPackInput = z.infer<typeof updateCreditPackSchema>;

export const grantCreditsSchema = z.object({
  amount: z.number().int().min(1).max(100000),
  bucket: z.enum(["plan", "topup"]).optional(),
  note: z.string().max(500).optional(),
});

export type GrantCreditsInput = z.infer<typeof grantCreditsSchema>;

// ============================================
// Automation Routes
// ============================================

// Schema for automation upload - simplified format with list identification
export const automationUploadSimplifiedSchema = z
  .object({
    listId: z.string().uuid("Invalid list ID").optional(),
    listName: z.string().min(1).max(200).optional(),
    location: z.string().min(1).max(500).optional(),
    properties: z
      .array(propertyInputSchema)
      .min(1, "At least one property is required"),
  })
  .refine((data) => data.listId || (data.listName && data.location), {
    message: "Either listId or both listName and location are required",
  });

// Schema for automation upload - Idealista format with list identification
export const automationUploadIdealistaSchema = z
  .object({
    listId: z.string().uuid("Invalid list ID").optional(),
    listName: z.string().min(1).max(200).optional(),
    location: z.string().min(1).max(500).optional(),
    timestamp: z.string().optional(),
    url: z.string().optional(),
    total: z.number().optional(),
    particulares: z.number().optional(),
    inmobiliarias: z.number().optional(),
    viviendas: z.object({
      todas: z
        .array(idealistaPropertySchema)
        .min(1, "At least one property is required"),
    }),
  })
  .refine((data) => data.listId || (data.listName && data.location), {
    message: "Either listId or both listName and location are required",
  });

// Schema for automation upload - Fotocasa format (uses ubicacion as listName/location)
export const automationUploadFotocasaSchema = z.object({
  listId: z.string().uuid("Invalid list ID").optional(),
  timestamp: z.string().optional(),
  ubicacion: z.string().min(1).max(500), // Used as both listName and location
  url: z.string().optional(),
  total: z.number().optional(),
  viviendas: z
    .array(fotocasaPropertySchema)
    .min(1, "At least one property is required"),
});

// Schemas for automation /update (partial records, same list identification)
export const automationUpdateSimplifiedSchema = z
  .object({
    listId: z.string().uuid("Invalid list ID").optional(),
    listName: z.string().min(1).max(200).optional(),
    location: z.string().min(1).max(500).optional(),
    properties: z
      .array(propertyPatchSchema)
      .min(1, "At least one property is required"),
  })
  .refine((data) => data.listId || (data.listName && data.location), {
    message: "Either listId or both listName and location are required",
  });

export const automationUpdateIdealistaSchema = z
  .object({
    listId: z.string().uuid("Invalid list ID").optional(),
    listName: z.string().min(1).max(200).optional(),
    location: z.string().min(1).max(500).optional(),
    timestamp: z.string().optional(),
    url: z.string().optional(),
    total: z.number().optional(),
    viviendas: z.object({
      todas: z
        .array(rawPropertyPatchSchema)
        .min(1, "At least one property is required"),
    }),
  })
  .refine((data) => data.listId || (data.listName && data.location), {
    message: "Either listId or both listName and location are required",
  });

export const automationUpdateFotocasaSchema = automationUploadFotocasaSchema.extend({
  viviendas: z
    .array(rawPropertyPatchSchema)
    .min(1, "At least one property is required"),
});

export type AutomationUploadSimplifiedInput = z.infer<
  typeof automationUploadSimplifiedSchema
>;
export type AutomationUploadIdealistaInput = z.infer<
  typeof automationUploadIdealistaSchema
>;
export type AutomationUploadFotocasaInput = z.infer<
  typeof automationUploadFotocasaSchema
>;

// Schema for marking a property as discontinued via automation
export const discontinuedPropertyParamSchema = z.object({
  propertyId: z.string().uuid("Invalid property ID"),
});

export const discontinuedPropertyBodySchema = z.object({
  discontinued: z.boolean(),
});

export type DiscontinuedPropertyInput = z.infer<
  typeof discontinuedPropertyBodySchema
>;

// Schema for bulk discontinuing properties by URL
export const bulkDiscontinuedSchema = z.object({
  urls: z.array(z.string().url()).min(1, "At least one URL is required"),
});

export type BulkDiscontinuedInput = z.infer<typeof bulkDiscontinuedSchema>;

// Schema for consolidating duplicates already stored inside lists
export const dedupeListsSchema = z.object({
  listId: z.string().uuid("Invalid list ID").optional(),
  dryRun: z.boolean().default(true),
});

export type DedupeListsInput = z.infer<typeof dedupeListsSchema>;

// ============================================
// Helper for Fastify validation
// ============================================

export function zodValidate<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
): { success: true; data: T } | { success: false; error: string } {
  const result = schema.safeParse(data);

  if (result.success) {
    return { success: true, data: result.data };
  }

  const errorMessage = result.error.errors
    .map((e) => `${e.path.join(".")}: ${e.message}`)
    .join(", ");

  return { success: false, error: errorMessage };
}
