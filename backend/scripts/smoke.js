// Exercise the actual production entry point with no store, cloud or payment credentials.
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const net = require("node:net");
const { setTimeout: delay } = require("node:timers/promises");
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");

async function freePort() {
  const server = net.createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return String(port);
}

async function smoke() {
  const docker = process.argv.includes("--docker");
  const name = "store-check-" + randomUUID();
  const db = await MongoMemoryReplSet.create({
    binary: { version: "7.0.24" },
    replSet: {
      args: [
        "--nounixsocket",
        "--wiredTigerCacheSizeGB",
        "0.3",
        "--setParameter",
        "diagnosticDataCollectionEnabled=false",
      ],
    },
  });
  let child;
  try {
    const settings = {
      PORT: await freePort(),
      JWT_SECRET: randomUUID(),
      MONGO_URI: db.getUri("staging_check"),
      NODE_ENV: "production",
      DOTENV_CONFIG_PATH: ".env.disabled-" + name,
      RAZORPAY_KEY_ID: "",
      RAZORPAY_KEY_SECRET: "",
      RAZORPAY_WEBHOOK_SECRET: "",
      TRUST_PROXY_HOPS: "",
    };
    const args = [
      "run",
      "--rm",
      "--network",
      "host",
      "--name",
      name,
      ...Object.keys(settings).flatMap((k) => ["-e", k]),
      "vasundhara-check",
    ];
    child = spawn(
      docker ? "docker" : process.execPath,
      docker ? args : ["server.js"],
      {
        env: { ...process.env, ...settings },
        stdio: "inherit",
      },
    );
    await once(child, "spawn");
    const base = "http://127.0.0.1:" + settings.PORT;
    const get = (path) =>
      fetch(base + path, { signal: AbortSignal.timeout(3000) });
    let ready;
    for (let attempt = 0; attempt < 100; attempt++) {
      if (child.exitCode !== null) throw Error("Store exited before startup");
      ready = await get("/health").catch(() => null);
      if (ready?.ok) break;
      await delay(300);
    }
    assert.ok(ready?.ok, "Database readiness timed out");
    assert.deepEqual(await ready.json(), { connected: true, checkout: false });
    const files = new Set();
    for (const page of [
      "/",
      "/shop.html",
      "/cart.html",
      "/product.html",
      "/login.html",
      "/signup.html",
      "/orders.html",
      "/profile.html",
      "/admin.html",
      "/admin-orders.html",
      "/admin-dashboard.html",
      "/contact.html",
      "/about.html",
    ]) {
      const res = await get(page);
      assert.equal(res.status, 200, page);
      const html = await res.text();
      assert.match(html, /<!doctype html>/i);
      for (const [, asset] of html.matchAll(
        /(?:src|href)="((?:js|css|images)\/[^"]+)"/g,
      ))
        files.add(asset);
    }
    assert.ok(files.has("js/products.js") && files.has("css/style.css"));
    for (const file of files) {
      const res = await get("/" + file);
      assert.equal(res.status, 200, file);
      assert.ok((await res.arrayBuffer()).byteLength > 0, file);
    }
    assert.deepEqual(await (await get("/products")).json(), []);
    for (const path of ["/.env", "/backend/server.js", "/package.json"])
      assert.equal((await get(path)).status, 404);
    console.log(
      "Startup, storefront, assets, isolated catalogue and private file checks passed.",
    );
  } finally {
    if (docker && child?.pid)
      spawnSync("docker", ["rm", "-f", name], { timeout: 10000 });
    if (child?.pid && child.exitCode === null) child.kill();
    await db.stop();
  }
}
smoke().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
