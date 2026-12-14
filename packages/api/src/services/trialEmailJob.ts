import { db } from "../config/database.js";
import { getPlanById, TRIAL_PLAN_ID } from "./planService.js";
import {
  sendTrialEmail,
  type TrialEmailContext,
  type TrialEmailStep,
} from "./emailService.js";

/**
 * Trial email sequence.
 *
 * What the data said when it was designed (Dec 2026, 39 real trials):
 *   - half of the trial users never revealed a single contact;
 *   - those who did, revealed in their first session and most used up the
 *     3 credits within the hour;
 *   - only 18% came back after the first day, and nobody paid after day 0.
 *
 * So the sequence pushes activation on day 1, catches people when they run
 * out of credits, and reminds them before and after the trial ends:
 *
 *   activation    ~day 1   active trial, no contact revealed yet
 *   credits_used  day 0.5–4.5  active trial, contacts revealed, 0 credits left
 *   ending        last 2.5 days of the trial
 *   ended         first 3 days after it expired (never paid)
 *   winback       4–9 days after it expired (never paid): asks what was missing
 *
 * The welcome email (userService) is the day-0 "3 steps" email.
 *
 * The cron runs once a day, so every window is wider than a day. Each step
 * is sent at most once per user (trial_email_log), at most one trial email
 * every 36 hours, and only to users with email notifications on.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Minimum time between two trial emails to the same user. */
export const MIN_GAP_MS = 36 * HOUR;

/** How long after the trial ends a user can still get an email. */
const LAST_EMAIL_AFTER_END_MS = 9 * DAY;

export interface TrialEmailCandidate {
  userId: string;
  email: string;
  /** Status of the trial row in user_plan_subscriptions. */
  status: string;
  trialStart: Date;
  trialEnd: Date;
  reveals: number;
  creditsLeft: number;
  sentSteps: ReadonlySet<TrialEmailStep>;
  lastSentAt: Date | null;
}

/**
 * Pure decision: which trial email (if any) is due for this user right now.
 * Later steps win, so a user who was skipped for a while never receives an
 * out-of-date email.
 */
export function pickTrialEmailStep(
  c: TrialEmailCandidate,
  now: Date,
): TrialEmailStep | null {
  const t = now.getTime();
  if (c.lastSentAt && t - c.lastSentAt.getTime() < MIN_GAP_MS) return null;

  const sinceStart = t - c.trialStart.getTime();
  const untilEnd = c.trialEnd.getTime() - t;
  const sinceEnd = -untilEnd;
  const active = c.status === "active" && untilEnd > 0;
  const finished = !active && (c.status === "active" || c.status === "expired");

  const due: Array<[TrialEmailStep, boolean]> = [
    ["winback", finished && sinceEnd >= 4 * DAY && sinceEnd < 9 * DAY],
    ["ended", finished && sinceEnd >= 0 && sinceEnd < 3 * DAY],
    ["ending", active && untilEnd <= 2.5 * DAY],
    [
      "credits_used",
      active &&
        c.reveals > 0 &&
        c.creditsLeft <= 0 &&
        sinceStart >= 12 * HOUR &&
        untilEnd > 2.5 * DAY,
    ],
    [
      "activation",
      active && c.reveals === 0 && sinceStart >= 20 * HOUR && sinceStart < 4 * DAY,
    ],
  ];

  for (const [step, isDue] of due) {
    if (isDue && !c.sentSteps.has(step)) return step;
  }
  return null;
}

// ─── Data access ──────────────────────────────────────────────────

const STEPS: ReadonlySet<string> = new Set<TrialEmailStep>([
  "activation",
  "credits_used",
  "ending",
  "ended",
  "winback",
]);

/**
 * Users on the trial plan (never upgraded: a paid checkout replaces the
 * trial row) whose trial is running or ended recently. Test, blocked and
 * opted-out users are left out.
 */
