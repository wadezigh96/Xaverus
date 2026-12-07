import test from "node:test";
import assert from "node:assert/strict";
import {existsSync, mkdtempSync, readFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {getAddress} from "viem";
import {generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount} from "viem/accounts";
import {buildBindingMessage, hashHandle, hashUid, ProofStoreError} from "./human-proof.ts";
import {createKvProofStore, createKvProofStoreFromEnv, type KvClient} from "./human-proof-kv-store.ts";
import {
  getHumanProofStore,
  resetHumanProofStore,
  setKvClientForTests,
} from "./human-proof-store.ts";

const WALLET = "0xfceafec082f9e8b17cdb51f33c3d5c9759a25e03";
const OTHER_WALLET = "0x0000000000000000000000000000000000000001";
const X_USER_ID = "123456789";
const OTHER_X_USER_ID = "999";
const RAW_UID = "987654321";
const UID_HASH = hashUid(RAW_UID);

function expiry(): number {
  return Math.floor(Date.now() / 1000) + 900;
}

async function signClaim(account: PrivateKeyAccount, expiresAt: number) {
  const message = buildBindingMessage({
    wallet: account.address,
    xUserId: X_USER_ID,
    okxUidHash: UID_HASH,
    expiresAt,
  });
  const signature = await account.signMessage({message});
  return {wallet: account.address, xUserId: X_USER_ID, okxUidHash: UID_HASH, signature, expiresAt};
}

/**
 * A stand-in for the Vercel KV client: the same small surface the store
 * uses (get/set/del), backed by a Map. Values go through a JSON round-trip
 * like real KV, so a test fails if the store keeps a live reference or
 * stores something that does not survive serialisation. A race claim
 * models another writer winning a set-if-not-exists race at the last
 * moment: the key appears with the other writer's value just as our
 * claim lands.
 */
class StubKvClient implements KvClient {
  private data = new Map<string, unknown>();
  private raceClaims = new Map<string, unknown>();

  async get<T>(key: string): Promise<T | null> {
    const value = this.data.get(key);
    return value === undefined ? null : (JSON.parse(JSON.stringify(value)) as T);
  }

  async set(key: string, value: unknown, opts?: {nx: true}): Promise<"OK" | null> {
    if (opts?.nx) {
      if (this.raceClaims.has(key)) {
        this.data.set(key, this.raceClaims.get(key));
        return null;
      }
      if (this.data.has(key)) return null;
    }
    this.data.set(key, JSON.parse(JSON.stringify(value)));
    return "OK";
  }

  async del(...keys: string[]): Promise<number> {
    let removed = 0;
    for (const key of keys) if (this.data.delete(key)) removed++;
    return removed;
  }

  /** Another writer claims this key with this value the moment we try to claim it. */
  seedRaceClaim(key: string, value: unknown): void {
    this.raceClaims.set(key, value);
  }

  /** Raw contents, for asserting exactly which keys the store wrote. */
  keys(): string[] {
    return [...this.data.keys()].sort();
  }

  async raw(key: string): Promise<unknown> {
    return this.data.get(key) ?? null;
  }
}

function codeIs(code: string) {
  return (error: unknown) => error instanceof ProofStoreError && error.code === code;
}

test("KV store round-trip: a recorded binding is readable by wallet", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  assert.equal(await store.getBinding(WALLET), undefined);
  const binding = await store.recordBinding({
    wallet: WALLET,
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
  });
  assert.equal(binding.wallet, getAddress(WALLET));
  assert.equal(binding.xUserId, X_USER_ID);
  assert.deepEqual(await store.getBinding(WALLET), binding);
  assert.equal(await store.getBinding(OTHER_WALLET), undefined);
});

test("KV store indexes a binding both ways, under namespaced keys", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  await store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  assert.deepEqual(kv.keys(), [
    `xaverus:binding:wallet:${WALLET.toLowerCase()}`,
    `xaverus:binding:x:${X_USER_ID}`,
  ]);
  const byWallet = await kv.raw(`xaverus:binding:wallet:${WALLET.toLowerCase()}`);
  const byX = await kv.raw(`xaverus:binding:x:${X_USER_ID}`);
  assert.deepEqual(byX, byWallet);
});

