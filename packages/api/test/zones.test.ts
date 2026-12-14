// Public zone catalogue and "avísame" alerts from visitors without an account.
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import { closeDb, createList, db, initDb, insertRaw, resetData } from "./helpers.js";

const zones = await import("../src/services/zoneService.js");
const { publicRoutes } = await import("../src/routes/public.js");

const NOW = new Date("2026-12-15T09:00:00.000Z");
const DAY = 864e5;
const daysAgo = (n: number) =>
  new Date(NOW.getTime() - n * DAY).toISOString().replace("T", " ").slice(0, 19);

before(initDb);
after(closeDb);
beforeEach(async () => {
  await resetData();
  await db.execute("DELETE FROM zone_alerts");
  zones.clearPublicZonesCache();
});

describe("getPublicZones", () => {
  test("aggregates active properties and the last 30 days, biggest first", async () => {
    const small = await createList("Maresme");
    const big = await createList("Madrid");
    await createList("Vacía"); // no properties: not shown
    await insertRaw(small, "https://x/1", "600000001", daysAgo(5));
    await insertRaw(small, "https://x/2", "600000002", daysAgo(60));
    await insertRaw(small, "https://x/3", "600000003", daysAgo(2), 1); // withdrawn
    for (let i = 0; i < 3; i++) {
      await insertRaw(big, `https://y/${i}`, `61000000${i}`, daysAgo(40));
    }

    const result = await zones.getPublicZones(NOW);
    assert.deepEqual(result.totals, { zones: 2, properties: 5 });
    assert.deepEqual(
      result.zones.map((z) => [z.name, z.properties, z.newLast30Days]),
      [
        ["Madrid", 3, 0],
        ["Maresme", 2, 1],
      ],
    );
  });

  test("exposes no ids, phones or URLs", async () => {
    const list = await createList("Maresme");
    await insertRaw(list, "https://x/secret", "699999999", daysAgo(1));
    const json = JSON.stringify(await zones.getPublicZones(NOW));
    assert.doesNotMatch(json, /699999999|secret|"id"/);
    assert.doesNotMatch(json, new RegExp(list));
  });
});

describe("zone alerts", () => {
  test("same email and zone, whatever the case or accents, is stored once", async () => {
    assert.equal(zones.zoneKey("  Sant   Cugat del Vallès "), "sant cugat del valles");
    const first = await zones.addZoneAlert({ email: "A@Example.com", zone: "Sant Cugat del Vallès" });
    const again = await zones.addZoneAlert({ email: "a@example.com", zone: "sant cugat del valles" });
    assert.deepEqual([first.created, again.created], [true, false]);
    await zones.addZoneAlert({ email: "b@example.com", zone: "Sant  Cugat del Valles" });

    const [demand] = await zones.getZoneDemand();
    assert.equal(demand.zoneKey, "sant cugat del valles");
    assert.equal(demand.pending, 2);
    assert.deepEqual(demand.pendingEmails.sort(), ["a@example.com", "b@example.com"]);
  });

  test("notify emails the pending ones once and retries failures", async () => {
    const list = await createList("Sant Cugat");
    await insertRaw(list, "https://z/1", "600000009", daysAgo(1));
    await zones.addZoneAlert({ email: "ok@example.com", zone: "Sant Cugat" });
    await zones.addZoneAlert({ email: "bounce@example.com", zone: "Sant Cugat" });

    const sent: string[] = [];
    const send = async (to: string, info: { name: string; properties: number }) => {
      assert.deepEqual(info, { name: "Sant Cugat", properties: 1 });
      sent.push(to);
      return to !== "bounce@example.com";
    };
    const first = await zones.notifyZoneAlerts({ zoneKey: "sant cugat", listId: list, send, delayMs: 0 });
    assert.deepEqual(first, { sent: 1, failed: 1 });

    sent.length = 0;
    await zones.notifyZoneAlerts({ zoneKey: "sant cugat", listId: list, send, delayMs: 0 });
    assert.deepEqual(sent, ["bounce@example.com"]);

    const missing = await zones.notifyZoneAlerts({ zoneKey: "sant cugat", listId: "nope", send, delayMs: 0 });
    assert.deepEqual(missing, { error: "list_not_found" });
  });

  test("retention: 30 days after notifying, 12 months if never notified", async () => {
    await zones.addZoneAlert({ email: "old@example.com", zone: "Lleida", now: new Date(NOW.getTime() - 400 * DAY) });
    await zones.addZoneAlert({ email: "recent@example.com", zone: "Lleida", now: new Date(NOW.getTime() - 10 * DAY) });
    await zones.addZoneAlert({ email: "told@example.com", zone: "Girona", now: new Date(NOW.getTime() - 60 * DAY) });
    await db.execute({
      sql: "UPDATE zone_alerts SET notified_at = ? WHERE email = 'told@example.com'",
      args: [new Date(NOW.getTime() - 31 * DAY).toISOString()],
    });

    assert.equal(await zones.purgeOldZoneAlerts(NOW), 2);
    const left = await db.execute("SELECT email FROM zone_alerts");
    assert.deepEqual(left.rows.map((r) => r.email), ["recent@example.com"]);
  });
});

