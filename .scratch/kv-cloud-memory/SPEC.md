# Spec: Vercel KV cloud memory for human-proof minting

Build X Series (X Layer TapeOut Accelerate) — new development on Xaverus.
Branch: `build-x/human-proof-mint`. Status: final — requirements decided
with the user on 19 Nov 2026; no grill phase (the problem and the fix were
already proven live).

Vocabulary follows `GLOSSARY.md`. ADR-0001 governs the OKX UID Claim.
This spec touches storage only: no binding or proof rule changes, no route
contract changes, no contract changes.

## Problem Statement

The Human Proof store (X Bindings and Human Proofs) and the X OAuth state
store live in server memory. On Vercel serverless that memory belongs to
one function instance: a redeploy or an instance rotation wipes every
recorded binding and proof, and an OAuth flow whose authorize and callback
land on different instances fails with "OAuth state is unknown or
expired". Both failure modes were proven live on 19 Nov 2026: one OAuth
attempt failed on unknown state, and the in-memory binding that the user
earned would not survive the next deployment. The file-backed store does
not help on Vercel: the serverless filesystem is ephemeral and per
instance, so it cannot share state either.

## Solution

Move both stores to Vercel KV (Upstash Redis) when it is configured, and
keep the current in-memory store as the fallback when it is not. Bindings,
proofs, and in-flight OAuth state are then shared by every serverless
instance and survive redeploys. Local development and tests keep working
with no KV at all, and the file-backed store keeps working as today when
its path is set.

## User Stories

1. As a person minting, I want my X Binding to survive a redeploy of the
   site, so that I do not have to connect X again every time the site is
   updated.
2. As a person minting, I want my Human Proof to survive a redeploy, so
   that a proof I earned stays earned.
3. As a person minting, I want the X OAuth flow to complete even when
   Vercel serves the two halves of the flow from different machines, so
   that I never see "OAuth state is unknown or expired" again.
4. As a person minting, I want re-pressing Connect X with the same X
   account to succeed, so that a retry after a confusing redirect is not
   an error (the idempotent re-binding rule is preserved).
5. As a person minting, I want one X account to bind to at most one
   wallet, so that a single human cannot mint an army of passports (the
   rule is preserved under the shared store).
6. As a person minting after the KV deployment, I want a clear note that
   I press Connect X once more, so that I understand the one-time reset:
   the old in-memory binding cannot be carried over.
7. As a developer running the site locally, I want everything to work
   with no KV configured, so that local development needs no cloud
   account and no new setup.
8. As a developer running the tests, I want the full suite to run with
   no live KV, so that tests stay fast, hermetic, and runnable anywhere.
9. As a developer, I want the store choice to follow environment
   variables only, so that no secret or endpoint ever lands in the
   repository.
10. As a developer, I want the file-backed store to keep working when
    its path is set, so that the anchoring script's workflow is
    undisturbed.
11. As a developer setting up production, I want a step-by-step guide
    for creating the KV store in the Vercel dashboard and linking it to
    the project, so that the one human step is easy to follow.
12. As a developer, I want the mint routes to behave exactly as before,
    so that no client, script, or judge-facing flow needs to change.
13. As a judge evaluating the submission, I want the storage design
    documented honestly, so that what is shared, what expires, and what
    is never stored can be checked rather than taken on trust.

## Implementation Decisions

- Both store interfaces become asynchronous: every read and write
  returns a promise. KV is an HTTP service and has no synchronous
  client, so the sync interface cannot gain a KV backend. All callers
  (the mint routes, the OAuth flow, the demo, fork-test, and anchoring
  scripts) are updated to await, and the memory and file backends go
  async too, so every backend honours one interface.
- The KV backend uses the official client, built explicitly from the
  URL and token the environment provides, so the client is injectable
  in tests and no ambient singleton is relied on.
- Store selection follows the environment, in this precedence: KV when
  its URL and token are both present; else the file-backed store when
  its path is set (proof store only); else the in-memory store. The
  choice is made once per process, as today.
- Keys are namespaced per record kind and indexed both ways where the
  interface reads both ways: a binding is reachable by wallet and by X
  user id, a proof by wallet and by X user id, an OAuth entry by its
  state value.
- Uniqueness under concurrency is guarded by set-if-not-exists writes,
  claimed X-side first, then wallet-side: a crash between the two
  writes leaves at most an X-only record, which still blocks any other
  wallet from claiming that X account, and a retry by the same wallet
  repairs the missing wallet-side key. A lost race on the second key
  rolls back the first. The proof key is likewise claimed only after
  the binding and signature checks pass. No multi-key transaction is
  assumed. (Corrected during code review: the original wallet-first
  order left a crash window in which a wallet-only binding could let
  a second wallet claim the same X account.)
- OAuth state entries expire after ten minutes, matching the existing
  TTL, and consuming an entry deletes it (single-use, as today).
  Proofs carry no KV expiry: proofs do not expire in v1, and the
  message expiry stays inside the stored record.
- Values read back from KV are validated with the same rules the file
  store applies; a corrupt value fails loudly with the key named,
  never silently as "missing".
- Exactly what is stored today is stored in KV: wallet, X user id,
  handle hash, UID hash, signature, expiry, and the OAuth state plus
  its PKCE verifier. The verifier is short-lived and TTL'd; the guide
  says so. No secret is stored, and no new field is introduced.
- The idempotent re-binding rule is preserved: re-recording the same
  wallet and X account returns the existing binding; a different
  pairing is refused with the same machine-readable codes as today.
- The mint routes keep their contracts and behaviour; the change is
  invisible above the store seam.

## Testing Decisions

- Tests verify behaviour through the public store interfaces, never
  through KV internals: a KV-backed store tested against a stubbed
  client that implements only the small surface the implementation
  uses.
- The seams under test are the two store interfaces (now async), the
  selection singletons (KV present vs absent vs file path set), and
  the mint routes over HTTP (the existing route script, running
  against the memory fallback, which covers the async migration
  end to end).
- Prior art: the existing store unit tests and the OAuth unit tests,
  updated to the async interface; the existing route script, unchanged
  in what it asserts.
- No test talks to live KV. No test needs KV environment variables.

## Out of Scope

- Creating the Vercel KV store itself: a human step in the Vercel
  dashboard, done by the parent agent after this code lands (the guide
  covers it).
- Pushing, deploying, or any mainnet transaction.
- Migrating the existing in-memory binding: it cannot be carried over
  (it lives only in the old deployment's memory). The user presses
  Connect X once after the KV deployment; the guide says so.
- Changing any binding or proof rule, any route contract, any
  contract, or the TapeOut anchoring flow. The anchoring script keeps
  using the file store directly.
- A cache in front of KV, and any read-through/write-behind layer: KV
  is the store, not a cache over memory.

## Further Notes

- Plain `npm install` fails ERESOLVE in this repo; dependency changes
  use `npm ci` or `--force` (recorded in the build log).
- The live evidence that motivated this spec: on 19 Nov 2026 the OAuth
  callback log showed "OAuth state is unknown or expired" once, and the
  binding the user earned lived only in one instance's memory. The
  scope fix that unblocked Connect X is unrelated; this spec fixes the
  storage layer underneath it.
