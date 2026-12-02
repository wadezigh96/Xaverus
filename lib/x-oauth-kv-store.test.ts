import test from "node:test";
import assert from "node:assert/strict";
import {getAddress} from "viem";
import {
  createKvOAuthStateStore,
  type OAuthStateKvClient,
} from "./x-oauth-kv-store.ts";
import {
  createKvOAuthStateStoreFromEnv,
  getOAuthStateStore,
  OAUTH_STATE_TTL_MS,
  resetOAuthStateStore,
} from "./x-oauth.ts";

const WALLET = "0xfceafec082f9e8b17cdb51f33c3d5c9759a25e03";

/**
 * A stub KV client: an in-memory map with TTLs, JSON round-tripping
 * values the way Upstash does. `now` is injectable so tests can move
 * time forward and watch entries expire, without waiting. No test
 * talks to live KV.
 */
function createStubKvClient(now: () => number) {
  type Record = {value: unknown; expiresAt: number};
  const records = new Map<string, Record>();
  const sets: {key: string; value: unknown; ex: number}[] = [];
  const client: OAuthStateKvClient & {
    sets: typeof sets;
    /** Plant a raw value, bypassing save: used to simulate corrupt KV data. */
    plantRaw(key: string, value: unknown): void;
  } = {
    sets,
    async set(key, value, opts) {
      sets.push({key, value, ex: opts.ex});
      records.set(key, {
        value: JSON.parse(JSON.stringify(value)),
        expiresAt: now() + opts.ex * 1000,
      });
      return "OK";
    },
    async getdel<T>(key: string): Promise<T | null> {
      const record = records.get(key);
      records.delete(key);
      if (!record) return null;
      if (now() >= record.expiresAt) return null;
      return JSON.parse(JSON.stringify(record.value)) as T;
    },
    plantRaw(key, value) {
      records.set(key, {value, expiresAt: Number.POSITIVE_INFINITY});
    },
  };
  return client;
}

test("KV OAuth state store: save/consume round-trip", async () => {
  let now = 1_000_000;
  const kv = createStubKvClient(() => now);
  const store = createKvOAuthStateStore(kv, {ttlMs: OAUTH_STATE_TTL_MS, now: () => now});
  await store.save("state-1", {wallet: WALLET, codeVerifier: "verifier-1", createdAt: now});
  const entry = await store.consume("state-1");
  // The wallet comes back checksummed: the store normalizes what it reads.
  assert.equal(entry?.wallet, getAddress(WALLET));
  assert.equal(entry?.codeVerifier, "verifier-1");
  assert.equal(entry?.createdAt, now);
});

test("saving writes the entry under the namespaced key with a ten-minute expiry", async () => {
  const kv = createStubKvClient(() => 1_000_000);
  const store = createKvOAuthStateStore(kv, {ttlMs: OAUTH_STATE_TTL_MS});
  await store.save("state-1", {wallet: WALLET, codeVerifier: "verifier-1", createdAt: 1_000_000});
  assert.equal(kv.sets.length, 1);
  assert.equal(kv.sets[0].key, "xaverus:oauth:state-1");
  assert.equal(kv.sets[0].ex, 600);
  assert.deepEqual(kv.sets[0].value, {wallet: WALLET, codeVerifier: "verifier-1", createdAt: 1_000_000});
});

test("consuming is single-use: the second consume finds nothing", async () => {
  const kv = createStubKvClient(() => 1_000_000);
  const store = createKvOAuthStateStore(kv, {ttlMs: OAUTH_STATE_TTL_MS, now: () => 1_000_000});
  await store.save("state-1", {wallet: WALLET, codeVerifier: "verifier-1", createdAt: 1_000_000});
  assert.ok(await store.consume("state-1"));
  assert.equal(await store.consume("state-1"), undefined);
});

test("unknown state consumes to nothing", async () => {
  const kv = createStubKvClient(() => 1_000_000);
  const store = createKvOAuthStateStore(kv, {ttlMs: OAUTH_STATE_TTL_MS});
  assert.equal(await store.consume("never-saved"), undefined);
});

test("an entry past its KV expiry consumes to nothing", async () => {
  let now = 1_000_000;
  const kv = createStubKvClient(() => now);
  const store = createKvOAuthStateStore(kv, {ttlMs: OAUTH_STATE_TTL_MS, now: () => now});
  await store.save("state-1", {wallet: WALLET, codeVerifier: "verifier-1", createdAt: now});
  now += 601 * 1000;
  assert.equal(await store.consume("state-1"), undefined);
});

