import {createMemoryProofStore, type ProofStore} from "./human-proof.ts";
import {createFileProofStore} from "./human-proof-file-store.ts";
import {
  createKvProofStore,
  createKvProofStoreFromEnv,
  type KvClient,
} from "./human-proof-kv-store.ts";
import {readKvConfig} from "./kv-config.ts";

/**
 * The one shared proof store for the server process. The X OAuth callback
 * records bindings here and the claim/mint routes read them here, so both
 * sides must use this singleton rather than creating their own store.
 *
 * The store is KV-backed (Vercel KV, shared by every serverless instance
 * and surviving redeploys) when KV_REST_API_URL and KV_REST_API_TOKEN are
 * both set; else file-backed (JSON, atomic writes) when
 * XAVERUS_PROOF_STORE_PATH is set, so bindings and proofs survive a
 * restart; otherwise it is in-memory. The choice is made once, when the
 * singleton is first created.
 */

let store: ProofStore | undefined;
/** Test-only: a stub KV client the singleton uses instead of a live one. */
let kvClientForTests: KvClient | undefined;

export function getHumanProofStore(): ProofStore {
  if (!store) {
    // Selection precedence: Vercel KV when its URL and token are both
    // present; else the file-backed store when its path is set; else
    // the in-memory store.
    if (readKvConfig()) {
      store = kvClientForTests ? createKvProofStore(kvClientForTests) : createKvProofStoreFromEnv();
    } else {
      const path = process.env.XAVERUS_PROOF_STORE_PATH?.trim();
      store = path ? createFileProofStore(path) : createMemoryProofStore();
    }
  }
  return store;
}

/** Test-only: drop the singleton so the next call starts empty. */
export function resetHumanProofStore(): void {
  store = undefined;
}

/**
 * Test-only: use this KV client instead of a live one when KV is
 * configured, so the selection tests can prove the singleton picks KV
 * without talking to a live store. Never set in production.
 */
export function setKvClientForTests(client: KvClient | undefined): void {
  kvClientForTests = client;
}
