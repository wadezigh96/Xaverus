# Guide: Setting Up Privy for Xaverus

This guide is for setting up Privy, the login service used by the
Xaverus mint page. With Privy, users can sign in with email (a wallet
is then created for them automatically) or with a wallet they already
have (OKX Wallet, MetaMask, and other wallets). Without Privy, the
mint page still works as usual: the user types their own wallet
address.

What you need: a browser and an email address. No credit card needed —
Privy's free plan is enough for Xaverus.

> **Important to remember:** the Privy App Secret is **never** needed
> by Xaverus. Never ask for, copy, or share the App Secret — with
> anyone, in any chat. Only the **App ID** is used, and the App ID is
> a public key: safe to use in the browser and safe to share. This
> guide uses the placeholder `<App ID from the dashboard>`; never
> write a real App ID value into a file that goes to GitHub.

> **If the Xaverus Privy app has already been created**, skip to
> [Step 4](#step-4-copy-the-app-id-into-the-local-env-file).

## Step 1: Create an account and an app in the Privy dashboard

1. Open https://dashboard.privy.io in your browser.
2. Create an account (or sign in if you already have one).
3. Press **Create app** (or **+ New app**).
4. Enter the app name, for example `Xaverus`.
5. Press **Create** until the app is fully created.

## Step 2: Enable email + wallet login

1. In the Privy dashboard, open the Xaverus app.
2. Open the **Authentication** page (login method settings).
3. Enable **Email** — this is what allows login with a code sent to
   the email.
4. Enable **Wallet** — this is what allows login with an external
   wallet (OKX Wallet, MetaMask, and other wallets).
5. Save the settings.

The Xaverus code only shows the login methods that have been enabled
in the dashboard. If Email is not enabled here, the email login
button will not appear on the mint page, even though the code is
ready.

## Step 3: Add domains to allowed domains

Privy only allows login from domains you register. Register the
production domain and the local domain:

1. In the Privy dashboard, open the Xaverus app settings.
2. Find the **Allowed domains** section (domains that are allowed).
3. Add the production domain:
   - `xaverus.vercel.app`
4. Add the local domain (so you can try it on your own computer):
   - `localhost:3000`
5. Save the settings.

If a domain is not registered, login from that domain will be
rejected by Privy — see the troubleshooting table below.

## Step 4: Copy the App ID into the local env file

1. In the Privy dashboard, open the Xaverus app page and find the
   **App ID** (usually shown on the app's main page or in
   **Settings**).
2. In the Xaverus repo folder, open the `.env.local` file (create a
   new one if it doesn't exist yet — this file does not go to
   GitHub).
3. Add this line, with the App ID from the dashboard:

   ```bash
   NEXT_PUBLIC_PRIVY_APP_ID=<App ID from the dashboard>
   ```

4. Save the file. Never put `.env.local` on GitHub.
5. Restart the local server (`npm run dev`) so the new variable is
   read.

## Step 5: Enter the App ID in Vercel (production)

1. Open the Vercel dashboard, select the Xaverus project.
2. Open **Settings → Environment Variables**.
3. Add this variable (the App ID value is the same as in Step 4):

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_PRIVY_APP_ID` | App ID from the Privy dashboard |

4. Save, then redeploy the project so the new variable is used.
5. Check: `xaverus.vercel.app` is already in allowed domains
   (Step 3), otherwise production login will be rejected.

## Step 6: Try logging in on the mint page

1. Open the mint page: `https://xaverus.vercel.app/mint`
   (or `http://localhost:3000/mint` for local).
2. In the first step, press **Log in with email or wallet**.
3. Choose **Email**: enter your email, then enter the one-time code
   (OTP) sent to that email. The code is only valid briefly, so
   enter it as soon as the email arrives — if it has expired,
   request a new code from the login page. After login, a wallet
   is created for you automatically — no need to install anything.
4. Or choose an external wallet (for example **OKX Wallet**):
   approve the connect request in your wallet.
5. After login, the wallet address is filled in automatically on
   the mint page and the UID claim signature and the mint
   transaction use that connected wallet. Done!

## If something goes wrong

| Symptom | Likely cause and what to do |
| --- | --- |
| The "Log in with email or wallet" button does not appear | `NEXT_PUBLIC_PRIVY_APP_ID` is not filled in yet (check `.env.local` for local, or Environment Variables in Vercel for production), or the server has not been restarted / the project has not been redeployed after filling in the variable. |
| Login rejected / Privy says the domain is not allowed | The domain has not been added to **Allowed domains** in the Privy dashboard (Step 3). Add `xaverus.vercel.app` (and `localhost:3000` for local), then try again. |
| Email code (OTP) does not arrive | Check the spam folder. The code is only valid briefly — if it has expired, request a new code from the login page. |
| External wallet login fails | Make sure the wallet extension is installed and not locked, then try again. If you rejected the approval popup, press the login button once more — a rejection is not an error. |
| After login, the page says the wallet is not on X Layer | Press the **Switch to X Layer** button on the mint page and approve the network switch in your wallet. |
| The mint page shows an error message from Privy | Check the App ID in `.env.local` / Vercel is correct and has no spaces or extra characters, then restart / redeploy. |

## Security notes

- The Privy App ID is a public key: it is intentionally visible in
  the web page code and safe to share. It only identifies which app
  is used — it is not a password.
- The Privy App Secret is a server key that Xaverus **never** needs.
  Never copy, share, or paste it anywhere. If anyone asks for it, do
  not give it.
- Xaverus never asks for or stores any password. Email login uses a
  one-time code sent by Privy; wallet login uses approval in your own
  wallet.
- The embedded wallet (the wallet created automatically on email
  login) is created and secured by Privy; Xaverus never sees its
  private key.