export async function loadTrialEmailCandidates(
  now: Date,
): Promise<TrialEmailCandidate[]> {
  const oldestEnd = new Date(now.getTime() - LAST_EMAIL_AFTER_END_MS);
  const result = await db.execute({
    sql: `
      SELECT u.id AS user_id, u.email, s.status,
             s.current_period_start, s.current_period_end,
             (SELECT COUNT(*) FROM user_property_reveals r WHERE r.user_id = u.id) AS reveals,
             COALESCE(c.plan_credits, 0) + COALESCE(c.topup_credits, 0) AS credits_left,
             (SELECT GROUP_CONCAT(l.step) FROM trial_email_log l WHERE l.user_id = u.id) AS sent_steps,
             (SELECT MAX(l.sent_at) FROM trial_email_log l WHERE l.user_id = u.id) AS last_sent_at
      FROM user_plan_subscriptions s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN user_credits c ON c.user_id = u.id
      WHERE s.plan_id = ?
        AND s.status IN ('active', 'expired')
        AND s.current_period_start IS NOT NULL
        AND s.current_period_end IS NOT NULL
        AND s.current_period_end >= ?
        AND u.email IS NOT NULL AND u.email <> ''
        AND COALESCE(u.email_notifications_on, 1) = 1
        AND COALESCE(u.is_test_user, 0) = 0
        AND COALESCE(u.blocked, 0) = 0
    `,
    args: [TRIAL_PLAN_ID, oldestEnd.toISOString()],
  });

  return result.rows.map((row) => {
    const r = row as unknown as {
      user_id: string;
      email: string;
      status: string;
      current_period_start: string;
      current_period_end: string;
      reveals: number;
      credits_left: number;
      sent_steps: string | null;
      last_sent_at: string | null;
    };
    return {
      userId: r.user_id,
      email: r.email,
      status: r.status,
      trialStart: new Date(r.current_period_start),
      trialEnd: new Date(r.current_period_end),
      reveals: Number(r.reveals),
      creditsLeft: Number(r.credits_left),
      sentSteps: new Set(
        (r.sent_steps ?? "")
          .split(",")
          .filter((s): s is TrialEmailStep => STEPS.has(s)),
      ),
      lastSentAt: r.last_sent_at ? new Date(r.last_sent_at) : null,
    };
  });
}

/**
 * The list the user worked with during the trial: an activated one, or the
 * one most of their reveals came from (list access is cleared when the
 * trial expires, reveals are kept).
 */
async function loadUserList(
  userId: string,
  trialStart: Date,
): Promise<TrialEmailContext["list"]> {
  const pick = await db.execute({
    sql: `
      SELECT list_id FROM (
        SELECT a.list_id, 1000000 AS weight FROM user_list_access a WHERE a.user_id = ?
        UNION ALL
        SELECT p.list_id, COUNT(*) AS weight
        FROM user_property_reveals r JOIN properties p ON p.id = r.property_id
        WHERE r.user_id = ? GROUP BY p.list_id
      ) GROUP BY list_id ORDER BY SUM(weight) DESC LIMIT 1
    `,
    args: [userId, userId],
  });
  if (pick.rows.length === 0) return null;
  const listId = String((pick.rows[0] as unknown as { list_id: string }).list_id);

  const stats = await db.execute({
    sql: `
      SELECT l.id, l.name,
        (SELECT COUNT(*) FROM properties p
          WHERE p.list_id = l.id AND COALESCE(p.discontinued, 0) = 0
            AND NOT EXISTS (SELECT 1 FROM user_property_reveals r
                            WHERE r.user_id = ? AND r.property_id = p.id)) AS unseen,
        (SELECT COUNT(*) FROM properties p
          WHERE p.list_id = l.id AND COALESCE(p.discontinued, 0) = 0
            AND datetime(p.created_at) > datetime(?)) AS new_since_start
      FROM lists l WHERE l.id = ?
    `,
    args: [userId, trialStart.toISOString(), listId],
  });
  if (stats.rows.length === 0) return null;
  const s = stats.rows[0] as unknown as {
    id: string;
    name: string;
    unseen: number;
    new_since_start: number;
  };
  return {
    id: s.id,
    name: s.name,
    unseen: Number(s.unseen),
    newSinceStart: Number(s.new_since_start),
  };
}

/**
 * What a user got out of their trial, for the post-trial screen of the
 * dashboard. Reveals are kept when the trial ends (only list access is
 * cleared), so they come back for free with a plan on the same list.
 */
export async function getTrialSummary(
  userId: string,
  trialStart: string | null,
): Promise<{ reveals: number; list: TrialEmailContext["list"] }> {
  const start = trialStart ? new Date(trialStart) : new Date(0);
  const [count, list] = await Promise.all([
    db.execute({
      sql: "SELECT COUNT(*) AS n FROM user_property_reveals WHERE user_id = ?",
      args: [userId],
    }),
    loadUserList(userId, start),
  ]);
  return { reveals: Number(count.rows[0]?.n ?? 0), list };
}

