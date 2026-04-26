#!/usr/bin/env node
/**
 * Eatalyft Redis — Init Script
 *
 *   1. Verify connection
 *   2. Echo key prefix + flag matrix
 *   3. Pre-warm static caches (airports, service catalogues — placeholder data
 *      for now; replace with real bootstrap data when each vertical wires in)
 *   4. Touch BullMQ queue handles so they appear in the dashboard
 *
 * Run:  npm run redis:init
 */

require("dotenv/config");

async function main() {
  // Lazy require so we get the compiled or transpiled module.
  const { tsImport } = require("tsx/esm/api");
  const mod = await tsImport("../src/lib/redis/index.ts", __filename);
  const flightsMod = await tsImport("../src/lib/redis/services/flights.ts", __filename);
  const homeservicesMod = await tsImport("../src/lib/redis/services/homeservices.ts", __filename);

  const { isRedisConfigured, pingRedis, KEY_PREFIX, REDIS_FLAGS, queues } = mod;

  if (!isRedisConfigured()) {
    console.error("✗ REDIS_URL is not set. Aborting.");
    process.exit(1);
  }

  const latency = await pingRedis();
  if (latency === null) {
    console.error("✗ Redis ping failed.");
    process.exit(1);
  }
  console.log(`✅ Redis connected (ping ${latency}ms)`);
  console.log(`✅ Key prefix: ${KEY_PREFIX}`);

  console.log("✅ Feature flags:");
  for (const [k, v] of Object.entries(REDIS_FLAGS)) {
    console.log(`     ${v ? "ON " : "off"}  ${k}`);
  }

  // Pre-warm sample airport data
  const airportSeed = [
    { iata: "DLA", name: "Douala International", city: "Douala", country: "Cameroon" },
    { iata: "NSI", name: "Yaoundé Nsimalen", city: "Yaoundé", country: "Cameroon" },
    { iata: "GOU", name: "Garoua International", city: "Garoua", country: "Cameroon" },
    { iata: "MVR", name: "Salak Airport", city: "Maroua", country: "Cameroon" },
    { iata: "CDG", name: "Paris Charles de Gaulle", city: "Paris", country: "France" },
    { iata: "LHR", name: "London Heathrow", city: "London", country: "UK" },
    { iata: "JFK", name: "John F. Kennedy", city: "New York", country: "USA" },
    { iata: "DXB", name: "Dubai International", city: "Dubai", country: "UAE" },
  ];
  for (const a of airportSeed) {
    await flightsMod.setAirportPrefix(a.iata, [a]);
    await flightsMod.setAirportPrefix(a.city.slice(0, 3), [a]);
  }
  console.log(`✅ Static data pre-warmed: airports (${airportSeed.length} entries)`);

  // Pre-warm a baseline service catalogue placeholder
  const homeServiceCategories = ["plumbing", "electrical", "cleaning", "ac_repair", "painting", "moving"];
  for (const c of homeServiceCategories) {
    await homeservicesMod.getOrFetchCatalogue(c, async () => []);
  }
  console.log(`✅ Static data pre-warmed: service catalogue (${homeServiceCategories.length} categories)`);

  // Touch each well-known queue so it shows up in BullBoard dashboards.
  const sampleQueues = ["notifications", "settlements", "surge", "analytics", "flights:holdexpiry"];
  for (const q of sampleQueues) {
    try {
      await queues.getQueueStats(q);
    } catch {
      /* noop */
    }
  }
  console.log(`✅ Queues touched: ${sampleQueues.join(", ")}`);

  console.log("✅ Redis ready for Eatalyft");
  process.exit(0);
}

main().catch((err) => {
  console.error("✗ Init failed:", err);
  process.exit(1);
});
