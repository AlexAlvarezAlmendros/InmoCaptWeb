// Trial email sequence: which step goes out when, to whom, and only once.
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { closeDb, createList, db, initDb, insertRaw } from "./helpers.js";

const job = await import("../src/services/trialEmailJob.js");
const { previewTrialEmail } = await import("../src/services/emailService.js");
type Step = import("../src/services/emailService.js").TrialEmailStep;
type Ctx = import("../src/services/emailService.js").TrialEmailContext;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = new Date("2026-12-15T09:00:00.000Z");

function candidate(
  overrides: Partial<import("../src/services/trialEmailJob.js").TrialEmailCandidate> & {
    startedAgo: number;
  },
) {
  const trialStart = new Date(NOW.getTime() - overrides.startedAgo);
  return {
    userId: "u",
    email: "u@example.com",
    status: "active",
    trialStart,
    trialEnd: new Date(trialStart.getTime() + 7 * DAY),
    reveals: 0,
    creditsLeft: 3,
    sentSteps: new Set<Step>(),
    lastSentAt: null,
    ...overrides,
  };
}

describe("pickTrialEmailStep", () => {
  test("nothing during the first hours", () => {
    assert.equal(job.pickTrialEmailStep(candidate({ startedAgo: 2 * HOUR }), NOW), null);
  });

  test("day 1 without contacts → activation", () => {
    assert.equal(
      job.pickTrialEmailStep(candidate({ startedAgo: 22 * HOUR }), NOW),
      "activation",
    );
  });

  test("activation is not sent once the user has revealed a contact", () => {
    assert.equal(
      job.pickTrialEmailStep(
        candidate({ startedAgo: 22 * HOUR, reveals: 1, creditsLeft: 2 }),
        NOW,
      ),
      null,
    );
  });

  test("activation window closes after day 4", () => {
    assert.equal(job.pickTrialEmailStep(candidate({ startedAgo: 4.2 * DAY }), NOW), null);
  });

  test("credits used up → credits_used", () => {
    assert.equal(
      job.pickTrialEmailStep(
        candidate({ startedAgo: 1 * DAY, reveals: 3, creditsLeft: 0 }),
        NOW,
      ),
      "credits_used",
    );
  });

  test("credits_used waits 12 hours after sign-up", () => {
    assert.equal(
      job.pickTrialEmailStep(
        candidate({ startedAgo: 3 * HOUR, reveals: 3, creditsLeft: 0 }),
        NOW,
      ),
      null,
    );
  });

  test("last 2.5 days → ending, whatever the credits", () => {
    assert.equal(
      job.pickTrialEmailStep(
        candidate({ startedAgo: 5 * DAY, reveals: 3, creditsLeft: 0 }),
        NOW,
      ),
      "ending",
    );
    assert.equal(job.pickTrialEmailStep(candidate({ startedAgo: 5 * DAY }), NOW), "ending");
  });

  test("after the end → ended, then winback", () => {
    assert.equal(
      job.pickTrialEmailStep(candidate({ startedAgo: 8 * DAY, status: "expired" }), NOW),
      "ended",
    );
    assert.equal(
      job.pickTrialEmailStep(candidate({ startedAgo: 12 * DAY, status: "expired" }), NOW),
      "winback",
    );
    assert.equal(
      job.pickTrialEmailStep(candidate({ startedAgo: 17 * DAY, status: "expired" }), NOW),
      null,
    );
  });

  test("an expired row still marked active is treated as ended", () => {
    assert.equal(job.pickTrialEmailStep(candidate({ startedAgo: 7.5 * DAY }), NOW), "ended");
  });

  test("a canceled row gets nothing", () => {
    assert.equal(
      job.pickTrialEmailStep(candidate({ startedAgo: 8 * DAY, status: "canceled" }), NOW),
      null,
    );
  });

  test("each step only once", () => {
    assert.equal(
      job.pickTrialEmailStep(
        candidate({ startedAgo: 22 * HOUR, sentSteps: new Set<Step>(["activation"]) }),
        NOW,
      ),
      null,
    );
  });

  test("at least 36 hours between two emails", () => {
    const c = candidate({
      startedAgo: 5 * DAY,
      lastSentAt: new Date(NOW.getTime() - 24 * HOUR),
      sentSteps: new Set<Step>(["credits_used"]),
    });
    assert.equal(job.pickTrialEmailStep(c, NOW), null);
    assert.equal(
      job.pickTrialEmailStep({ ...c, lastSentAt: new Date(NOW.getTime() - 37 * HOUR) }, NOW),
      "ending",
    );
  });

  test("a user skipped for days gets the current step, not an old one", () => {
    // Never got activation; now in the last days of the trial
    assert.equal(job.pickTrialEmailStep(candidate({ startedAgo: 6 * DAY }), NOW), "ending");
  });
});

