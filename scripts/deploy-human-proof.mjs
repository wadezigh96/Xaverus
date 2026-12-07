/**
 * Deploy the Human Proof registry + Safety Passport factory to X Layer mainnet (196).
 *
 * Termux-friendly: uses the committed artifacts in scripts/deploy-artifacts/,
 * so no Foundry install is needed. Only Node + `npm ci` in the repo.
 *
 *   node scripts/deploy-human-proof.mjs --writer 0x...            # dry run (no key): prints the plan + cast commands
 *   PRIVATE_KEY=0x... node scripts/deploy-human-proof.mjs --writer 0x...   # prints the plan, asks for --yes
 *   PRIVATE_KEY=0x... node scripts/deploy-human-proof.mjs --writer 0x... --yes   # deploys
 *
 * Options:
 *   --writer <address>     REQUIRED. The server writer wallet: the only address
 *                          allowed to record proofs in the registry. Immutable
 *                          after deploy, so it must be right.
 *   --registry <address>   Skip the registry deploy and use an existing registry
 *                          (its writer must match --writer, verified on-chain).
 *   --asset <address>      Passport asset (default: native USDC on X Layer).
 *   --per-tx <amount>      Per-transaction limit in asset base units (default 5000000 = 5 USDC).
 *   --daily <amount>       Daily limit in asset base units (default 25000000 = 25 USDC).
 *   --rpc-url <url>        X Layer RPC (default https://rpc.xlayer.tech).
 *   --artifacts-dir <dir>  Artifact directory (default scripts/deploy-artifacts).
 *   --yes                  Actually send the deployment transactions.
 *
 * Env: PRIVATE_KEY or XAVERUS_DEPLOYER_PRIVATE_KEY (the deployer wallet's key).
 * Never commit the key. Never paste it in chat. Export it only in the shell
 * session that runs the deploy.
 *
 * Safety: refuses to run unless the RPC reports chain id 196, checks the
 * deployer balance covers the estimate before sending, and verifies the
 * wiring on-chain after each deploy (registry.writer, factory.registry,
 * factory.asset, factory limits).
 */

import {createPublicClient, createWalletClient, http, getAddress, isAddress} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {readFileSync} from "node:fs";
import {resolve, dirname} from "node:path";
import {fileURLToPath} from "node:url";

const CHAIN_ID = 196;
const DEFAULT_RPC = "https://rpc.xlayer.tech";
const NATIVE_USDC = "0xB6CEceAB302E2E4948951eE7843FC24E92933061";
const DEFAULT_PER_TX = 5_000_000n; // 5 USDC (6 decimals)
const DEFAULT_DAILY = 25_000_000n; // 25 USDC

// Measured deployment gas (forge gas report, 19 Nov 2026). Used for the
// cost estimate shown in the plan; the chain charges the real gas used.
const REGISTRY_DEPLOY_GAS = 208_622n;
const FACTORY_DEPLOY_GAS = 937_426n;
// X Layer gas price measured live 19 Nov 2026 (eth_gasPrice). Reference only;
// the send path fetches the live price and prints the real estimate.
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
  console.log("Usage: node scripts/deploy-human-proof.mjs --writer <address> [--registry <address>] [--yes]");
  console.log("  --writer <address>    REQUIRED: server writer wallet for the registry");
  console.log("  --registry <address>  Use an existing registry instead of deploying one");
  console.log("  --asset <address>     Passport asset (default native USDC)");
  console.log("  --per-tx <amount>     Per-tx limit, base units (default 5000000)");
  console.log("  --daily <amount>      Daily limit, base units (default 25000000)");
  console.log("  --rpc-url <url>       X Layer RPC (default https://rpc.xlayer.tech)");
  console.log("  --yes                 Send the deployment transactions (otherwise dry run)");
  console.log("Env: PRIVATE_KEY or XAVERUS_DEPLOYER_PRIVATE_KEY");
}

if (hasFlag("--help") || hasFlag("-h")) {
  usage();
  process.exit(0);
}

const writerRaw = arg("--writer");
if (!writerRaw) fail("Missing required --writer <address>. Run with --help for usage.");
if (!isAddress(writerRaw)) fail(`--writer is not a valid address: ${writerRaw}`);
const writer = getAddress(writerRaw);

const existingRegistryRaw = arg("--registry");
let existingRegistry;
if (existingRegistryRaw) {
  if (!isAddress(existingRegistryRaw)) fail(`--registry is not a valid address: ${existingRegistryRaw}`);
  existingRegistry = getAddress(existingRegistryRaw);
}

