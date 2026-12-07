# 04: Docs, setup guide, and build log

**What to build:** everything a human needs to set up and understand
the cloud memory: a step-by-step Indonesian setup guide in the style
of the existing Privy guide, updated storage documentation, and a
build log entry recording what changed and why.

**Blocked by:** 02 (KV proof store), 03 (KV OAuth state store).

**Status:** ready-for-agent

- [ ] A KV setup guide in Indonesian covers: creating a KV store in
      the Vercel dashboard, linking it to the xaverus project,
      redeploying, what the injected env vars are, that local dev
      works without KV, and that the user presses Connect X once more
      after the KV deployment (the old in-memory binding cannot be
      carried over)
- [ ] The guide notes the PKCE verifier is stored short-lived with a
      ten-minute TTL, and that no secret is ever stored in KV
- [ ] The human-proof minting doc's storage section and env var table
      describe the KV backend, the selection precedence (KV, then
      file, then memory), and the key namespace
- [ ] The env example lists the KV variables with placeholders only
      (no real values)
- [ ] The build log records the change: what was built, the files,
      the verification results, and the remaining human step (create
      the KV store in the Vercel dashboard)
- [ ] All pre-existing tests, the route checks, and the production
      build still pass
