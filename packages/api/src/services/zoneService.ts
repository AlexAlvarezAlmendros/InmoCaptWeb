import { randomUUID } from "node:crypto";
import { db } from "../config/database.js";

// ============================================
// Public zone catalogue + "avísame" alerts
// ============================================
//
// The landing shows which zones have a list (aggregated figures only, no
// personal data) and lets visitors without an account leave their email for
// a zone we don't cover yet. Each alert is one-shot: the admin notifies the
// zone once its list exists, and the row is deleted 30 days later (or after
// 12 months if the zone never opens). See the privacy policy, section 7.

const DAY = 24 * 60 * 60 * 1000;

export interface PublicZone {
  name: string;
  location: string;
  /** Active (not withdrawn) properties in the list. */
  properties: number;
  /** Properties added in the last 30 days. */
  newLast30Days: number;
}

export interface PublicZones {
  totals: { zones: number; properties: number };
  zones: PublicZone[];
}

/** In-process cache: the figures move a few times a day at most. */
const CACHE_MS = 10 * 60 * 1000;
let cache: { at: number; value: PublicZones } | null = null;

export function clearPublicZonesCache(): void {
  cache = null;
}

/** Lists with at least one active property, biggest first. */
export async function getPublicZones(now = new Date()): Promise<PublicZones> {
  if (cache && now.getTime() - cache.at < CACHE_MS) return cache.value;

  const since = new Date(now.getTime() - 30 * DAY).toISOString();
  const result = await db.execute({
    sql: `
      SELECT l.name, l.location,
             COUNT(p.id) AS properties,
             SUM(CASE WHEN datetime(p.created_at) >= datetime(?) THEN 1 ELSE 0 END) AS new_30d
      FROM lists l
      JOIN properties p ON p.list_id = l.id AND COALESCE(p.discontinued, 0) = 0
      GROUP BY l.id
      ORDER BY properties DESC, l.name
    `,
    args: [since],
  });

  const zones = result.rows.map((row) => {
    const r = row as unknown as {
      name: string;
      location: string;
      properties: number;
      new_30d: number | null;
    };
    return {
      name: r.name,
      location: r.location,
      properties: Number(r.properties),
      newLast30Days: Number(r.new_30d ?? 0),
    };
  });

  const value: PublicZones = {
    totals: {
      zones: zones.length,
      properties: zones.reduce((sum, z) => sum + z.properties, 0),
    },
    zones,
  };
  cache = { at: now.getTime(), value };
  return value;
}

// ─── Alerts ───────────────────────────────────────────────────────

/** "  Sant   Cugat " → "Sant Cugat" */
export function normalizeZone(zone: string): string {
  return zone.trim().replace(/\s+/g, " ");
}

/** Grouping key: case and accents don't make a different zone. */
export function zoneKey(zone: string): string {
  return normalizeZone(zone)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Store an alert. Asking twice for the same zone with the same email is a
 * no-op (created: false), so the admin isn't notified twice either.
 */
export async function addZoneAlert(params: {
  email: string;
  zone: string;
  now?: Date;
}): Promise<{ created: boolean }> {
  const email = params.email.trim().toLowerCase();
  const zone = normalizeZone(params.zone);
  const result = await db.execute({
    sql: `INSERT OR IGNORE INTO zone_alerts (id, email, zone, zone_key, created_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [randomUUID(), email, zone, zoneKey(zone), (params.now ?? new Date()).toISOString()],
  });
  return { created: result.rowsAffected === 1 };
}

export interface ZoneDemand {
  zoneKey: string;
  /** Spelling of the most recent request. */
  zone: string;
  pending: number;
  notified: number;
  lastRequestedAt: string;
  /** Emails still waiting for this zone (admin only). */
  pendingEmails: string[];
}

/** Admin: demand per zone, most wanted first. */
export async function getZoneDemand(): Promise<ZoneDemand[]> {
  const result = await db.execute(`
    SELECT zone_key, zone, email, created_at, notified_at
    FROM zone_alerts
    ORDER BY created_at DESC
  `);

  const byKey = new Map<string, ZoneDemand>();
  for (const row of result.rows) {
    const r = row as unknown as {
      zone_key: string;
      zone: string;
      email: string;
      created_at: string;
      notified_at: string | null;
    };
    let demand = byKey.get(r.zone_key);
    if (!demand) {
      // Rows come newest first: the first one sets spelling and date
      demand = {
        zoneKey: r.zone_key,
        zone: r.zone,
        pending: 0,
        notified: 0,
        lastRequestedAt: r.created_at,
        pendingEmails: [],
      };
      byKey.set(r.zone_key, demand);
    }
    if (r.notified_at) {
      demand.notified++;
    } else {
      demand.pending++;
      demand.pendingEmails.push(r.email);
    }
  }

  return [...byKey.values()].sort(
    (a, b) => b.pending - a.pending || b.lastRequestedAt.localeCompare(a.lastRequestedAt),
  );
}

/**
 * Admin: tell everyone waiting for a zone that its list is open. Only marks
 * the alerts whose email went out, so a failed send can be retried.
 */
export async function notifyZoneAlerts(params: {
  zoneKey: string;
  listId: string;
  send: (to: string, list: { name: string; properties: number }) => Promise<boolean>;
  now?: Date;
  delayMs?: number;
}): Promise<{ sent: number; failed: number } | { error: "list_not_found" }> {
  const list = await db.execute({
    sql: `SELECT l.name,
                 (SELECT COUNT(*) FROM properties p
                   WHERE p.list_id = l.id AND COALESCE(p.discontinued, 0) = 0) AS properties
          FROM lists l WHERE l.id = ?`,
    args: [params.listId],
  });
  if (list.rows.length === 0) return { error: "list_not_found" };
  const info = list.rows[0] as unknown as { name: string; properties: number };

  const pending = await db.execute({
    sql: "SELECT id, email FROM zone_alerts WHERE zone_key = ? AND notified_at IS NULL",
    args: [params.zoneKey],
  });

  const delayMs = params.delayMs ?? 600;
  let sent = 0;
  let failed = 0;
  for (const row of pending.rows) {
    const r = row as unknown as { id: string; email: string };
    let ok = false;
    try {
      ok = await params.send(r.email, {
        name: info.name,
        properties: Number(info.properties),
      });
    } catch {
      ok = false;
    }
    if (ok) {
      await db.execute({
        sql: "UPDATE zone_alerts SET notified_at = ?, notified_list_id = ? WHERE id = ?",
        args: [(params.now ?? new Date()).toISOString(), params.listId, r.id],
      });
      sent++;
    } else {
      failed++;
    }
    // Resend allows 2 requests per second
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return { sent, failed };
}

/**
 * Retention: notified alerts go 30 days after the email, unanswered ones
 * after 12 months. Runs with the daily jobs.
 */
export async function purgeOldZoneAlerts(now = new Date()): Promise<number> {
  const notifiedBefore = new Date(now.getTime() - 30 * DAY).toISOString();
  const createdBefore = new Date(now.getTime() - 365 * DAY).toISOString();
  const result = await db.execute({
    sql: `DELETE FROM zone_alerts
          WHERE (notified_at IS NOT NULL AND notified_at < ?)
             OR created_at < ?`,
    args: [notifiedBefore, createdBefore],
  });
  return result.rowsAffected;
}