describe("runTrialEmailSweep", () => {
  let listId: string;
  const sent: Array<{ step: Step; ctx: Ctx }> = [];
  const send = async (step: Step, ctx: Ctx) => {
    sent.push({ step, ctx });
    return true;
  };

  async function addTrialUser(opts: {
    id: string;
    startedAgo: number;
    status?: string;
    planId?: string;
    credits?: number;
    notifications?: 0 | 1;
    testUser?: 0 | 1;
    blocked?: 0 | 1;
  }) {
    const start = new Date(NOW.getTime() - opts.startedAgo);
    const end = new Date(start.getTime() + 7 * DAY);
    await db.execute({
      sql: `INSERT INTO users (id, email, email_notifications_on, is_test_user, blocked, trial_used)
            VALUES (?, ?, ?, ?, ?, 1)`,
      args: [opts.id, `${opts.id.replace("|", "-")}@example.com`, opts.notifications ?? 1,
             opts.testUser ?? 0, opts.blocked ?? 0],
    });
    await db.execute({
      sql: `INSERT INTO user_plan_subscriptions
              (id, user_id, plan_id, status, current_period_start, current_period_end)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [`sub-${opts.id}`, opts.id, opts.planId ?? "trial", opts.status ?? "active",
             start.toISOString(), end.toISOString()],
    });
    await db.execute({
      sql: "INSERT INTO user_credits (user_id, plan_credits, topup_credits) VALUES (?, ?, 0)",
      args: [opts.id, opts.credits ?? 3],
    });
    return start;
  }

  async function revealN(userId: string, n: number) {
    for (let i = 0; i < n; i++) {
      const pid = await insertRaw(listId, `https://x/${userId}/${i}`, "600000000",
                                  "2026-12-01 10:00:00");
      await db.execute({
        sql: "INSERT INTO user_property_reveals (user_id, property_id) VALUES (?, ?)",
        args: [userId, pid],
      });
    }
  }

  before(initDb);
  after(closeDb);

  beforeEach(async () => {
    sent.length = 0;
    for (const table of [
      "trial_email_log", "user_property_reveals", "user_list_access", "user_credits",
      "user_plan_subscriptions", "properties", "lists",
    ]) {
      await db.execute(`DELETE FROM ${table}`);
    }
    await db.execute("DELETE FROM users WHERE id LIKE 'auth0|t-%'");
    listId = await createList("Maresme");
    // Some stock in the list, one of them added after the trials started
    for (let i = 0; i < 5; i++) {
      await insertRaw(listId, `https://stock/${i}`, "600000001", "2026-11-01 10:00:00");
    }
    await insertRaw(listId, "https://stock/new", "600000002", "2026-12-14 08:00:00");
  });

  test("sends the due step once, with the user's numbers", async () => {
    await addTrialUser({ id: "auth0|t-quiet", startedAgo: 22 * HOUR });
    await addTrialUser({ id: "auth0|t-burnt", startedAgo: 30 * HOUR, credits: 0 });
    await revealN("auth0|t-burnt", 3);

    const first = await job.runTrialEmailSweep({ now: NOW, send, delayMs: 0 });
    assert.deepEqual(first, {
      sent: 2,
      failed: 0,
      planned: { activation: 1, credits_used: 1 },
    });

    const burnt = sent.find((s) => s.step === "credits_used")!;
    assert.equal(burnt.ctx.reveals, 3);
    assert.equal(burnt.ctx.list?.name, "Maresme");
    // 6 stock + 3 revealed by this user → 6 unseen
    assert.equal(burnt.ctx.list?.unseen, 6);
    assert.equal(burnt.ctx.plan?.name, "Starter");

    // Running again the same day sends nothing
    sent.length = 0;
    const second = await job.runTrialEmailSweep({ now: NOW, send, delayMs: 0 });
    assert.equal(second.sent, 0);
    assert.equal(sent.length, 0);
  });

  test("skips opted-out, test, blocked and paid users", async () => {
    await addTrialUser({ id: "auth0|t-optout", startedAgo: 22 * HOUR, notifications: 0 });
    await addTrialUser({ id: "auth0|t-test", startedAgo: 22 * HOUR, testUser: 1 });
    await addTrialUser({ id: "auth0|t-blocked", startedAgo: 22 * HOUR, blocked: 1 });
    await addTrialUser({ id: "auth0|t-paid", startedAgo: 22 * HOUR, planId: "starter" });

    const result = await job.runTrialEmailSweep({ now: NOW, send, delayMs: 0 });
    assert.equal(result.sent, 0);
    assert.equal(sent.length, 0);
  });

  test("ignores trials that ended long ago", async () => {
    await addTrialUser({ id: "auth0|t-old", startedAgo: 60 * DAY, status: "expired" });
    const result = await job.runTrialEmailSweep({ now: NOW, send, delayMs: 0 });
    assert.equal(result.sent, 0);
  });

  test("dry run reports without sending or logging", async () => {
    await addTrialUser({ id: "auth0|t-dry", startedAgo: 22 * HOUR });
    const result = await job.runTrialEmailSweep({ now: NOW, send, delayMs: 0, dryRun: true });
    assert.deepEqual(result.planned, { activation: 1 });
    assert.equal(result.sent, 0);
    assert.equal(sent.length, 0);
    const logged = await db.execute("SELECT COUNT(*) AS n FROM trial_email_log");
    assert.equal(Number(logged.rows[0].n), 0);
  });

  test("a failed send is retried on the next run", async () => {
    await addTrialUser({ id: "auth0|t-retry", startedAgo: 22 * HOUR });
    const failing = await job.runTrialEmailSweep({
      now: NOW, delayMs: 0, send: async () => false,
    });
    assert.deepEqual([failing.sent, failing.failed], [0, 1]);
    const retry = await job.runTrialEmailSweep({ now: NOW, send, delayMs: 0 });
    assert.equal(retry.sent, 1);
  });

  test("trial summary for the post-trial screen", async () => {
    const start = await addTrialUser({
      id: "auth0|t-summary", startedAgo: 9 * DAY, status: "expired", credits: 0,
    });
    await revealN("auth0|t-summary", 2);
    const summary = await job.getTrialSummary("auth0|t-summary", start.toISOString());
    assert.equal(summary.reveals, 2);
    assert.equal(summary.list?.name, "Maresme");
    assert.equal(summary.list?.newSinceStart, 1);

    const empty = await job.getTrialSummary("auth0|nobody", null);
    assert.deepEqual(empty, { reveals: 0, list: null });
  });

  test("new properties since the trial started are counted", async () => {
    await addTrialUser({ id: "auth0|t-end", startedAgo: 5 * DAY, credits: 0 });
    await revealN("auth0|t-end", 3);
    await job.runTrialEmailSweep({ now: NOW, send, delayMs: 0 });
    assert.equal(sent[0].step, "ending");
    // Only the property added on 2026-12-14 is newer than the trial start
    assert.equal(sent[0].ctx.list?.newSinceStart, 1);
  });
});

