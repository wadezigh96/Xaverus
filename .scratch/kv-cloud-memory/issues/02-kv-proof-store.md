# 02: KV-backed proof store + selection

**What to build:** bindings and Human Proofs persist in Vercel KV when
it is configured, so they survive redeploys and are shared by every
serverless instance. When KV is not configured, the store falls back
exactly as today (file-backed when its path is set, else in-memory).

**Blocked by:** 01 (async store seams).

**Status:** ready-for-agent

- [ ] A KV-backed proof store implements the async proof store
      interface, with keys namespaced per record kind and indexed both
      ways (binding by wallet and by X user id; proof by wallet and by
      X user id)
- [ ] The one-wallet-one-X rule holds under the shared store: a
      conflicting pairing is refused with the same machine-readable
      codes, and re-recording the same wallet and X account returns
      the existing binding (no-op success)
- [ ] Uniqueness is guarded by set-if-not-exists writes, with rollback
      of a partially claimed binding when the second claim loses a
      race; no multi-key transaction is assumed
- [ ] Proofs keep their expiry handling (no KV expiry; the message
      expiry stays in the stored record) and their signature checks
- [ ] Values read back from KV are validated with the same rules as
      the file store; a corrupt value fails loudly with the key named
- [ ] The shared proof store singleton selects KV when its URL and
      token are both present, else the file store when its path is
      set, else memory; the choice is documented in code
- [ ] Only what is stored today is stored in KV (wallet, X user id,
      handle hash, UID hash, signature, expiry); no secret is stored
- [ ] Unit tests cover the KV proof store against a stubbed KV client
      (no live KV), including both conflict directions, the idempotent
      re-record, the rollback path, and corrupt-value handling;
      selection tests cover KV present, KV absent, and file path set
- [ ] All pre-existing tests, the route checks, and the production
      build still pass
