import {createClient} from "@vercel/kv";
import {getAddress, type Address} from "viem";
import {
  buildBindingMessage,
  isHex64,
  isProofValid,
  key,
  ProofStoreError,
  verifyBindingSignature,
  type HumanProof,
  type ProofStore,
  type XBinding,
} from "./human-proof.ts";
import {readKvConfig} from "./kv-config.ts";

/**
 * KV-backed ProofStore: the binding and proof rules from human-proof.ts,
 * persisted in Vercel KV (Upstash Redis) so bindings and proofs survive
 * redeploys and are shared by every serverless instance. Selected by the
 * shared store when KV_REST_API_URL and KV_REST_API_TOKEN are both set;
 * otherwise the server falls back to the file or memory store.
 *
 * Keys are namespaced per record kind and indexed both ways, so a binding
 * and a proof are each reachable by wallet and by X user id:
 *   xaverus:binding:wallet:<lowercase-address>  (the full X Binding)
 *   xaverus:binding:x:<xUserId>                (the same X Binding)
 *   xaverus:proof:<lowercase-address>          (the full Human Proof)
 *   xaverus:proof:x:<xUserId>                  (the same Human Proof)
 *
 * Uniqueness is guarded by set-if-not-exists writes, X-side first (see
 * claimBothIndexes): the X-side key is claimed before the wallet-side
 * key, and a lost race on the second claim rolls back the first, so no
 * partial binding or proof survives. Claiming the X side first also
 * closes the crash window: a crash between the two writes leaves at
 * most an X-only record, which still blocks any other wallet from
 * claiming that X account, and a retry by the same wallet repairs the
 * missing wallet-side key. A wallet-only record would block nothing.
 * No multi-key transaction is assumed.
 *
 * Proofs carry no KV expiry: proofs do not expire in v1, and the message
 * expiry stays inside the stored record. Only what the other backends
 * store is stored here (wallet, X user id, handle hash, UID hash,
 * signature, expiry); no secret is ever stored.
 *
 * Values read back are validated with the same rules the file store
 * applies; a corrupt value fails loudly with the key named, never
 * silently as "missing".
 */

/**
 * The small KV surface the store uses: read one key, write one key
 * (optionally only if it does not exist yet), delete keys. The real
 * client comes from createClient; tests inject a stub. Kept minimal so
 * the stub stays faithful and the store never depends on KV internals.
 */
export type KvClient = {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: {nx: true}): Promise<"OK" | unknown | null>;
  del(...keys: string[]): Promise<number>;
};

function bindingWalletKey(wallet: string): string {
  return `xaverus:binding:wallet:${key(wallet)}`;
}

function bindingXKey(xUserId: string): string {
  return `xaverus:binding:x:${xUserId}`;
}

function proofWalletKey(wallet: string): string {
  return `xaverus:proof:${key(wallet)}`;
}

function proofXKey(xUserId: string): string {
  return `xaverus:proof:x:${xUserId}`;
}

/** Structural validity of a stored X Binding: the same rules the file store applies. */
function isValidBinding(value: unknown): value is XBinding {
  if (typeof value !== "object" || value === null) return false;
  const b = value as Record<string, unknown>;
  try {
    getAddress(String(b.wallet));
  } catch {
    return false;
  }
  return (
    typeof b.xUserId === "string" &&
    b.xUserId.trim().length > 0 &&
    isHex64(b.xHandleHash) &&
    Number.isFinite(b.boundAt) &&
    (b.boundAt as number) > 0
  );
}

/** Structural validity of a stored Human Proof: the same rules the file store applies. */
function isValidStoredProof(value: unknown): value is HumanProof {
  if (!isProofValid(value as HumanProof)) return false;
  const p = value as HumanProof;
  return p.issuedAt < p.expiresAt;
}

/**
 * Read one record back from KV and validate it: a missing key is
 * undefined, a corrupt value fails loudly with the key named, never
 * silently as "missing".
 */
async function readRecord<T>(
  kv: KvClient,
  kvKey: string,
  kind: "binding" | "proof",
  isValid: (value: unknown) => value is T
): Promise<T | undefined> {
  const value = await kv.get<unknown>(kvKey);
  if (value === null) return undefined;
  if (!isValid(value)) {
    throw new Error(`Vercel KV value is corrupt (bad ${kind}): ${kvKey}.`);
  }
  return value;
}

async function readBinding(kv: KvClient, kvKey: string): Promise<XBinding | undefined> {
  return readRecord(kv, kvKey, "binding", isValidBinding);
}

async function readProof(kv: KvClient, kvKey: string): Promise<HumanProof | undefined> {
  return readRecord(kv, kvKey, "proof", isValidStoredProof);
}

