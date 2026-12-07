# Guide: Setting Up Cloud Storage (Vercel KV / Redis) for Xaverus

This guide sets up the cloud storage where Xaverus keeps X Bindings and
Human Proofs. Without this storage, bindings and proofs only live in the
memory of one server machine: as soon as the site is redeployed,
everything is lost and the user has to press Connect X again from the
start. With this storage, bindings and proofs survive redeploys, and the
X OAuth flow no longer fails just because its two steps were served by
different machines.

What you need: a browser and the same Vercel account as the Xaverus
project. Nothing needs to be installed, and no value needs to be typed
by hand — Vercel fills everything in automatically.

> **One thing about the name:** the old product called "Vercel KV" has
> not been sold since December 2024. Its replacement is **Redis from
> Upstash** via the **Vercel Marketplace** — exactly the same function,
> and the integration still fills in the `KV_REST_API_URL` and
> `KV_REST_API_TOKEN` variables that the Xaverus code reads. So if you
> see "Upstash" or "Redis" in your dashboard instead of "KV", that is
> indeed the right path. This guide was written as of 19 Nov 2026; if
> the dashboard button labels have changed slightly, just follow the
> flow: create a Redis store, connect it to the xaverus project, then
> redeploy.

## Step 1: Create a Redis store in the Vercel dashboard

1. Open https://vercel.com/dashboard in your browser and sign in.
2. Open the **Storage** tab (in the dashboard's top menu).
3. Find the option to add storage from the Marketplace — usually a
   **Create** or **Add** button — then choose **Upstash** / **Redis**.
   (If the dashboard takes you to the Marketplace page, search for
   **Upstash** there and press **Add** / **Install**.)
4. Fill in a store name, for example `xaverus-kv`.
5. Choose the region closest to where the Vercel functions run
   (Singapore / `sin1` is a sensible choice for users in Indonesia;
   any region still works).
6. Continue until the store is created.

## Step 2: Connect the store to the xaverus project

1. While creating the store, the dashboard usually offers the
   **Connect a Project** step right away. Choose the **xaverus**
   project.
2. Make sure the **Production** environment is selected too (usually
   selected by default). Preview may be included; Development is not
   needed — local development does not need KV (see Step 5).
3. Press **Connect** / **Create** until done.

If the connect-project step was skipped, it can still be done later:
open **Storage**, choose the newly created store, then look for the
**Connect to Project** / **Connect Store** button and choose the
xaverus project.

## Step 3: Make sure the env variables were filled in automatically

Vercel fills in these two variables itself when the store is connected
— you do not need to type their values:

| Name | Contents |
| --- | --- |
| `KV_REST_API_URL` | REST address of the Redis store (filled in by Vercel) |
| `KV_REST_API_TOKEN` | Token for accessing the store (filled in by Vercel, secret) |

Check briefly:

1. In the Vercel dashboard, open the **xaverus** project.
2. Open **Settings → Environment Variables**.
3. Make sure `KV_REST_API_URL` and `KV_REST_API_TOKEN` are in the list
   for the **Production** environment.

The Xaverus code only uses KV when **both** of these variables exist.
If one is missing, the site silently falls back to memory storage —
see the troubleshooting table below.

> **Never copy this token into chat, into a file that goes to GitHub,
> or to anyone.** This token is a server key. Only the variable name
> may be shared, never its value.

## Step 4: Redeploy so the new deployment uses it

New env variables are only read by deployments created after the
variable exists. The currently live deployment does not automatically
pick them up.

1. In the Vercel dashboard, open the **xaverus** project, then the
   **Deployments** tab.
2. Open the latest deployment, press the **⋯** (three dots) menu, then
   **Redeploy**.
3. Wait until its status is **Ready**.

Or: push any commit to the `main` branch — Vercel will deploy
automatically and the new deployment already uses KV.

## Step 5: Press Connect X once more (only this once)

After the KV deployment is live, **press Connect X once more** on the
mint page (`https://xaverus.vercel.app/mint`) and allow it on X as
usual.

This is needed because the old binding lived in the memory of the old
deployment — as soon as the old deployment is replaced, that binding is
lost with it and cannot be moved. This is a one-time reset: from here
on, bindings and proofs are stored in the cloud and will not be lost
again on redeploy. Pressing Connect X with the same X account will not
error — the system recognizes the same pair and accepts it.

## Local development still works without KV

On your own computer (`npm run dev`), nothing needs to be set up:
without `KV_REST_API_URL` and `KV_REST_API_TOKEN`, Xaverus automatically
uses memory storage as before. All tests also run without KV — no test
talks to a real Redis.

If you want to try KV locally, pull the variables from Vercel with
`vercel env pull .env.local` (needs the Vercel CLI and a connected
project). But this is optional; normal development does not need it.

## What is stored, and what is never stored

KV stores exactly the data that was previously in memory — nothing new:

- Wallet address, X user id, X handle hash, OKX UID hash, wallet
  signature, and proof expiry.
- The in-flight X OAuth state, including the one-time secret code
  (PKCE verifier) for completing that login. This code **only lives
  10 minutes** and then disappears on its own, and can only be used
  once.

What is **never** stored in KV: X password, OKX password, OKX API key,
raw OKX UID (only its hash), X access token (used once then discarded),
and any private key. Full details are in
[docs/HUMAN_PROOF_MINTING.md](HUMAN_PROOF_MINTING.md).

## If something goes wrong

| Symptom | Likely cause and what to do |
| --- | --- |
| After redeploying, the mint page says the wallet is not bound to X | That is expected the first time — the old binding really cannot be moved. Press Connect X once more (Step 5). From then on the binding survives deploys. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` are not in Environment Variables | The store is not connected to the project. Repeat Step 2 (Storage → choose store → Connect to Project → xaverus, Production). Then redeploy (Step 4). |
| What exists instead is `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` | The integration sometimes uses those names. Add two new variables in **Settings → Environment Variables** (Production): `KV_REST_API_URL` with the same value as `UPSTASH_REDIS_REST_URL`, and `KV_REST_API_TOKEN` with the same value as `UPSTASH_REDIS_REST_TOKEN` (copy the values from the variable list, do not type them from memory). Then redeploy. |
| X OAuth fails with "OAuth state is unknown or expired" | That is the old symptom that should disappear once KV is active. Make sure both KV variables exist (Step 3) and that the live deployment was created after the variables existed (Step 4). If it still fails, try pressing Connect X once more. |
| After redeploying, the binding is lost again | The live deployment was probably created before the KV variables existed, or the variables are only for another environment. Check Step 3 (Production) and redeploy (Step 4). |
| Locally, the binding is lost on every server restart | That is normal without KV: local storage is memory. Not an error — in production (with KV) bindings survive. |

## Security notes

- `KV_REST_API_TOKEN` is a server key: it only lives in Vercel
  Environment Variables (and in `.env.local` if you pull it for local
  use). Never copy, share, or paste it in chat, on GitHub, or anywhere
  else.
- `KV_REST_API_URL` is not a big secret, but it does not need to be
  shared either — it is only useful together with its token.
- Xaverus never stores passwords, API keys, or private keys in KV.
  What is stored is only proof data (mostly hashes) and 10-minute-lived
  X OAuth state.
- If the token leaks (for example, accidentally copied somewhere
  public), regenerate the token from the store page in the dashboard
  (or from the Upstash console), update the variable in Vercel, then
  redeploy.
