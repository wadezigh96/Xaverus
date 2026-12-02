# Deploy artifacts (pinned build output)

Two compiled contracts, committed so the deploy scripts work **without
Foundry** (for example on Termux, where installing Foundry is painful):

- `registry.json` — `XaverusHumanProofRegistry` (init code 894 bytes)
- `factory.json` — `XaverusPassportFactory` (init code 4.421 bytes)

Each file keeps only what the deploy scripts need: `abi`,
`bytecode.object` (creation code) and `deployedBytecode.object`.
Compiler: solc 0.8.24+commit.e11b9ed9 (from `forge build`, 19 Nov 2026).

## Regenerating

After any change to `contracts/XaverusHumanProofRegistry.sol` or
`contracts/XaverusPassportFactory.sol`, re-run `forge build` and
re-extract the artifacts (see the extraction in the deploy work notes),
then re-run the script tests — they compare the committed bytecode
against a fresh `forge build` whenever `out/` exists.

## Verification (19 Nov 2026)

The committed bytecode was extracted from a fresh `forge build` and the
measured deployment gas matches the plan in `docs/FACTORY_DEPLOY_PLAN.md`
(registry 208.622 gas, factory 937.426 gas). Do not hand-edit these files.