test("re-recording the same wallet and X account is a no-op success", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const first = await store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const second = await store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  assert.deepEqual(second, first);
  assert.equal((await store.getBinding(WALLET))?.boundAt, first.boundAt);
});

test("one wallet holds at most one X Binding", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  await store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  await assert.rejects(
    store.recordBinding({wallet: WALLET, xUserId: OTHER_X_USER_ID, xHandleHash: hashHandle("bob")}),
    codeIs("WALLET_ALREADY_BOUND")
  );
});

test("one X account binds to at most one wallet", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  await store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  await assert.rejects(
    store.recordBinding({wallet: OTHER_WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")}),
    codeIs("X_ALREADY_BOUND")
  );
});

test("losing the X-side race refuses the binding and writes nothing", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  // Another writer claims the X account at the last moment, after our
  // pre-read found it free: the X claim is made first, so our wallet-side
  // claim never happens and nothing of ours survives.
  kv.seedRaceClaim(`xaverus:binding:x:${X_USER_ID}`, {
    wallet: getAddress(OTHER_WALLET),
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
    boundAt: 1700000000,
  });
  await assert.rejects(
    store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")}),
    codeIs("X_ALREADY_BOUND")
  );
  assert.equal(await store.getBinding(WALLET), undefined);
  assert.deepEqual(kv.keys(), [`xaverus:binding:x:${X_USER_ID}`]);
});

test("a crash between the two binding writes leaves an X-only binding a retry repairs", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  // The crash state the X-first claim order can leave behind: the X-side
  // key was claimed, the process died before the wallet-side key.
  const crashed: Record<string, unknown> = {
    wallet: getAddress(WALLET),
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
    boundAt: 1700000000,
  };
  await kv.set(`xaverus:binding:x:${X_USER_ID}`, crashed);
  const binding = await store.recordBinding({
    wallet: WALLET,
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
  });
  // The retry returns the binding the crashed write already made (same
  // boundAt: no second, divergent binding is created) and repairs the
  // missing wallet-side key.
  assert.equal(binding.boundAt, 1700000000);
  assert.deepEqual(await store.getBinding(WALLET), binding);
  assert.deepEqual(kv.keys(), [
    `xaverus:binding:wallet:${WALLET.toLowerCase()}`,
    `xaverus:binding:x:${X_USER_ID}`,
  ]);
  assert.deepEqual(await kv.raw(`xaverus:binding:wallet:${WALLET.toLowerCase()}`), crashed);
});

test("an X-only binding from a crashed write still blocks a different wallet", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const crashed: Record<string, unknown> = {
    wallet: getAddress(WALLET),
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
    boundAt: 1700000000,
  };
  await kv.set(`xaverus:binding:x:${X_USER_ID}`, crashed);
  await assert.rejects(
    store.recordBinding({wallet: OTHER_WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")}),
    codeIs("X_ALREADY_BOUND")
  );
  assert.deepEqual(await kv.raw(`xaverus:binding:x:${X_USER_ID}`), crashed);
  assert.equal(await store.getBinding(OTHER_WALLET), undefined);
});

test("losing the wallet-side race after winning the X claim rolls back the X claim", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  // Another writer binds this wallet to a different X account at the last
  // moment: our X claim won first, so it must be rolled back.
  kv.seedRaceClaim(`xaverus:binding:wallet:${WALLET.toLowerCase()}`, {
    wallet: getAddress(WALLET),
    xUserId: OTHER_X_USER_ID,
    xHandleHash: hashHandle("bob"),
    boundAt: 1700000000,
  });
  await assert.rejects(
    store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")}),
    codeIs("WALLET_ALREADY_BOUND")
  );
  assert.deepEqual(kv.keys(), [`xaverus:binding:wallet:${WALLET.toLowerCase()}`]);
});