test("a corrupt value fails loudly naming the key, never silently as missing", async () => {
  const corruptValues: unknown[] = [
    "not-an-object",
    {wallet: "not-an-address", codeVerifier: "v", createdAt: 1_000_000},
    {wallet: WALLET, codeVerifier: "", createdAt: 1_000_000},
    {wallet: WALLET, codeVerifier: "v", createdAt: "yesterday"},
    {wallet: WALLET, codeVerifier: "v", createdAt: -5},
    {wallet: WALLET, codeVerifier: "v"},
  ];
  for (const [i, value] of corruptValues.entries()) {
    const kv = createStubKvClient(() => 1_000_000);
    const store = createKvOAuthStateStore(kv, {ttlMs: OAUTH_STATE_TTL_MS, now: () => 1_000_000});
    const state = `corrupt-${i}`;
    kv.plantRaw(`xaverus:oauth:${state}`, value);
    await assert.rejects(
      store.consume(state),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /corrupt/i);
        assert.ok(error.message.includes(`xaverus:oauth:${state}`), "the error names the key");
        return true;
      }
    );
  }
});

test("an entry expired by wall clock consumes to nothing even while KV still holds it", async () => {
  let now = 1_000_000;
  const kv = createStubKvClient(() => now);
  const store = createKvOAuthStateStore(kv, {ttlMs: OAUTH_STATE_TTL_MS, now: () => now});
  // Saved with a creation time already older than the TTL: the KV entry
  // is fresh, but the wall-clock check is the second line of defense.
  await store.save("state-1", {wallet: WALLET, codeVerifier: "verifier-1", createdAt: now - OAUTH_STATE_TTL_MS - 1});
  assert.equal(await store.consume("state-1"), undefined);
});

test("selection: KV store is built from env when URL and token are both present", async () => {
  let now = 1_000_000;
  const kv = createStubKvClient(() => now);
  const builtWith: {url: string; token: string}[] = [];
  const store = createKvOAuthStateStoreFromEnv(
    {KV_REST_API_URL: "https://example-kv.upstash.io", KV_REST_API_TOKEN: "test-token"},
    (config) => {
      builtWith.push(config);
      return kv;
    }
  );
  assert.ok(store, "a store is returned when KV is configured");
  assert.deepEqual(builtWith, [{url: "https://example-kv.upstash.io", token: "test-token"}]);
  // The returned store really talks to the stub client: a round-trip
  // through it lands in the stub.
  await store.save("state-1", {wallet: WALLET, codeVerifier: "verifier-1", createdAt: Date.now()});
  assert.equal(kv.sets.length, 1);
  assert.equal(kv.sets[0].key, "xaverus:oauth:state-1");
  const entry = await store.consume("state-1");
  assert.equal(entry?.codeVerifier, "verifier-1");
});

test("selection: no KV store when URL or token is missing or blank", () => {
  const buildClient = () => {
    throw new Error("must not build a client when KV is not configured");
  };
  assert.equal(createKvOAuthStateStoreFromEnv({}, buildClient), undefined);
  assert.equal(
    createKvOAuthStateStoreFromEnv({KV_REST_API_URL: "https://example-kv.upstash.io"}, buildClient),
    undefined
  );
  assert.equal(
    createKvOAuthStateStoreFromEnv({KV_REST_API_TOKEN: "test-token"}, buildClient),
    undefined
  );
  assert.equal(
    createKvOAuthStateStoreFromEnv(
      {KV_REST_API_URL: "   ", KV_REST_API_TOKEN: "test-token"},
      buildClient
    ),
    undefined
  );
});

test("the shared store falls back to memory when KV is not configured", async (t) => {
  const previousUrl = process.env.KV_REST_API_URL;
  const previousToken = process.env.KV_REST_API_TOKEN;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  t.after(() => {
    if (previousUrl === undefined) delete process.env.KV_REST_API_URL;
    else process.env.KV_REST_API_URL = previousUrl;
    if (previousToken === undefined) delete process.env.KV_REST_API_TOKEN;
    else process.env.KV_REST_API_TOKEN = previousToken;
    resetOAuthStateStore();
  });
  resetOAuthStateStore();
  const store = getOAuthStateStore();
  // A working round-trip with no KV configured proves the memory
  // fallback: a KV store could not serve this without a client.
  await store.save("state-1", {wallet: WALLET, codeVerifier: "verifier-1", createdAt: Date.now()});
  const entry = await store.consume("state-1");
  assert.equal(entry?.codeVerifier, "verifier-1");
  assert.equal(await store.consume("state-1"), undefined);
});

test("the shared store is chosen once per process", (t) => {
  const previousUrl = process.env.KV_REST_API_URL;
  const previousToken = process.env.KV_REST_API_TOKEN;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  t.after(() => {
    if (previousUrl === undefined) delete process.env.KV_REST_API_URL;
    else process.env.KV_REST_API_URL = previousUrl;
    if (previousToken === undefined) delete process.env.KV_REST_API_TOKEN;
    else process.env.KV_REST_API_TOKEN = previousToken;
    resetOAuthStateStore();
  });
  resetOAuthStateStore();
  const first = getOAuthStateStore();
  assert.equal(getOAuthStateStore(), first);
  resetOAuthStateStore();
  assert.notEqual(getOAuthStateStore(), first);
});
