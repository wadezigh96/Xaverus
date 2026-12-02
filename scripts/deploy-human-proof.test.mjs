/**
 * Black-box tests for scripts/deploy-human-proof.mjs.
 *
 * All cases stay offline: dry runs (no key) and the no---yes path never touch
 * the network. Nothing here sends a transaction or needs a real key.
 *
 * Run: node --test scripts/deploy-human-proof.test.mjs
 */
import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync, existsSync} from "node:fs";
import {resolve, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const script = resolve(dir, "deploy-human-proof.mjs");
const WRITER = "0xfceafec082f9e8b17cdb51f33c3d5c9759a25e03";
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

test("no --writer: exits 1 with a clear error", () => {
  const r = run([]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /--writer/);
});

test("invalid --writer: exits 1", () => {
  const r = run(["--writer", "not-an-address"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not a valid address/);
});

test("invalid --per-tx: exits 1", () => {
  const r = run(["--writer", WRITER, "--per-tx", "abc"]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /positive integer/);
});

test("--help: exits 0 and shows usage", () => {
  const r = run(["--help"]);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--writer/);
  assert.match(r.stdout, /--yes/);
});

test("dry run (no key): exits 0, prints the plan with measured gas and cast commands", () => {
  const r = run(["--writer", WRITER]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /dry run, nothing will be sent/);
  assert.match(r.stdout, /XaverusHumanProofRegistry/);
  assert.match(r.stdout, /XaverusPassportFactory/);
  assert.match(r.stdout, /208622/); // measured registry deploy gas
  assert.match(r.stdout, /937426/); // measured factory deploy gas
  assert.match(r.stdout, /OKB/);
  assert.match(r.stdout, /cast create/);
  assert.match(r.stdout, new RegExp(WRITER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"));
});

test("dry run with --registry: reuses it and skips the registry gas", () => {
  const registry = "0x1111111111111111111111111111111111111111";
  const r = run(["--writer", WRITER, "--registry", registry]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /reuse/);
  assert.match(r.stdout, /Total measured gas: 937426/);
});

test("key without --yes: exits 1 and asks for --yes (nothing sent)", () => {
  const r = run(["--writer", WRITER], cleanEnv({PRIVATE_KEY: DUMMY_KEY}));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Re-run with --yes to deploy/);
  assert.match(r.stdout, /Deployer:/);
});

test("committed artifacts: parse, carry the expected ABI and bytecode", () => {
  const registry = JSON.parse(readFileSync(resolve(dir, "deploy-artifacts/registry.json"), "utf8"));
  const factory = JSON.parse(readFileSync(resolve(dir, "deploy-artifacts/factory.json"), "utf8"));

  const registryFns = registry.abi.filter((e) => e.type === "function").map((e) => e.name);
  assert.ok(registryFns.includes("recordProof"));
  assert.ok(registryFns.includes("hasProof"));
  assert.ok(registryFns.includes("writer"));

  const factoryFns = factory.abi.filter((e) => e.type === "function").map((e) => e.name);
  assert.ok(factoryFns.includes("mint"));
  assert.ok(factoryFns.includes("registry"));

  assert.match(registry.bytecode.object, /^0x[0-9a-f]+$/);
  assert.match(factory.bytecode.object, /^0x[0-9a-f]+$/);
  // Exact init-code sizes from solc 0.8.24 (forge build, 19 Nov 2026).
  // If these change, the contracts changed: re-extract the artifacts and
  // re-verify the gas numbers in docs/FACTORY_DEPLOY_PLAN.md.
  assert.equal((registry.bytecode.object.length - 2) / 2, 894);
  assert.equal((factory.bytecode.object.length - 2) / 2, 4421);
});

test("committed artifacts match a fresh forge build when out/ exists", () => {
  const outRegistry = resolve(dir, "..", "out/XaverusHumanProofRegistry.sol/XaverusHumanProofRegistry.json");
  const outFactory = resolve(dir, "..", "out/XaverusPassportFactory.sol/XaverusPassportFactory.json");
  if (!existsSync(outRegistry) || !existsSync(outFactory)) {
    // No forge output (e.g. Termux without Foundry): nothing to compare.
    return;
  }
  const committedRegistry = JSON.parse(readFileSync(resolve(dir, "deploy-artifacts/registry.json"), "utf8"));
  const committedFactory = JSON.parse(readFileSync(resolve(dir, "deploy-artifacts/factory.json"), "utf8"));
  const freshRegistry = JSON.parse(readFileSync(outRegistry, "utf8"));
  const freshFactory = JSON.parse(readFileSync(outFactory, "utf8"));
  assert.equal(committedRegistry.bytecode.object, freshRegistry.bytecode.object);
  assert.equal(committedFactory.bytecode.object, freshFactory.bytecode.object);
  assert.deepEqual(committedRegistry.abi, freshRegistry.abi);
  assert.deepEqual(committedFactory.abi, freshFactory.abi);
});