test("losing the wallet-side race to the same pair converges on the winner's binding", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  // Another writer completes this same pair at the last moment (for
  // example by repairing the wallet key after losing the X claim to us):
  // we return the winner's binding and converge the X key we claimed to
  // it, so both indexes hold the same record.
  const winner = {
    wallet: getAddress(WALLET),
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
    boundAt: 1700000000,
  };
  kv.seedRaceClaim(`xaverus:binding:wallet:${WALLET.toLowerCase()}`, winner);
  const binding = await store.recordBinding({
    wallet: WALLET,
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
  });
  assert.deepEqual(binding, winner);
  assert.deepEqual(await kv.raw(`xaverus:binding:x:${X_USER_ID}`), winner);
  assert.deepEqual(await kv.raw(`xaverus:binding:wallet:${WALLET.toLowerCase()}`), winner);
});

/**
 * A KV client that simulates the rollback race: the first set-if-not-exists
 * claim on the X key loses to a writer who then rolls back, so the very
 * next read finds the key gone. Everything after that behaves normally.
 */
class VanishingXKvClient implements KvClient {
  private inner: StubKvClient;
  private xKey: string;
  private setAttempts = 0;
  private getAttempts = 0;
  constructor(inner: StubKvClient, xKey: string) {
    this.inner = inner;
    this.xKey = xKey;
  }
  async get<T>(key: string): Promise<T | null> {
    if (key === this.xKey && this.getAttempts++ === 0) return null;
    return this.inner.get<T>(key);
  }
  async set(key: string, value: unknown, opts?: {nx: true}): Promise<"OK" | null> {
    if (key === this.xKey && opts?.nx && this.setAttempts++ === 0) return null;
    return this.inner.set(key, value, opts);
  }
  async del(...keys: string[]): Promise<number> {
    return this.inner.del(...keys);
  }
}

test("an X key that vanishes after a lost claim is retried, not treated as a conflict", async () => {
  const inner = new StubKvClient();
  const kv = new VanishingXKvClient(inner, `xaverus:binding:x:${X_USER_ID}`);
  const store = createKvProofStore(kv);
  const binding = await store.recordBinding({
    wallet: WALLET,
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
  });
  assert.equal(binding.xUserId, X_USER_ID);
  assert.deepEqual(await store.getBinding(WALLET), binding);
  assert.deepEqual(inner.keys(), [
    `xaverus:binding:wallet:${WALLET.toLowerCase()}`,
    `xaverus:binding:x:${X_USER_ID}`,
  ]);
});

test("valid claim issues a proof readable by wallet and by X account", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const expiresAt = expiry();
  const proof = await store.issueProof(await signClaim(account, expiresAt));
  assert.equal(proof.wallet, account.address);
  assert.equal(proof.xUserId, X_USER_ID);
  assert.equal(proof.okxUidHash, UID_HASH);
  assert.equal(proof.expiresAt, expiresAt);
  assert.ok(!JSON.stringify(proof).includes(RAW_UID));
  assert.equal(await store.hasProof(account.address), true);
  assert.deepEqual(await store.getProof(account.address), proof);
  assert.deepEqual(await store.getProofByX(X_USER_ID), proof);
  assert.equal(await store.getProofByX(OTHER_X_USER_ID), undefined);
  assert.deepEqual(kv.keys(), [
    `xaverus:binding:wallet:${account.address.toLowerCase()}`,
    `xaverus:binding:x:${X_USER_ID}`,
    `xaverus:proof:${account.address.toLowerCase()}`,
    `xaverus:proof:x:${X_USER_ID}`,
  ]);
});

test("claim without an X Binding is refused", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  await assert.rejects(store.issueProof(await signClaim(account, expiry())), codeIs("NO_BINDING"));
});

test("expired binding message is refused", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const past = Math.floor(Date.now() / 1000) - 60;
  await assert.rejects(store.issueProof(await signClaim(account, past)), codeIs("EXPIRED"));
});

test("claim with a bad signature is refused", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  const stranger = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const message = buildBindingMessage({
    wallet: account.address,
    xUserId: X_USER_ID,
    okxUidHash: UID_HASH,
    expiresAt: expiry(),
  });
  const signature = await stranger.signMessage({message});
  await assert.rejects(
    store.issueProof({wallet: account.address, xUserId: X_USER_ID, okxUidHash: UID_HASH, signature, expiresAt: expiry()}),
    codeIs("BAD_SIGNATURE")
  );
  assert.equal(await store.hasProof(account.address), false);
});

