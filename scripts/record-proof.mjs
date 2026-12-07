/**
 * Record a Human Proof hash in the on-chain registry (X Layer mainnet, 196).
 *
 * The factory's mint() only works for wallets with a recorded proof, so this
 * is step 3 of the deploy plan (docs/FACTORY_DEPLOY_PLAN.md). It must be sent
 * from the registry's writer wallet — the key whose address was passed as
 * --writer when the registry was deployed.
 *
 *   node scripts/record-proof.mjs --wallet 0x... --registry 0x...   # dry run (no key): fetches the proof hash, prints the plan
 *   XAVERUS_WRITER_PRIVATE_KEY=0x... node scripts/record-proof.mjs --wallet 0x... --registry 0x... --yes   # records
 *
 * Options:
 *   --wallet <address>      REQUIRED. The wallet whose proof is recorded.
 *   --registry <address>    REQUIRED. The deployed XaverusHumanProofRegistry.
 *   --proof-hash <bytes32>  Use this proof hash instead of fetching it.
 *   --fetch-from <base-url> Where to fetch the proof (default https://xaverus.vercel.app).
 *                           Uses GET /api/mint/proof?wallet=<wallet>.
 *   --rpc-url <url>         X Layer RPC (default https://rpc.xlayer.tech).
 *   --yes                   Actually send the recordProof transaction.
 *
 * Env: XAVERUS_WRITER_PRIVATE_KEY or PRIVATE_KEY (the WRITER wallet's key —
 * not the deployer key, unless they are the same wallet).
 * Never commit the key. Never paste it in chat.
 *
 * Safety: refuses to run unless the RPC reports chain id 196, checks the key
 * belongs to the registry's writer before sending, and refuses if the wallet
 * already has a recorded proof.
 */

