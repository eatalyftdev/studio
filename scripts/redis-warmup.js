#!/usr/bin/env node
/**
 * Eatalyft Redis — Warm-Up
 *
 * Pre-populates critical caches after deploy:
 *   - Bus schedules for the next 7 days (placeholder fetcher)
 *   - Top 50 restaurant menus per city (placeholder fetcher)
 *   - Top 20 hotel listings per city (placeholder fetcher)
 *   - Service catalogue for all home-service categories
 *   - Surge multipliers (initialised to 1.0 per zone)
 *
 * The placeholder fetchers return empty data — wire them to your real
 * Firestore/PostgreSQL queries when each vertical's API is finalised.
 *
 * Run:  npm run redis:warmup
 */

require("dotenv/config");

async function main() {
  const { tsImport } = require("tsx/esm/api");
  const mod = await tsImport("../src/lib/redis/index.ts", __filename);
  const bus = await tsImport("../src/lib/redis/services/bus.ts", __filename);
  const food = await tsImport("../src/lib/redis/services/food.ts", __filename);
  const hotel = await tsImport("../src/lib/redis/services/hotel.ts", __filename);
  const homeservices = await tsImport(
    "../src/lib/redis/services/homeservices.ts",
    __filename,
  );
  const rides = await tsImport("../src/lib/redis/services/rides.ts", __filename);

  const { isRedisConfigured } = mod;
  if (!isRedisConfigured()) {
    console.error("✗ REDIS_URL is not set");
    process.exit(1);
  }

  const cities = ["douala", "yaounde", "bafoussam", "garoua", "bamenda"];
  const zones = cities.flatMap((c) => [`${c}_north`, `${c}_south`, `${c}_central`]);

  // 1. Bus schedules — next 7 days for sample routes
  const today = new Date();
  for (const c1 of cities) {
    for (const c2 of cities) {
      if (c1 === c2) continue;
      const routeId = `${c1}-${c2}`;
      for (let d = 0; d < 7; d++) {
        const date = new Date(today);
        date.setUTCDate(today.getUTCDate() + d);
        const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
        await bus.getOrFetchSchedule(routeId, key, async () => []);
      }
    }
  }
  console.log("✅ Bus schedules pre-warmed (next 7 days)");

  // 2. Restaurants per zone
  for (const z of zones) {
    await food.getOrFetchRestaurants(z, "popular", async () => []);
    await food.getOrFetchFeatured(z, async () => []);
  }
  console.log(`✅ Restaurant feeds pre-warmed (${zones.length} zones)`);

  // 3. Hotels per city
  for (const c of cities) {
    await hotel.getOrFetchListings(c, "popular", 1, async () => []);
  }
  console.log(`✅ Hotel listings pre-warmed (${cities.length} cities)`);

  // 4. Home service catalogues
  for (const cat of ["plumbing", "electrical", "cleaning", "ac_repair", "painting", "moving"]) {
    await homeservices.getOrFetchCatalogue(cat, async () => []);
  }
  console.log("✅ Home-service catalogues pre-warmed");

  // 5. Default surge multipliers
  for (const z of zones) {
    await rides.setSurge(z, 1);
  }
  console.log(`✅ Default surge multipliers seeded (${zones.length} zones @ 1.0)`);

  console.log("✅ Warm-up complete");
  process.exit(0);
}

main().catch((err) => {
  console.error("✗ warm-up failed:", err);
  process.exit(1);
});
