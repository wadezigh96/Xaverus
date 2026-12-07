import {getAddress} from "viem";
import type {OAuthStateEntry, OAuthStateStore} from "./x-oauth.ts";

/**
 * KV-backed OAuth state store: in-flight X OAuth state (state value plus
 * PKCE verifier) persisted in Vercel KV, so a flow completes even when
 * Vercel serves its authorize and callback halves from different
 * serverless instances. Selected by getOAuthStateStore when KV is
 * configured; otherwise the server uses the in-memory store.
 *
 * Keys are namespaced `xaverus:oauth:<state>`. Only the wallet, the
 * PKCE verifier, and the creation time are stored; the verifier is
 * short-lived and TTL'd. No secret is stored.
 *
 * This module owns only the store. The TTL comes from the caller
 * (OAUTH_STATE_TTL_MS, passed in by the selection code in x-oauth.ts),
 * so this module has no runtime dependency on x-oauth.ts.
 */

/** Key namespace for in-flight X OAuth state in Vercel KV. */
const OAUTH_STATE_KEY_PREFIX = "xaverus:oauth:";

/** Key for one in-flight X OAuth state value in Vercel KV. */
function oauthStateKey(state: string): string {
  return `${OAUTH_STATE_KEY_PREFIX}${state}`;
}

/**
 * The small KV surface the store uses: write one key with an expiry,
 * and atomically read-and-delete one key. The real client comes from
 * createClient; tests inject a stub. Kept minimal so the stub stays
 * faithful and the store never depends on KV internals.
 */
export type OAuthStateKvClient = {
  set(key: string, value: OAuthStateEntry, opts: {ex: number}): Promise<unknown>;
  getdel<T>(key: string): Promise<T | null>;
};

/**
 * Validate a value read back from KV: the wallet must be a valid
 * address, the verifier a non-empty string, the creation time a sane
 * number. A corrupt value fails loudly naming the key, never silently
 * as "missing", so a poisoned key cannot masquerade as an unknown
 * state. The wallet is returned checksummed, as getAddress does.
 */
function parseOAuthStateEntry(key: string, value: unknown): OAuthStateEntry {
  // Message builder only: the throws below are direct `throw` statements
  // so TypeScript narrows the checked values after each guard (it does
  // not narrow after a call to a never-returning helper).
  const corruptMessage = (why: string): string =>
    `Corrupt OAuth state in KV at key ${key}: ${why}.`;
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(corruptMessage("expected an object with wallet, codeVerifier, and createdAt"));
  }
  const v = value as Record<string, unknown>;
  const walletValue = v.wallet;
  if (typeof walletValue !== "string") {
    throw new Error(corruptMessage("wallet is missing or not a string"));
  }
  let wallet: OAuthStateEntry["wallet"];
  try {
    wallet = getAddress(walletValue);
  } catch {
    throw new Error(corruptMessage(`wallet ${JSON.stringify(walletValue)} is not a valid address`));
  }
  const codeVerifierValue = v.codeVerifier;
  if (typeof codeVerifierValue !== "string" || codeVerifierValue.length === 0) {
    throw new Error(corruptMessage("codeVerifier is missing or empty"));
  }
  const createdAtValue = v.createdAt;
  if (typeof createdAtValue !== "number" || !Number.isFinite(createdAtValue) || createdAtValue <= 0) {
    throw new Error(corruptMessage("createdAt is missing or not a sane number"));
  }
  return {wallet, codeVerifier: codeVerifierValue, createdAt: createdAtValue};
}

export function createKvOAuthStateStore(
  kv: OAuthStateKvClient,
  opts: {ttlMs: number; now?: () => number}
): OAuthStateStore {
  const now = opts.now ?? Date.now;
  return {
    async save(state, entry) {
      await kv.set(oauthStateKey(state), entry, {ex: opts.ttlMs / 1000});
    },
    async consume(state) {
      // getdel is atomic: the entry is read and deleted in one step, so
      // a second consume can never find it, and a corrupt or expired
      // entry is already gone by the time it is rejected here.
      const key = oauthStateKey(state);
      const raw = await kv.getdel<unknown>(key);
      if (raw === null) return undefined;
      const entry = parseOAuthStateEntry(key, raw);
      // Second line of defense behind the KV expiry: an entry whose
      // creation time is older than the TTL is expired even if KV
      // still holds it (clock skew, or a planted value).
      if (now() - entry.createdAt > opts.ttlMs) return undefined;
      return entry;
    },
  };
}