test("one wallet holds at most one proof", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const claim = await signClaim(account, expiry());
  await store.issueProof(claim);
  await assert.rejects(store.issueProof(claim), codeIs("ALREADY_HAS_PROOF"));
});

test("losing the proof X-side race refuses the claim and writes nothing", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const claim = await signClaim(account, expiry());
  kv.seedRaceClaim(`xaverus:proof:x:${X_USER_ID}`, {
    wallet: getAddress(OTHER_WALLET),
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
    okxUidHash: UID_HASH,
    signature: claim.signature,
    issuedAt: 1700000000,
    expiresAt: 1700000900,
  });
  await assert.rejects(store.issueProof(claim), codeIs("ALREADY_HAS_PROOF"));
  assert.equal(await store.hasProof(account.address), false);
  assert.equal(await store.getProof(account.address), undefined);
});

test("a crash between the two proof writes leaves an X-only proof a retry repairs", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const claim = await signClaim(account, expiry());
  // The crash state the X-first claim order can leave behind: the X-side
  // proof index was claimed, the process died before the wallet-side key.
  const crashed: Record<string, unknown> = {
    wallet: account.address,
    xUserId: X_USER_ID,
    xHandleHash: hashHandle("alice"),
    okxUidHash: UID_HASH,
    signature: claim.signature,
    issuedAt: 1700000000,
    expiresAt: claim.expiresAt,
  };
  await kv.set(`xaverus:proof:x:${X_USER_ID}`, crashed);
  const proof = await store.issueProof(claim);
  // The retry returns the proof the crashed write already issued (same
  // issuedAt and signature: no second, divergent proof is created) and
  // repairs the missing wallet-side key.
  assert.equal(proof.issuedAt, 1700000000);
  assert.equal(proof.signature, claim.signature);
  assert.deepEqual(await store.getProof(account.address), proof);
  assert.deepEqual(await store.getProofByX(X_USER_ID), proof);
  assert.deepEqual(await kv.raw(`xaverus:proof:${account.address.toLowerCase()}`), crashed);
});

test("losing the proof wallet-side race after winning the X claim rolls back the X claim", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const account = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  const claim = await signClaim(account, expiry());
  // Another writer issues this wallet a proof for a different X account
  // at the last moment: our X claim won first, so it must be rolled back.
  kv.seedRaceClaim(`xaverus:proof:${account.address.toLowerCase()}`, {
    wallet: account.address,
    xUserId: OTHER_X_USER_ID,
    xHandleHash: hashHandle("alice"),
    okxUidHash: UID_HASH,
    signature: claim.signature,
    issuedAt: 1700000000,
    expiresAt: 1700000900,
  });
  await assert.rejects(store.issueProof(claim), codeIs("ALREADY_HAS_PROOF"));
  assert.equal(await store.getProofByX(X_USER_ID), undefined);
  assert.deepEqual(kv.keys(), [
    `xaverus:binding:wallet:${account.address.toLowerCase()}`,
    `xaverus:binding:x:${X_USER_ID}`,
    `xaverus:proof:${account.address.toLowerCase()}`,
  ]);
});