const assetRaw = arg("--asset") ?? NATIVE_USDC;
if (!isAddress(assetRaw)) fail(`--asset is not a valid address: ${assetRaw}`);
const asset = getAddress(assetRaw);

function parseLimit(name, raw, fallback) {
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) fail(`--${name} must be a positive integer, got: ${raw}`);
  const value = BigInt(raw);
  if (value === 0n) fail(`--${name} must be greater than zero.`);
  return value;
}
const perTx = parseLimit("per-tx", arg("--per-tx"), DEFAULT_PER_TX);
const daily = parseLimit("daily", arg("--daily"), DEFAULT_DAILY);

const rpcUrl = arg("--rpc-url") ?? process.env.XAVERUS_RPC_URL ?? process.env.RPC_URL ?? DEFAULT_RPC;
const scriptDir = dirname(fileURLToPath(import.meta.url));
const artifactsDir = resolve(arg("--artifacts-dir") ?? resolve(scriptDir, "deploy-artifacts"));

function loadArtifact(file) {
  try {
    const artifact = JSON.parse(readFileSync(resolve(artifactsDir, file), "utf8"));
    const bytecode = artifact.bytecode?.object;
    if (!Array.isArray(artifact.abi) || typeof bytecode !== "string" || !bytecode.startsWith("0x")) {
      fail(`Artifact ${file} is missing abi or bytecode.object.`);
    }
    return artifact;
  } catch (error) {
    if (error.code === "ENOENT") fail(`Artifact not found: ${resolve(artifactsDir, file)}`);
    throw error;
  }
}
const registryArtifact = loadArtifact("registry.json");
const factoryArtifact = loadArtifact("factory.json");

const pk = process.env.PRIVATE_KEY || process.env.XAVERUS_DEPLOYER_PRIVATE_KEY;
const yes = hasFlag("--yes");

const totalGas = existingRegistry ? FACTORY_DEPLOY_GAS : REGISTRY_DEPLOY_GAS + FACTORY_DEPLOY_GAS;

