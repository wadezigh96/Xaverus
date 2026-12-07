# Factory + Registry Deploy Plan (X Layer Mainnet)

Status: plan. **No transaction has been sent yet.** This document was
prepared 19 Nov 2026 with the user's approval ("Ya, siapkan deploy
factory" — "Yes, prepare the factory deploy").

**User's choice (19 Nov 2026, 14.48 WIB): option B — commands in
Termux.** The tools are already built (not yet pushed):
`scripts/deploy-human-proof.mjs` + `scripts/record-proof.mjs` +
committed bytecode artifacts in `scripts/deploy-artifacts/` (so no
Foundry is needed on the phone) + offline tests for both + the
`docs/TERMUX_DEPLOY_GUIDE.md` guide. Proof recording uses the
`record-proof.mjs` script (manual, from Termux); automatic recording by
the server is still follow-up work, not yet built.

## Current state

- The first live Human Proof was issued (19 Nov 2026, 14.31 WIB): X
  connected, UID claimed, signature confirmed. Steps 1–3 work end to
  end.
- Step 4 (mint) is blocked: the registry (`XaverusHumanProofRegistry`)
  and the factory (`XaverusPassportFactory`) only exist as code +
  local tests, not yet deployed to X Layer mainnet.
  `/api/mint/passport` answers `transaction: null` until
  `XAVERUS_PASSPORT_FACTORY` is filled in.
- The `XaverusPassport.sol` contract is unchanged (ADR-0003): the gate
  lives in the factory, not inside the passport.

## Transaction sequence (4 transactions)

All costs are calculated from measured gas (Foundry gas report) × the
current X Layer gas price, 20.000.001 wei (~0,02 gwei, measured live
19 Nov 2026). The gas price may change, but X Layer is consistently
very cheap.

| # | Transaction | Signer | Measured gas | Cost (±) |
| --- | --- | --- | --- | --- |
| 1 | Deploy registry | Deployer wallet (user) | 208.622 | 0,0000042 OKB |
| 2 | Deploy factory | Deployer wallet (user) | 937.426 | 0,0000187 OKB |
| 3 | `recordProof` of the user's proof | Writer wallet (server) | ≤ 56.373 | 0,0000011 OKB |
| 4 | `mint()` | User wallet | 714.327 | 0,0000143 OKB |
| | **Total** | | | **~0,000038 OKB** |

The 0,0001 OKB proposed by the user is enough for this whole sequence
(about 2,5× the total cost), with change left over for a few extra
mints.

### Details of each transaction

**1. Deploy registry.** Constructor: `writer_` = the writer wallet
address (the only address allowed to record proofs; it cannot be
changed after deployment, so the address must be correct). No other
arguments.

**2. Deploy factory.** Constructor:
- `registry_` = the registry address from step 1
- `asset_` = `0xB6CEceAB302E2E4948951eE7843FC24E92933061` (native USDC on X Layer)
- `perTxLimit_` = `5000000` (5 USDC)
- `dailyLimit_` = `25000000` (25 USDC)

These default policies are the same as in `scripts/deploy-passport.mjs`.

**3. Record the user's proof in the registry.**
`recordProof(wallet, proofHash)` on the registry. `proofHash` =
keccak256 of the signed binding message (`lib/human-proof.ts`
`proofHash()`); it does not reveal the original UID. One wallet can
only be recorded once (`ProofAlreadyRecorded`).

**4. Mint.** `mint()` on the factory. It checks `registry.hasProof`,
then deploys a new `XaverusPassport` and transfers its ownership to
the minter in the same call. `mint()` is not payable (`nonpayable`,
`value: 0x0`): the app charges no fee, only network gas.

After step 2, fill in Vercel (Production):
`XAVERUS_PASSPORT_FACTORY=<factory address>`, then redeploy. After step
3, `hasProof` is true and minting can work right away.

## The two wallets needed

1. **Deployer** — the user's wallet `0xFCeA...5E03` (already recorded
   as owner/deployer in `contracts/README.md`). Signs steps 1–2 and
   the mint (step 4). Needs ±0,0001 OKB.
2. **Writer** — a NEW wallet just for the server, created by the user
   (for example a new account in MetaMask). Its address is used as
   `writer_` when deploying the registry. Its key is entered by the
   user directly into Vercel as an env var (never sent via chat, never
   seen by Muse). This wallet needs a little OKB (±0,0001 OKB is enough
   for ~100 recordings) because the server pays gas for each
   `recordProof`.

Without a writer, nothing can record proofs to the registry and minting
always fails (`NoHumanProof`).

## How to sign the deploy (user's choice needed)

The user only uses a phone, so deploying from the VM terminal is
impossible without the private key — and the private key must never
leave the user's wallet. Two possible ways:

### A. Deploy page in the app (recommended)

A small admin page in the app (for example `/mint/deploy`) that only
the deployer wallet can open. Two buttons: "Deploy registry" then
"Deploy factory", each confirmed in MetaMask like a normal signature.
The resulting deploy addresses are shown for copying into Vercel.

- Advantages: easiest from a phone, no terminal commands, no private
  key leaving the wallet.
- What needs to be built: the deploy page + deployer-only guard (a new
  build, following the skills flow: spec → tickets → TDD →
  code-review).

### B. Commands in Termux

The user clones the repo in Termux, fills in `PRIVATE_KEY`, runs the
deploy script (which needs to be created first, following the
`scripts/deploy-passport.mjs` pattern: without a key it only prints
commands, with a key it deploys).

- Advantages: adds no page to the app.
- Disadvantages: the user handles the private key in the phone
  terminal; the heaviest and most error-prone option.

## What still needs to be built (after the option is chosen)

1. Deploy tooling for the chosen option (deploy page, or registry +
   factory deploy scripts).
2. Server recording path: after a proof is issued, the server
   automatically calls `recordProof` using the writer wallet (as
   designed in `docs/HUMAN_PROOF_MINTING.md` § registry). Currently no
   code calls `recordProof` — only its contract tests.
3. Vercel env var guide for step 4 (factory + writer).

## Ordering notes

- The registry must deploy first (the factory needs its address). The
  writer must already exist before the registry is deployed (its
  address is a constructor argument).
- The user's current proof is stored in server memory and will be lost
  at the next redeploy (until Vercel KV Cloud Memory is done). If it is
  lost before step 3, the user just repeats steps 1–3 (fast now) and
  the new proof is the one recorded.
- The TapeOut anchor is a separate path (proof to a TapeOut container
  for the competition requirement) and is NOT needed for minting to
  work. Minting only needs the registry record.

## Security

- The deployer's private key never leaves the user's wallet.
- The writer key is only held by the user and entered directly into
  Vercel.
- No mainnet transaction is sent without the user's explicit approval
  for each transaction.