test("a corrupt binding value fails loudly and names its key", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const key = `xaverus:binding:wallet:${WALLET.toLowerCase()}`;
  await kv.set(key, {wallet: "0x1234"});
  await assert.rejects(store.getBinding(WALLET), new RegExp(`corrupt.*${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"));
  // Loud, never silent-as-missing: re-recording over it must not quietly overwrite it.
  await assert.rejects(
    store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")}),
    /corrupt/i
  );
});

test("a corrupt proof value fails loudly and names its key", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const key = `xaverus:proof:${WALLET.toLowerCase()}`;
  await kv.set(key, "not a proof at all");
  await assert.rejects(store.getProof(WALLET), new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  await assert.rejects(store.hasProof(WALLET), /corrupt/i);
});

test("a corrupt proof on the X-side index fails loudly on lookup by X", async () => {
  const kv = new StubKvClient();
  const store = createKvProofStore(kv);
  const key = `xaverus:proof:x:${X_USER_ID}`;
  await kv.set(key, {wallet: getAddress(WALLET), xUserId: X_USER_ID});
  await assert.rejects(store.getProofByX(X_USER_ID), new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

function tempStorePath(t: {after: (fn: () => void) => void}): string {
  const dir = mkdtempSync(join(tmpdir(), "xaverus-proof-store-"));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  return join(dir, "proofs.json");
}

function setEnv(t: {after: (fn: () => void) => void}, vars: Record<string, string | undefined>): void {
  const previous: Record<string, string | undefined> = {};
  for (const [name, value] of Object.entries(vars)) {
    previous[name] = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
}

function freshSingleton(t: {after: (fn: () => void) => void}): void {
  resetHumanProofStore();
  t.after(() => {
    resetHumanProofStore();
    setKvClientForTests(undefined);
  });
}

test("the shared store is KV-backed when KV is configured", async (t) => {
  setEnv(t, {KV_REST_API_URL: "https://example.invalid", KV_REST_API_TOKEN: "test-token"});
  freshSingleton(t);
  const kv = new StubKvClient();
  setKvClientForTests(kv);
  const store = getHumanProofStore();
  await store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  assert.deepEqual(kv.keys(), [
    `xaverus:binding:wallet:${WALLET.toLowerCase()}`,
    `xaverus:binding:x:${X_USER_ID}`,
  ]);
});

test("KV wins over the file store when both are configured", async (t) => {
  const path = tempStorePath(t);
  setEnv(t, {
    KV_REST_API_URL: "https://example.invalid",
    KV_REST_API_TOKEN: "test-token",
    XAVERUS_PROOF_STORE_PATH: path,
  });
  freshSingleton(t);
  const kv = new StubKvClient();
  setKvClientForTests(kv);
  const store = getHumanProofStore();
  await store.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  assert.equal(kv.keys().length, 2);
  assert.equal(existsSync(path), false);
});

test("half-configured KV falls back to the file store", async (t) => {
  const path = tempStorePath(t);
  setEnv(t, {KV_REST_API_URL: "https://example.invalid", KV_REST_API_TOKEN: undefined, XAVERUS_PROOF_STORE_PATH: path});
  freshSingleton(t);
  const store = getHumanProofStore();
  const account = privateKeyToAccount(generatePrivateKey());
  await store.recordBinding({wallet: account.address, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  assert.ok(existsSync(path), "the shared store should have written the file");
  assert.ok(readFileSync(path, "utf8").includes(account.address));
});

test("with neither KV nor a file path, the shared store is in-memory", async (t) => {
  setEnv(t, {KV_REST_API_URL: undefined, KV_REST_API_TOKEN: undefined, XAVERUS_PROOF_STORE_PATH: undefined});
  freshSingleton(t);
  const first = getHumanProofStore();
  await first.recordBinding({wallet: WALLET, xUserId: X_USER_ID, xHandleHash: hashHandle("alice")});
  resetHumanProofStore();
  const second = getHumanProofStore();
  assert.equal(await second.getBinding(WALLET), undefined);
});

test("createKvProofStoreFromEnv throws when either variable is missing", () => {
  assert.throws(() => createKvProofStoreFromEnv({}), /KV_REST_API_URL.*KV_REST_API_TOKEN/);
  assert.throws(
    () => createKvProofStoreFromEnv({KV_REST_API_URL: "https://example.invalid"}),
    /not configured/
  );
  assert.throws(() => createKvProofStoreFromEnv({KV_REST_API_TOKEN: "test-token"}), /not configured/);
});

test("createKvProofStoreFromEnv builds a store without talking to KV", () => {
  // Construction only configures the client; no request is made until
  // the store is used, so dummy values are safe here.
  const store = createKvProofStoreFromEnv({
    KV_REST_API_URL: "https://example.invalid",
    KV_REST_API_TOKEN: "test-token",
  });
  assert.equal(typeof store.recordBinding, "function");
  assert.equal(typeof store.getBinding, "function");
  assert.equal(typeof store.issueProof, "function");
});