describe("public routes", () => {
  async function app() {
    const fastify = Fastify();
    await fastify.register(rateLimit, { max: 100, timeWindow: "1 minute" });
    await fastify.register(publicRoutes, { prefix: "/api/public" });
    await fastify.ready();
    return fastify;
  }
  const valid = { email: "agente@example.com", zone: "Lleida", consent: true };
  const post = (fastify: Awaited<ReturnType<typeof app>>, payload: object, ip = "1.1.1.1") =>
    fastify.inject({
      method: "POST",
      url: "/api/public/zone-alerts",
      payload,
      headers: { "x-real-ip": ip },
    });

  test("GET /zones is cacheable and needs no token", async () => {
    const fastify = await app();
    const res = await fastify.inject({ method: "GET", url: "/api/public/zones" });
    assert.equal(res.statusCode, 200);
    assert.match(String(res.headers["cache-control"]), /s-maxage=3600/);
    assert.deepEqual(res.json().data.totals, { zones: 0, properties: 0 });
    await fastify.close();
  });

  test("an alert needs a valid email, a zone and consent", async () => {
    const fastify = await app();
    assert.equal((await post(fastify, { ...valid, consent: false })).statusCode, 400);
    assert.equal((await post(fastify, { ...valid, email: "nope" })).statusCode, 400);
    assert.equal((await post(fastify, { ...valid, zone: " " })).statusCode, 400);
    assert.equal((await post(fastify, valid)).statusCode, 201);
    // Repeated: same answer, still one row
    assert.equal((await post(fastify, valid)).statusCode, 201);
    const rows = await db.execute("SELECT COUNT(*) AS n FROM zone_alerts");
    assert.equal(Number(rows.rows[0].n), 1);
    await fastify.close();
  });

  test("the honeypot answers 201 and stores nothing", async () => {
    const fastify = await app();
    const res = await post(fastify, { ...valid, website: "http://spam" }, "2.2.2.2");
    assert.equal(res.statusCode, 201);
    const rows = await db.execute("SELECT COUNT(*) AS n FROM zone_alerts");
    assert.equal(Number(rows.rows[0].n), 0);
    await fastify.close();
  });

  test("at most 5 alerts per hour from one IP", async () => {
    const fastify = await app();
    for (let i = 0; i < 5; i++) {
      const res = await post(fastify, { ...valid, zone: `Zona ${i}` }, "3.3.3.3");
      assert.equal(res.statusCode, 201);
    }
    assert.equal((await post(fastify, { ...valid, zone: "Zona 6" }, "3.3.3.3")).statusCode, 429);
    assert.equal((await post(fastify, { ...valid, zone: "Zona 6" }, "4.4.4.4")).statusCode, 201);
    await fastify.close();
  });
});
