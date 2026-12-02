# Deploy Guide from Termux

Deploy the Xaverus registry + factory to X Layer mainnet from a phone,
without Foundry. All you need is Termux, Node, and this repo.

The full plan (cost of each transaction, sequence, security) is in
`docs/FACTORY_DEPLOY_PLAN.md`. The total cost of the whole sequence is
about 0,000038 OKB — 0,0001 OKB is enough for everything.

## What to prepare first

1. Deployer wallet (your current wallet) holding at least 0,0001 OKB.
2. A new writer wallet (a new account in MetaMask) holding at least
   0,0001 OKB. Its address is used when deploying the registry. Only
   you hold its key.
3. Human Proof already issued at `/mint` (steps 1–3 done). If not,
   finish that first — proof recording (step 5) takes the proof hash
   from the site.

## Steps

### 1. Set up the repo in Termux

```sh
pkg install nodejs git
git clone https://github.com/wadezigh96/Xaverus.git
cd Xaverus
git checkout build-x/human-proof-mint
npm ci
```

### 2. Check the deploy plan (no key, safe)

```sh
node scripts/deploy-human-proof.mjs --writer <WRITER_ADDRESS>
```

This command sends nothing. Check its output: writer address correct,
USDC asset, 5/25 USDC limits, and estimated cost.

### 3. Deploy registry + factory

```sh
export PRIVATE_KEY=<deployer_key>
node scripts/deploy-human-proof.mjs --writer <WRITER_ADDRESS> --yes
```

The script will check the network (must be chain 196), check the
deployer balance, then send two transactions. Copy the two addresses +
two transaction hashes it prints:

- Registry: `0x...`
- Factory: `0x...`

If the process is interrupted after the registry is deployed, repeat
with the added `--registry <REGISTRY_ADDRESS>` so the registry is not
deployed twice.

After finishing, close Termux or run `unset PRIVATE_KEY` so the key is
not kept in that session.

### 4. Fill in the factory address in Vercel

1. Open the Vercel dashboard → xaverus project → Settings →
   Environment Variables.
2. Add `XAVERUS_PASSPORT_FACTORY` = the factory address from step 3
   (Production only).
3. Deployments → three dots on the latest deployment → Redeploy.

### 5. Record the proof in the registry

```sh
export XAVERUS_WRITER_PRIVATE_KEY=<writer_key>
node scripts/record-proof.mjs --wallet <YOUR_WALLET_ADDRESS> --registry <REGISTRY_ADDRESS> --yes
```

The script fetches the proof hash from the site automatically, checks
that the key being used is indeed the registry writer, then sends
`recordProof`. When done, `unset XAVERUS_WRITER_PRIVATE_KEY`.

### 6. Mint

Open https://xaverus.vercel.app/mint, step 4 can now be pressed.
Minting only pays network gas (~0,000014 OKB).

## Key security

- Keys are only written via `export` in that Termux session. Do not
  save them in a file, do not send them via chat, do not commit them.
- `PRIVATE_KEY` = the deployer key (step 3).
  `XAVERUS_WRITER_PRIVATE_KEY` = the writer key (step 5). Do not mix
  them up.
- The scripts refuse to run if the RPC is not chain 196, if the balance
  is too low, or if the writer key does not match the registry. The
  error message explains what is wrong.

## If something fails

- **Balance too low**: top up the wallet in question, repeat the same
  command.
- **Registry already deployed but factory not yet**: repeat step 3 with
  `--registry <REGISTRY_ADDRESS>`.
- **"already has a recorded proof"**: that wallet's proof is already
  recorded, nothing needs to be done — mint right away.
- **"No valid proof"** while recording: the proof on the server is
  already gone (redeploy wipes memory until cloud memory is active).
  Repeat steps 1–3 at `/mint`, then repeat step 5.

## Script tests

```sh
node --test scripts/deploy-human-proof.test.mjs scripts/record-proof.test.mjs
```

All tests are offline (they send no transactions, need no real keys).
The tests also compare the committed bytecode with the result of
`forge build` if the `out/` folder exists.