/** A record indexed both ways: by wallet and by X user id. */
type TwoWayIndexed = {
  wallet: Address;
  xUserId: string;
};

/**
 * How many times the two-key claim is retried when the X-side key
 * vanishes between a lost claim and the read that follows it (a
 * concurrent writer rolled it back). Vanishing is rare and each retry
 * re-reads fresh state, so three attempts is ample; past that the
 * contention is pathological and the caller is told to try again.
 */
const MAX_CLAIM_ATTEMPTS = 3;

/**
 * Claim both indexes of one record, X-side first, with set-if-not-exists
 * writes. Shared by recordBinding and issueProof: the two-key dance is
 * the same, only the record and the conflict errors differ.
 *
 * Why X-side first: the X account is the scarce identity (one X account
 * binds to at most one wallet), so its key is the lock that must exist
 * first. A crash between the two writes then leaves at most an X-only
 * record, and that record still guards the rule: any other wallet
 * claiming the same X account loses the X claim and is refused. Had the
 * wallet side been claimed first, a crash would leave a wallet-only
 * record that blocks nothing, and a later claim for the same X account
 * with a different wallet would succeed. The X-only residue is
 * self-healing: a retry by the same wallet repairs the missing
 * wallet-side key from the indexed record and returns it, so no second,
 * divergent record is ever created.
 *
 * Case analysis (both keys are claimed with set-if-not-exists):
 * - X claim wins, wallet claim wins: the pair is recorded; return it.
 * - X claim loses, X key holds the same wallet: a previous attempt
 *   crashed after the X claim, or a concurrent writer claimed it for
 *   this pair. Repair the wallet key from the indexed record (or, if a
 *   concurrent writer already repaired it, return the wallet-side
 *   record) and return the existing record: idempotent.
 * - X claim loses, X key holds a different wallet: onXConflict.
 * - X claim wins, wallet claim loses, wallet key holds the same X
 *   account: a concurrent writer completed this pair (by repairing the
 *   wallet key after losing the X claim to us). Converge the X key we
 *   own to the winner's record and return it.
 * - X claim wins, wallet claim loses, wallet key holds a different X
 *   account: roll back the X key just claimed and throw
 *   onWalletConflict. Only this writer could hold that X key (it was
 *   claimed with set-if-not-exists just above), so deleting it cannot
 *   remove another writer's record.
 * - A key vanishes between a lost claim and the read that follows
 *   (a concurrent rollback deleted it): retry the whole claim, since
 *   the account is free again.
 */
async function claimBothIndexes<T extends TwoWayIndexed>(args: {
  kv: KvClient;
  xKey: string;
  walletKey: string;
  record: T;
  read: (kvKey: string) => Promise<T | undefined>;
  onXConflict: () => Error;
  onWalletConflict: () => Error;
}): Promise<T> {
  const {kv, xKey, walletKey, record, read, onXConflict, onWalletConflict} = args;
  for (let attempt = 0; attempt < MAX_CLAIM_ATTEMPTS; attempt++) {
    const xClaimed = await kv.set(xKey, record, {nx: true});
    if (xClaimed === null) {
      const existing = await read(xKey);
      if (!existing) continue;
      if (key(existing.wallet) !== key(record.wallet)) throw onXConflict();
      const repaired = await kv.set(walletKey, existing, {nx: true});
      if (repaired !== null) return existing;
      const byWallet = await read(walletKey);
      if (!byWallet) continue;
      if (byWallet.xUserId === record.xUserId) return byWallet;
      throw onWalletConflict();
    }
    const walletClaimed = await kv.set(walletKey, record, {nx: true});
    if (walletClaimed !== null) return record;
    const winner = await read(walletKey);
    if (!winner) continue;
    if (winner.xUserId === record.xUserId) {
      await kv.set(xKey, winner);
      return winner;
    }
    await kv.del(xKey);
    throw onWalletConflict();
  }
  throw new Error(
    `Vercel KV claim failed after ${MAX_CLAIM_ATTEMPTS} attempts: the X index kept vanishing. Try again.`
  );
}

