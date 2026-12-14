// User types
export interface User {
  id: string;
  email: string;
  createdAt: string;
  emailNotificationsOn: boolean;
}

// List types
export interface PropertyList {
  id: string;
  name: string;
  location: string;
  priceCents: number;
  currency: string;
  lastUpdatedAt: string;
  createdAt: string;
  totalProperties?: number;
  newPropertiesSinceLastUpdate?: number;
}

// Admin list with full stats
export interface AdminList extends PropertyList {
  subscriberCount: number;
  totalProperties: number;
}

// Create/Update list inputs
export interface CreateListInput {
  name: string;
  location: string;
  priceCents: number;
  currency?: string;
}

export interface UpdateListInput {
  name?: string;
  location?: string;
  priceCents?: number;
  currency?: string;
}

// Property upload types
export interface PropertyInput {
  price: number;
  m2?: number;
  bedrooms?: number;
  phone?: string;
  ownerName?: string;
  sourceUrl?: string;
  rawPayload?: Record<string, unknown>;
}

export interface UploadPropertiesInput {
  properties: PropertyInput[];
}

// Idealista raw property format
export interface IdealistaRawProperty {
  titulo?: string;
  precio: string; // "90.000€"
  ubicacion?: string;
  habitaciones?: string | null; // "3 hab." or null
  metros?: string | null; // "70 m²"
  url: string;
  descripcion?: string | null;
  anunciante?: string;
  fecha_scraping?: string;
}

// Idealista JSON upload format
export interface IdealistaUpload {
  timestamp?: string;
  url?: string;
  total?: number;
  particulares?: number;
  inmobiliarias?: number;
  viviendas: {
    todas: IdealistaRawProperty[];
  };
}

export interface UploadResult {
  success: boolean;
  listId: string;
  stats: {
    total: number;
    new: number;
    updated: number;
    duplicates: number;
    errors: number;
  };
  errors: Array<{
    index: number;
    message: string;
  }>;
}

// Property types
export type PropertyState = "new" | "contacted" | "captured" | "rejected";

export interface Property {
  id: string;
  listId: string;
  price: number;
  m2: number | null;
  bedrooms: number | null;
  phone: string | null;
  ownerName: string | null;
  sourceUrl: string | null;
  createdAt: string;
  discontinued: boolean;
  // Agent-specific state
  state: PropertyState;
  comment: string | null;
  stateUpdatedAt: string | null;
  // v2: credit-gated contact reveal
  isRevealed?: boolean;
  // Extracted from rawPayload (Idealista)
  title?: string;
  location?: string;
  description?: string;
}

// v2 — Plans, credits, reveals

export interface Plan {
  id: string;
  name: string;
  priceCents: number;
  currency: string;
  maxLists: number | null;
  monthlyCredits: number;
}

export type PlanStatus = "active" | "canceling" | "canceled" | "past_due" | "expired";

export interface PendingListChange {
  id: string;
  action: "add" | "remove" | "swap";
  listId: string;
  replaceListId: string | null;
  applyAt: string;
  createdAt: string;
}

export interface CreditBalance {
  planCredits: number;
  topupCredits: number;
  total: number;
}

export interface UserPlanData {
  planId: string;
  planName: string;
  status: PlanStatus;
  isActive: boolean;
  maxLists: number | null;
  monthlyCredits: number;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  stripeSubscriptionId: string | null;
  pendingPlanId: string | null;
  credits: CreditBalance;
  listAccess: string[];
  pendingListChanges: PendingListChange[];
  /** Set when the user is in a team: lists and list changes are then the owner's. */
  team: UserTeamSummary | null;
  /** Only once the trial has ended: what the user got out of it. */
  trialSummary?: TrialSummary | null;
}

export interface TrialSummary {
  /** Contacts revealed (kept after the trial, free again on the same list). */
  reveals: number;
  list: {
    id: string;
    name: string;
    /** Active properties the user has not revealed yet. */
    unseen: number;
    /** Properties added since the trial started. */
    newSinceStart: number;
  } | null;
}

export interface UserTeamSummary {
  id: string;
  planId: string;
  isOwner: boolean;
  ownerEmail: string;
  memberCount: number;
}

// Teams — shared lists, reveals and notes; credits stay per user

export interface TeamMember {
  userId: string;
  email: string;
  isOwner: boolean;
  joinedAt: string;
}

export interface TeamInvitation {
  id: string;
  email: string;
  createdAt: string;
}

