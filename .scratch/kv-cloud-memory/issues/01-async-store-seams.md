# 01: Async store seams + @vercel/kv dependency

**What to build:** the prefactor the KV backends stand on: both store
interfaces go async, every caller awaits, and the official KV client
dependency is installed. No behaviour changes: after this ticket the
site works exactly as before, on the memory and file stores, with the
full suite green.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The proof store interface is async: record, read, and check
      operations return promises; the issue-proof operation stays async
      as it already is
- [ ] The OAuth state store interface is async: save and consume return
      promises; the OAuth begin/complete helpers await them
- [ ] The memory and file backends honour the async interface, with
      their rules unchanged (including idempotent re-binding of the
      same wallet and X account)
- [ ] Every caller awaits: the mint routes, the OAuth flow, and the
      demo, fork-test, and anchoring scripts
- [ ] The official KV client dependency is installed and locked
      (plain `npm install` fails ERESOLVE in this repo; use `--force`),
      and a fresh `npm ci` succeeds afterwards
- [ ] All pre-existing unit tests are updated to the async interface
      and pass; the route checks and the production build pass
- [ ] No route contract changes; no new behaviour of any kind