async function loadCatalogue(): Promise<TrialEmailContext["catalogue"]> {
  const result = await db.execute(`
    SELECT COUNT(DISTINCT l.id) AS lists, COUNT(p.id) AS properties
    FROM lists l
    JOIN properties p ON p.list_id = l.id AND COALESCE(p.discontinued, 0) = 0
  `);
  const r = result.rows[0] as unknown as { lists: number; properties: number };
  return { lists: Number(r?.lists ?? 0), properties: Number(r?.properties ?? 0) };
}

async function loadSuggestedPlan(): Promise<TrialEmailContext["plan"]> {
  // The trial covers one zone, so the natural next step is Starter.
  const plan = await getPlanById("starter");
  if (!plan || !plan.active || plan.monthly_credits <= 0) return null;
  return {
    name: plan.name,
    priceCents: plan.price_cents,
    credits: plan.monthly_credits,
  };
}

export async function buildTrialEmailContext(
  c: TrialEmailCandidate,
  shared: { catalogue: TrialEmailContext["catalogue"]; plan: TrialEmailContext["plan"] },
): Promise<TrialEmailContext> {
  return {
    to: c.email,
    trialEnd: c.trialEnd,
    reveals: c.reveals,
    creditsLeft: c.creditsLeft,
    list: await loadUserList(c.userId, c.trialStart),
    catalogue: shared.catalogue,
    plan: shared.plan,
  };
}

async function markTrialEmailSent(
  userId: string,
  step: TrialEmailStep,
  now: Date,
): Promise<void> {
  await db.execute({
    sql: "INSERT OR IGNORE INTO trial_email_log (user_id, step, sent_at) VALUES (?, ?, ?)",
    args: [userId, step, now.toISOString()],
  });
}

// ─── Sweep ────────────────────────────────────────────────────────

export interface TrialEmailSweepResult {
  sent: number;
  failed: number;
  /** What was (or, with dryRun, would be) sent: step counts only, no emails. */
  planned: Partial<Record<TrialEmailStep, number>>;
}

export async function runTrialEmailSweep(
  options: {
    now?: Date;
    /** Decide and report, but neither send nor log anything. */
    dryRun?: boolean;
    send?: (step: TrialEmailStep, ctx: TrialEmailContext) => Promise<boolean>;
    /** Pause between sends (Resend allows 2 requests per second). */
    delayMs?: number;
  } = {},
): Promise<TrialEmailSweepResult> {
  const now = options.now ?? new Date();
  const send = options.send ?? sendTrialEmail;
  const delayMs = options.delayMs ?? 600;

  const candidates = await loadTrialEmailCandidates(now);
  const due = candidates
    .map((c) => ({ c, step: pickTrialEmailStep(c, now) }))
    .filter((d): d is { c: TrialEmailCandidate; step: TrialEmailStep } => d.step !== null);

  const result: TrialEmailSweepResult = { sent: 0, failed: 0, planned: {} };
  for (const { step } of due) {
    result.planned[step] = (result.planned[step] ?? 0) + 1;
  }
  if (options.dryRun || due.length === 0) return result;

  const shared = { catalogue: await loadCatalogue(), plan: await loadSuggestedPlan() };

  for (const { c, step } of due) {
    try {
      const ctx = await buildTrialEmailContext(c, shared);
      const ok = await send(step, ctx);
      if (ok) {
        // Only log on success, so a failed send is retried on the next run
        await markTrialEmailSent(c.userId, step, now);
        result.sent++;
      } else {
        result.failed++;
      }
    } catch (err) {
      console.error(`[TrialEmailJob] ${step} failed for ${c.userId}:`, err);
      result.failed++;
    }
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  }

  return result;
}

// ─── In-process job (non-serverless runtimes) ─────────────────────

const RUN_EVERY_MS = 6 * HOUR;
let intervalHandle: NodeJS.Timeout | null = null;

export function startTrialEmailJob(
  logger: { info: (msg: string) => void; error: (err: unknown) => void },
): void {
  if (intervalHandle) return;

  const tick = async () => {
    try {
      const { sent, failed } = await runTrialEmailSweep();
      if (sent > 0 || failed > 0) {
        logger.info(`[TrialEmailJob] trial emails: ${sent} sent, ${failed} failed`);
      }
    } catch (err) {
      logger.error(err);
    }
  };

  tick();
  intervalHandle = setInterval(tick, RUN_EVERY_MS);
}

export function stopTrialEmailJob(): void {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
