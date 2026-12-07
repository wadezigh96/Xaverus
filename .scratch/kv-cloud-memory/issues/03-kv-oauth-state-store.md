# 03: KV-backed OAuth state store + selection

**What to build:** in-flight X OAuth state (state value plus PKCE
verifier) persists in Vercel KV when it is configured, so an OAuth
flow completes even when Vercel serves its two halves from different
machines. When KV is not configured, the store falls back to memory
exactly as today.

**Blocked by:** 01 (async store seams).

**Status:** ready-for-agent

- [ ] A KV-backed OAuth state store implements the async OAuth state
      store interface, keyed by state value under the shared namespace
- [ ] Entries expire after ten minutes, matching the existing TTL, and
      consuming an entry deletes it (single-use, as today); a missing
      or expired entry consumes to nothing
- [ ] The shared OAuth state singleton selects KV when its URL and
      token are both present, else memory; the choice is documented
      in code
- [ ] Only the wallet, the PKCE verifier, and the creation time are
      stored; the verifier is short-lived and TTL'd (noted in the
      docs ticket)
- [ ] Unit tests cover the KV OAuth state store against a stubbed KV
      client (no live KV), including save/consume round-trip,
      single-use (second consume finds nothing), expiry, and unknown
      state; selection tests cover KV present and KV absent
- [ ] All pre-existing tests, the route checks, and the production
      build still pass
