/**
 * Black-box tests for scripts/record-proof.mjs.
 *
 * All cases stay offline: they pass --proof-hash (no fetch) and never reach
 * the send path. Nothing here sends a transaction or needs a real key.
 *
 * Run: node --test scripts/record-proof.test.mjs
 */
import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {resolve, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const script = resolve(dir, "record-proof.mjs");
const WALLET = "0xfceafec082f9e8b17cdb51f33c3d5c9759a25e03";
const REGISTRY = "0x1111111111111111111111111111111111111111";
const HASH = `0x${"ab".repeat(32)}`;
const DUMMY_KEY = `0x${"0".repeat(63)}1`; // valid key, never funded, test-only

function cleanEnv(extra = {}) {
  const env = {...process.env};
  delete env.PRIVATE_KEY;
  delete env.XAVERUS_DEPLOYER_PRIVATE_KEY;
  delete env.XAVERUS_WRITER_PRIVATE_KEY;
  return {...env, ...extra};
}

function run(args, env = cleanEnv()) {
  return spawnSync(process.execPath, [script, ...args], {env, encoding: "utf8", timeout: 30000});
}

test("no args: exits 1 with a clear error", () => {
  const r = run([]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--wallet/);
});

test("missing --registry: exits 1", () => {
  const r = run(["--wallet", WALLET]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--registry/);
});

test("invalid --wallet: exits 1", () => {
  const r = run(["--wallet", "nope", "--registry", REGISTRY]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not a valid address/);
});

test("invalid --proof-hash: exits 1", () => {
  const r = run(["--wallet", WALLET, "--registry", REGISTRY, "--proof-hash", "0x1234"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /32-byte hex/);
});

test("zero --proof-hash: exits 1", () => {
  const r = run(["--wallet", WALLET, "--registry", REGISTRY, "--proof-hash", `0x${"0".repeat(64)}`]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /must not be zero/);
});

test("--help: exits 0 and shows usage", () => {
  const r = run(["--help"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--wallet/);
  assert.match(r.stdout, /--yes/);
});

test("dry run (no key, --proof-hash): exits 0, prints the plan with the hash and gas", () => {
  const r = run(["--wallet", WALLET, "--registry", REGISTRY, "--proof-hash", HASH]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /dry run, nothing will be sent/);
  assert.match(r.stdout, new RegExp(HASH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.match(r.stdout, /56373/); // measured recordProof gas (upper bound)
  assert.match(r.stdout, /OKB/);
  assert.match(r.stdout, /Calldata: 0x/);
});

test("key without --yes: exits 1 and asks for --yes (nothing sent)", () => {
  const r = run(["--wallet", WALLET, "--registry", REGISTRY, "--proof-hash", HASH], cleanEnv({XAVERUS_WRITER_PRIVATE_KEY: DUMMY_KEY}));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Re-run with --yes to record/);
  assert.match(r.stdout, /Writer:/);
});