export interface Team {
  id: string;
  planId: string;
  planName: string;
  ownerId: string;
  ownerEmail: string;
  isOwner: boolean;
  maxMembers: number;
  members: TeamMember[];
  /** Only filled for the owner */
  pendingInvitations: TeamInvitation[];
}

export interface IncomingTeamInvitation {
  id: string;
  ownerEmail: string;
  planId: string;
  planName: string;
  createdAt: string;
  /** Whether the user's current plan lets them accept */
  planMatches: boolean;
}

export interface TeamData {
  team: Team | null;
  invitations: IncomingTeamInvitation[];
}

export interface CreditPack {
  id: string;
  name: string;
  credits: number;
  priceCents: number;
  currency: string;
}

export type CreditTxType =
  | "grant_plan"
  | "grant_topup"
  | "spend_reveal"
  | "expire"
  | "refund"
  | "admin_adjust";

export interface CreditTransaction {
  id: string;
  type: CreditTxType;
  amount: number;
  bucket: "plan" | "topup";
  balancePlanAfter: number;
  balanceTopupAfter: number;
  relatedPropertyId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface RevealResponseData {
  success: boolean;
  alreadyRevealed?: boolean;
  bucket?: "plan" | "topup" | null;
  balance?: CreditBalance;
  contact?: {
    phone: string | null;
    sourceUrl: string | null;
    ownerName: string | null;
  };
  reason?: "property_not_found" | "no_list_access" | "no_credits";
}

// Subscription types
export type SubscriptionStatus = "active" | "canceled" | "past_due";

export interface UserSubscription {
  id: string;
  listId: string;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
  listName: string;
  listLocation: string;
  lastUpdatedAt: string | null;
  totalProperties: number;
  newPropertiesCount: number;
}

export interface Subscription {
  id: string;
  userId: string;
  listId: string;
  stripeSubscriptionId: string;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
  createdAt: string;
  list?: PropertyList;
}

// List request types
export type ListRequestStatus = "pending" | "approved" | "rejected";

export interface ListRequest {
  id: string;
  userId: string;
  location: string;
  notes: string;
  status: ListRequestStatus;
  createdListId?: string;
  createdAt: string;
}

// Admin list request with user info
export interface AdminListRequest extends ListRequest {
  userEmail?: string;
}

// Public zone catalogue (landing) and "avísame" alerts

export interface PublicZone {
  name: string;
  location: string;
  properties: number;
  newLast30Days: number;
}

export interface PublicZones {
  totals: { zones: number; properties: number };
  zones: PublicZone[];
}

export interface ZoneAlertInput {
  email: string;
  zone: string;
  consent: boolean;
  /** Honeypot: always empty for people. */
  website?: string;
}

export interface ZoneDemand {
  zoneKey: string;
  zone: string;
  pending: number;
  notified: number;
  lastRequestedAt: string;
  pendingEmails: string[];
}

// State counts for properties
export interface StateCounts {
  new: number;
  contacted: number;
  captured: number;
  rejected: number;
}

// API response types
export interface PaginatedResponse<T> {
  data: T[];
  cursor?: string;
  hasMore: boolean;
  total: number;
  stateCounts?: StateCounts;
}

export interface ApiError {
  message: string;
  code?: string;
  statusCode: number;
}

// Bulk discontinue result
export interface BulkDiscontinueResult {
  total: number;
  matched: number;
  alreadyDiscontinued: number;
  updated: number;
  notFound: string[];
  affectedListIds: string[];
}

// Admin settings
export interface AdminSettings {
  pricePerPropertyCents: number;
}

// Price recalculation result per list
export interface PriceRecalculateResult {
  listId: string;
  listName: string;
  oldPriceCents: number;
  newPriceCents: number;
  activePropertyCount: number;
}

export interface RecalculatePricesResponse {
  pricePerPropertyCents: number;
  results: PriceRecalculateResult[];
}

// Admin user types
export interface AdminUser {
  id: string;
  email: string;
  createdAt: string;
  lastLogin: string | null;
  emailNotificationsOn: boolean;
  isTestUser: boolean;
  blocked: boolean;
  stripeCustomerId: string | null;
  activeSubscriptionCount: number;
  totalSubscriptionCount: number;
  estimatedMonthlySpendCents: number;
  creditBalance: number;
}

export interface AdminUserSubscription {
  id: string;
  listId: string;
  listName: string;
  listLocation: string;
  status: SubscriptionStatus;
  priceCents: number;
  currency: string;
  currentPeriodEnd: string | null;
  createdAt: string;
  stripeSubscriptionId: string | null;
}

export interface AdminUserDetail extends AdminUser {
  subscriptions: AdminUserSubscription[];
}