function formatOkb(wei) {
  // Render wei as OKB with up to 8 decimals, no floating point.
  const whole = wei / 10n ** 18n;
  const frac = (wei % 10n ** 18n).toString().padStart(18, "0").slice(0, 8).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

function printPlan(deployer) {
  console.log("Xaverus Human Proof deploy plan (X Layer mainnet, chain 196)");
  console.log("RPC:", rpcUrl);
  if (deployer) console.log("Deployer:", deployer);
  console.log("Writer (registry):", writer);
  console.log("");
  if (existingRegistry) {
    console.log("1. Registry: reuse", existingRegistry, "(no deploy)");
  } else {
    console.log(`1. Deploy XaverusHumanProofRegistry(writer=${writer})`);
    console.log(`   measured gas: ${REGISTRY_DEPLOY_GAS}`);
  }
  console.log("2. Deploy XaverusPassportFactory(");
  console.log(`     registry=${existingRegistry ?? "<new registry>"},`);
  console.log(`     asset=${asset},`);
  console.log(`     perTxLimit=${perTx} (${Number(perTx) / 1e6} USDC),`);
  console.log(`     dailyLimit=${daily} (${Number(daily) / 1e6} USDC))`);
  console.log(`   measured gas: ${FACTORY_DEPLOY_GAS}`);
  console.log("");
  console.log(`Total measured gas: ${totalGas}`);
  console.log(
    `Estimated cost at the reference gas price (${REFERENCE_GAS_PRICE_WEI} wei, measured 19 Nov 2026): ` +
      `~${formatOkb(totalGas * REFERENCE_GAS_PRICE_WEI)} OKB (live price may differ slightly)`,
  );
}

if (!pk) {
  console.log("PRIVATE_KEY not set — dry run, nothing will be sent.\n");
  printPlan();
  console.log("\nFoundry cast equivalent (needs forge + the repo's contracts/):");
  if (!existingRegistry) {
    console.log("  cast create contracts/XaverusHumanProofRegistry.sol:XaverusHumanProofRegistry \\");
    console.log(`    --rpc-url ${rpcUrl} \\`);
    console.log(`    --private-key $PRIVATE_KEY ${writer}`);
  }
  console.log("  cast create contracts/XaverusPassportFactory.sol:XaverusPassportFactory \\");
  console.log(`    --rpc-url ${rpcUrl} \\`);
  console.log(`    --private-key $PRIVATE_KEY ${existingRegistry ?? "<REGISTRY>"} ${asset} ${perTx} ${daily}`);
  console.log("\nTo deploy with this script, re-run with PRIVATE_KEY set (and --yes to send).");
  process.exit(0);
}

const account = (() => {
  try {
    return privateKeyToAccount(pk.startsWith("0x") ? pk : `0x${pk}`);
  } catch {
    fail("PRIVATE_KEY is not a valid private key.");
  }
})();

if (!yes) {
  printPlan(account.address);
  console.log("\nNothing sent. Re-run with --yes to deploy.");
  process.exit(1);
}

const publicClient = createPublicClient({chain: xlayer, transport: http(rpcUrl)});
const walletClient = createWalletClient({account, chain: xlayer, transport: http(rpcUrl)});

const chainId = await publicClient.getChainId();
if (chainId !== CHAIN_ID) {
  fail(`Refusing to deploy: RPC reports chain id ${chainId}, expected ${CHAIN_ID} (X Layer mainnet).`);
}

const gasPrice = await publicClient.getGasPrice();
const estimate = totalGas * gasPrice;
console.log(`Live gas price: ${gasPrice} wei — estimated total cost ~${formatOkb(estimate)} OKB`);
const balance = await publicClient.getBalance({address: account.address});
console.log(`Deployer balance: ${formatOkb(balance)} OKB`);
if (balance < estimate) {
  fail(
    `Deployer balance (${formatOkb(balance)} OKB) is below the estimate (${formatOkb(estimate)} OKB). ` +
      "Fund the deployer wallet and re-run.",
  );
}

let registry = existingRegistry;
if (registry) {
  console.log("\nVerifying existing registry", registry);
  const onChainWriter = await publicClient.readContract({
    address: registry,
    abi: registryArtifact.abi,
    functionName: "writer",
  });
  if (getAddress(onChainWriter) !== writer) {
    fail(`Existing registry writer is ${onChainWriter}, but --writer is ${writer}. Refusing to continue.`);
  }
  console.log("Registry writer matches --writer. Reusing it.");
} else {
  console.log("\nDeploying XaverusHumanProofRegistry...");
  const hash = await walletClient.deployContract({
    abi: registryArtifact.abi,
    bytecode: registryArtifact.bytecode.object,
    args: [writer],
    chain: xlayer,
  });
  console.log("tx hash:", hash);
  const receipt = await publicClient.waitForTransactionReceipt({hash});
  registry = getAddress(receipt.contractAddress);
  console.log("Registry deployed at:", registry);
}

console.log("\nDeploying XaverusPassportFactory...");
const factoryHash = await walletClient.deployContract({
  abi: factoryArtifact.abi,
  bytecode: factoryArtifact.bytecode.object,
  args: [registry, asset, perTx, daily],
  chain: xlayer,
});
console.log("tx hash:", factoryHash);
const factoryReceipt = await publicClient.waitForTransactionReceipt({hash: factoryHash});
const factory = getAddress(factoryReceipt.contractAddress);
console.log("Factory deployed at:", factory);

console.log("\nVerifying wiring on-chain...");
const [factoryRegistry, factoryAsset, factoryPerTx, factoryDaily] = await Promise.all([
  publicClient.readContract({address: factory, abi: factoryArtifact.abi, functionName: "registry"}),
  publicClient.readContract({address: factory, abi: factoryArtifact.abi, functionName: "asset"}),
  publicClient.readContract({address: factory, abi: factoryArtifact.abi, functionName: "perTxLimit"}),
  publicClient.readContract({address: factory, abi: factoryArtifact.abi, functionName: "dailyLimit"}),
]);
if (getAddress(factoryRegistry) !== registry) fail(`Factory registry is ${factoryRegistry}, expected ${registry}.`);
if (getAddress(factoryAsset) !== asset) fail(`Factory asset is ${factoryAsset}, expected ${asset}.`);
if (factoryPerTx !== perTx || factoryDaily !== daily) {
  fail(`Factory limits are ${factoryPerTx}/${factoryDaily}, expected ${perTx}/${daily}.`);
}
console.log("Wiring verified: factory points at the registry, asset and limits match.");

console.log("\nDone. Next steps:");
console.log("1. In Vercel (Production), set XAVERUS_PASSPORT_FACTORY=" + factory + " and redeploy.");
console.log("2. Record the user's proof: node scripts/record-proof.mjs --wallet <wallet> --registry " + registry);
console.log("   (needs the writer key as XAVERUS_WRITER_PRIVATE_KEY).");
console.log("3. Then mint from /mint.");