describe("trial email content", () => {
  const base: Ctx = {
    to: "a@example.com",
    trialEnd: new Date("2026-12-19T16:47:00.000Z"),
    reveals: 3,
    creditsLeft: 0,
    list: { id: "l1", name: "Maresme <b>", unseen: 497, newSinceStart: 12 },
    catalogue: { lists: 79, properties: 18000 },
    plan: { name: "Starter", priceCents: 2900, credits: 30 },
  };
  const steps: Step[] = ["activation", "credits_used", "ending", "ended", "winback"];

  for (const step of steps) {
    test(`${step}: no undefined, NaN or raw HTML from data`, () => {
      for (const ctx of [base, { ...base, list: null, plan: null, reveals: 0, creditsLeft: 3 }]) {
        const { subject, text, html } = previewTrialEmail(step, ctx);
        for (const part of [subject, text, html]) {
          assert.doesNotMatch(part, /undefined|NaN|null/);
        }
        assert.doesNotMatch(html, /<b>/);
        assert.match(html, /utm_campaign=trial_/);
      }
    });
  }

  test("credits_used shows price per contact and the trial end date", () => {
    const { html } = previewTrialEmail("credits_used", base);
    assert.match(html, /30 contactos al mes por 29 €/);
    assert.match(html, /unos 0,97 € por contacto/);
    assert.match(html, /19 de diciembre/);
  });
});