export function createKvProofStore(kv: KvClient): ProofStore {
  return {
    async getBinding(wallet) {
      return readBinding(kv, bindingWalletKey(wallet));
    },

    async recordBinding(args) {
      const wallet = getAddress(args.wallet);
      if (!args.xUserId.trim()) throw new Error("X user id must not be empty.");
      if (!isHex64(args.xHandleHash)) {
        throw new Error("X handle hash must be 64 hex chars.");
      }
      const walletKey = bindingWalletKey(wallet);
      const xKey = bindingXKey(args.xUserId);
      const existingByWallet = await readBinding(kv, walletKey);
      if (existingByWallet) {
        // Re-authorizing the SAME X account for the SAME wallet is a
        // no-op success, not an error: the user may press Connect X again
        // after a confusing redirect, and the callback must then land on
        // /mint?x=connected. Only a DIFFERENT X account is a conflict.
        if (existingByWallet.xUserId === args.xUserId) return existingByWallet;
        throw new ProofStoreError("WALLET_ALREADY_BOUND", "This wallet is already bound to an X account.");
      }
      // No X-side pre-read: the claim below IS the check, so the
      // crash-repair case (an X-only binding from a crashed write) is
      // handled in exactly one place, inside claimBothIndexes.
      const binding: XBinding = {
        wallet,
        xUserId: args.xUserId,
        xHandleHash: args.xHandleHash,
        boundAt: Math.floor(Date.now() / 1000),
      };
      return claimBothIndexes({
        kv,
        xKey,
        walletKey,
        record: binding,
        read: (kvKey) => readBinding(kv, kvKey),
        onXConflict: () =>
          new ProofStoreError("X_ALREADY_BOUND", "This X account is already bound to a wallet."),
        onWalletConflict: () =>
          new ProofStoreError("WALLET_ALREADY_BOUND", "This wallet is already bound to an X account."),
      });
    },

    async issueProof(args) {
      const wallet = getAddress(args.wallet);
      const walletKey = proofWalletKey(wallet);
      const xKey = proofXKey(args.xUserId);
      const binding = await readBinding(kv, bindingWalletKey(wallet));
      if (!binding || binding.xUserId !== args.xUserId) {
        throw new ProofStoreError(
          "NO_BINDING",
          "No X Binding for this wallet and X account. Connect X first."
        );
      }
      const now = args.now ?? Math.floor(Date.now() / 1000);
      if (args.expiresAt <= now) {
        throw new ProofStoreError("EXPIRED", "Binding message expired. Sign a fresh message.");
      }
      if (await readProof(kv, walletKey)) {
        throw new ProofStoreError("ALREADY_HAS_PROOF", "This wallet already has a Human Proof.");
      }
      const message = buildBindingMessage({
        wallet,
        xUserId: args.xUserId,
        okxUidHash: args.okxUidHash,
        expiresAt: args.expiresAt,
      });
      const ok = await verifyBindingSignature({message, signature: args.signature, wallet});
      if (!ok) {
        throw new ProofStoreError("BAD_SIGNATURE", "Signature does not match the minting wallet.");
      }
      const proof: HumanProof = {
        wallet,
        xUserId: args.xUserId,
        xHandleHash: binding.xHandleHash,
        okxUidHash: args.okxUidHash,
        signature: args.signature,
        issuedAt: now,
        expiresAt: args.expiresAt,
      };
      // The proof key is claimed only after the binding and signature
      // checks pass, so a refused claim leaves nothing behind.
      // Crash-retry semantics: if the X index already holds a proof for
      // this wallet, a previous issueProof crashed after claiming the X
      // key, so the wallet ALREADY has a proof. The claim helper repairs
      // the wallet key from that indexed proof and returns it, rather
      // than refusing ALREADY_HAS_PROOF: refusing while getProof finds
      // nothing would leave the wallet unable to read its proof or
      // issue a new one. A retry never creates a second, divergent
      // proof record for the same wallet.
      return claimBothIndexes({
        kv,
        xKey,
        walletKey,
        record: proof,
        read: (kvKey) => readProof(kv, kvKey),
        onXConflict: () =>
          new ProofStoreError("ALREADY_HAS_PROOF", "This X account already has a Human Proof."),
        onWalletConflict: () =>
          new ProofStoreError("ALREADY_HAS_PROOF", "This wallet already has a Human Proof."),
      });
    },

    async getProof(wallet) {
      return readProof(kv, proofWalletKey(wallet));
    },

    async getProofByX(xUserId) {
      return readProof(kv, proofXKey(xUserId));
    },

    async hasProof(wallet) {
      return (await readProof(kv, proofWalletKey(wallet))) !== undefined;
    },
  };
}

/**
 * Build a KV-backed proof store from the environment: KV_REST_API_URL
 * plus KV_REST_API_TOKEN, the pair Vercel injects when a KV store is
 * linked to the project. Throws when either is missing, so a caller
 * that selected KV without its configuration fails loudly at startup
 * instead of failing on the first mint.
 */
export function createKvProofStoreFromEnv(env: NodeJS.ProcessEnv = process.env): ProofStore {
  const config = readKvConfig(env);
  if (!config) {
    throw new Error("Vercel KV is not configured: KV_REST_API_URL and KV_REST_API_TOKEN must both be set.");
  }
  return createKvProofStore(createClient(config));
}
