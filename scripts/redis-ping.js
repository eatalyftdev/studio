#!/usr/bin/env node
/**
 * Eatalyft Redis — Ping
 *
 *   - Connects using REDIS_URL
 *   - Echoes ping latency, key prefix, server version, key count
 *   - Exits 0 on success, 1 on failure
 *
 * Run:  npm run redis:ping
 */

require("dotenv/config");

async function main() {
  const { tsImport } = require("tsx/esm/api");
  const { isRedisConfigured, getRedis, pingRedis, KEY_PREFIX, closeRedis } =
    await tsImport("../src/lib/redis/index.ts", __filename);

  if (!isRedisConfigured()) {
    console.error("✗ REDIS_URL is not set");
    process.exit(1);
  }

  const latency = await pingRedis();
  if (latency === null) {
    console.error("✗ ping failed");
    process.exit(1);
  }

  const r = getRedis();
  if (!r) {
    console.error("✗ no client available");
    process.exit(1);
  }

  let serverVersion = "?";
  try {
    const info = await r.info("server");
    const m = info.match(/redis_version:(\S+)/);
    if (m) serverVersion = m[1];
  } catch {
    /* noop */
  }
  let dbsize = 0;
  try {
    dbsize = await r.dbsize();
  } catch {
    /* noop */
  }

  console.log("✅ Redis OK");
  console.log(`     latency:    ${latency} ms`);
  console.log(`     keyPrefix:  ${KEY_PREFIX}`);
  console.log(`     version:    ${serverVersion}`);
  console.log(`     keyCount:   ${dbsize}`);

  await closeRedis();
  process.exit(0);
}

main().catch((err) => {
  console.error("✗ ping crashed:", err);
  process.exit(1);
});