import {createPublicClient, createWalletClient, http, getAddress, isAddress, isHex, encodeFunctionData} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {readFileSync} from "node:fs";
import {resolve, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const CHAIN_ID = 196;
const DEFAULT_RPC = "https://rpc.xlayer.tech";
const DEFAULT_BASE = "https://xaverus.vercel.app";

// Measured recordProof gas, upper bound from the Foundry test
// (test_recordProof_emitsProofRecorded, 19 Nov 2026). The real call costs
// this or less.
const RECORD_GAS = 56_373n;
const REFERENCE_GAS_PRICE_WEI = 20_000_001n;

const xlayer = {
  id: CHAIN_ID,
  name: "X Layer",
  nativeCurrency: {name: "OKB", symbol: "OKB", decimals: 18},
  rpcUrls: {default: {http: [DEFAULT_RPC]}},
};

function fail(message) {
  console.error(message);
  process.exit(1);
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : undefined;
}

function hasFlag(name) {
  return process.argv.includes(name);
}

function usage() {
  console.log("Usage: node scripts/record-proof.mjs --wallet <address> --registry <address> [--proof-hash <bytes32>] [--yes]");
  console.log("  --wallet <address>      Wallet whose proof is recorded");
  console.log("  --registry <address>    Deployed XaverusHumanProofRegistry");
  console.log("  --proof-hash <bytes32>  Proof hash to record (default: fetch from the site)");
  console.log("  --fetch-from <base-url> Site to fetch the proof from (default https://xaverus.vercel.app)");
  console.log("  --rpc-url <url>         X Layer RPC (default https://rpc.xlayer.tech)");
  console.log("  --yes                   Send the recordProof transaction (otherwise dry run)");
  console.log("Env: XAVERUS_WRITER_PRIVATE_KEY or PRIVATE_KEY (the writer wallet's key)");
}

if (hasFlag("--help") || hasFlag("-h")) {
  usage();
  process.exit(0);
}

const walletRaw = arg("--wallet");
if (!walletRaw) fail("Missing required --wallet <address>. Run with --help for usage.");
if (!isAddress(walletRaw)) fail(`--wallet is not a valid address: ${walletRaw}`);
const wallet = getAddress(walletRaw);

const registryRaw = arg("--registry");
if (!registryRaw) fail("Missing required --registry <address>. Run with --help for usage.");
if (!isAddress(registryRaw)) fail(`--registry is not a valid address: ${registryRaw}`);
const registry = getAddress(registryRaw);

const rpcUrl = arg("--rpc-url") ?? process.env.XAVERUS_RPC_URL ?? process.env.RPC_URL ?? DEFAULT_RPC;
const baseUrl = (arg("--fetch-from") ?? DEFAULT_BASE).replace(/\/$/, "");
const scriptDir = dirname(fileURLToPath(import.meta.url));
const artifactsDir = resolve(arg("--artifacts-dir") ?? resolve(scriptDir, "deploy-artifacts"));

let registryArtifact;
try {
  registryArtifact = JSON.parse(readFileSync(resolve(artifactsDir, "registry.json"), "utf8"));
} catch {
  fail(`Artifact not found: ${resolve(artifactsDir, "registry.json")}`);
}
if (!Array.isArray(registryArtifact.abi)) fail("registry.json is missing its abi.");

let proofHash = arg("--proof-hash");
if (proofHash) {
  if (!isHex(proofHash) || proofHash.length !== 66) {
    fail("--proof-hash must be a 0x-prefixed 32-byte hex string (66 chars).");
  }
  if (proofHash === `0x${"0".repeat(64)}`) fail("--proof-hash must not be zero.");
} else {
  const url = `${baseUrl}/api/mint/proof?wallet=${wallet}`;
  console.log("Fetching proof from", url);
  let response;
  try {
    response = await fetch(url);
  } catch (error) {
    fail(`Could not reach ${url}: ${error.message}`);
  }
  if (!response.ok) fail(`Proof lookup failed (HTTP ${response.status}). Is the site up?`);
  const body = await response.json();
  if (!body.ok) fail(`Proof lookup failed: ${body.error ?? "unknown error"}`);
  if (!body.present) {
    fail(
      `No valid proof for ${wallet} on the server. ` +
        "Complete steps 1–3 on /mint first (Connect X, claim UID, sign), then re-run.",
    );
  }
  proofHash = body.proof.proofHash;
  console.log(`Proof found (issued ${body.proof.issuedAt}, X user ${body.proof.xUserId}).`);
}

const calldata = encodeFunctionData({
  abi: registryArtifact.abi,
  functionName: "recordProof",
  args: [wallet, proofHash],
});

function formatOkb(wei) {
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n).toString().padStart(18, "0").slice(0, 8).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

function printPlan(writer) {
  console.log("Record Human Proof (X Layer mainnet, chain 196)");
  console.log("Registry:", registry);
  console.log("Wallet:", wallet);
  console.log("Proof hash:", proofHash);
  if (writer) console.log("Writer:", writer);
  console.log("Calldata:", calldata);
  console.log(`Measured gas (upper bound): ${RECORD_GAS}`);
  console.log(
    `Estimated cost at the reference gas price (${REFERENCE_GAS_PRICE_WEI} wei, measured 19 Nov 2026): ` +
      `~${formatOkb(RECORD_GAS * REFERENCE_GAS_PRICE_WEI)} OKB`,
  );
}

const pk = process.env.XAVERUS_WRITER_PRIVATE_KEY || process.env.PRIVATE_KEY;
const yes = hasFlag("--yes");

if (!pk) {
  console.log("XAVERUS_WRITER_PRIVATE_KEY not set — dry run, nothing will be sent.\n");
  printPlan();
  console.log("\nTo record, re-run with XAVERUS_WRITER_PRIVATE_KEY set (and --yes to send).");
  process.exit(0);
}

const account = (() => {
  try {
    return privateKeyToAccount(pk.startsWith("0x") ? pk : `0x${pk}`);
  } catch {
    fail("The writer key is not a valid private key.");
  }
})();

if (!yes) {
  printPlan(account.address);
  console.log("\nNothing sent. Re-run with --yes to record.");
  process.exit(1);
}

const publicClient = createPublicClient({chain: xlayer, transport: http(rpcUrl)});
const walletClient = createWalletClient({account, chain: xlayer, transport: http(rpcUrl)});

const chainId = await publicClient.getChainId();
if (chainId !== CHAIN_ID) {
  fail(`Refusing to record: RPC reports chain id ${chainId}, expected ${CHAIN_ID} (X Layer mainnet).`);
}

const onChainWriter = await publicClient.readContract({
  address: registry,
  abi: registryArtifact.abi,
  functionName: "writer",
});
if (getAddress(onChainWriter) !== account.address) {
  fail(
    `This key belongs to ${account.address}, but the registry writer is ${onChainWriter}. ` +
      "Only the writer can record proofs.",
  );
}

const already = await publicClient.readContract({
  address: registry,
  abi: registryArtifact.abi,
  functionName: "hasProof",
  args: [wallet],
});
if (already) {
  const existing = await publicClient.readContract({
    address: registry,
    abi: registryArtifact.abi,
    functionName: "proofHashOf",
    args: [wallet],
  });
  fail(`Wallet ${wallet} already has a recorded proof (${existing}). One proof per wallet; nothing to do.`);
}

const gasPrice = await publicClient.getGasPrice();
const estimate = RECORD_GAS * gasPrice;
console.log(`Live gas price: ${gasPrice} wei — estimated cost ~${formatOkb(estimate)} OKB`);
const balance = await publicClient.getBalance({address: account.address});
if (balance < estimate) {
  fail(`Writer balance (${formatOkb(balance)} OKB) is below the estimate (${formatOkb(estimate)} OKB). Fund it and re-run.`);
}

console.log("\nSending recordProof...");
const hash = await walletClient.writeContract({
  address: registry,
  abi: registryArtifact.abi,
  functionName: "recordProof",
  args: [wallet, proofHash],
  chain: xlayer,
});
console.log("tx hash:", hash);
await publicClient.waitForTransactionReceipt({hash});

const recorded = await publicClient.readContract({
  address: registry,
  abi: registryArtifact.abi,
  functionName: "proofHashOf",
  args: [wallet],
});
if (recorded.toLowerCase() !== proofHash.toLowerCase()) {
  fail(`Verification failed: registry holds ${recorded}, expected ${proofHash}.`);
}
console.log("Verified on-chain: proof recorded for", wallet);
console.log("Mint is now unlocked for this wallet — open /mint and press Mint.");
