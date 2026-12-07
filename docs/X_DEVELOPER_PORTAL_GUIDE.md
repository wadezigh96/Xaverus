# Guide: Creating an App in the X Developer Portal

This guide is for creating the X app used by Xaverus's human-proof
minting feature. This app is what lets users connect their X.com
accounts when minting a Safety Passport.

> **Status (19 Nov 2026): the Xaverus Mint app has already been
> created** and its OAuth settings have already been saved in the
> portal (Web App type, Callback URI + Website URL + Terms of Service
> filled in). The OAuth 2.0 Client ID has been confirmed and
> configured locally. The steps below still apply as a reference —
> for example if the settings need to be changed or the Client Secret
> needs to be regenerated — but you do not need to create a new app.
> What remains: filling in the Client Secret in Vercel (Step 7) and
> end-to-end OAuth verification on the live site after deploy.

What you need: an X.com account and a browser. No credit card needed —
the Free plan is enough, because Xaverus only reads the account's ID
and username (the `tweet.read` and `users.read` permissions — both
read-only; X refuses to read the profile if the permission is only
`users.read`).

> **Important to remember:** the Client Secret is a secret. Never
> paste it in chat, never commit it to GitHub. The Client ID is not
> secret, so it is safe to share.

## Step 1: Open the X Developer Portal

1. Open https://developer.x.com/ in your browser.
2. Sign in with your X.com account.

## Step 2: Create a Project

1. On the portal's main page, press the **Create Project** button
   (or **+ Create Project**).
2. Enter the Project name, for example `Xaverus`.
3. Choose what the Project is for: pick the closest one, for example
   **Making a bot** or **Exploring the API** — this choice does not
   affect how the app works.
4. Press **Next** until the Project is fully created.

## Step 3: Create an App inside the Project

1. Inside the newly created Project, press **+ Add App** (or
   **Create App**).
2. Enter the App name, for example `Xaverus Mint`.
3. Press **Create** / **Next** until the App is fully created.

## Step 4: Set up User authentication settings

1. Open the newly created App's page.
2. Find the **User authentication settings** section, then press
   **Set up** (or **Edit** if it already exists).
3. Enable **OAuth 2.0**.
4. Choose the App type: **Web App, Automated App or Bot**.
   (The Native type can also be used, but Web App is the right
   choice for Xaverus.)
5. Fill in **Callback URI / Redirect URL** with this address,
   exactly as-is (including `/api/mint/x/callback` at the end):
   - For production (Vercel): `https://xaverus.vercel.app/api/mint/x/callback`
   - For trying it on your own computer: `http://localhost:3000/api/mint/x/callback`
   - If your production domain is different, change only the front
     part — the end stays `/api/mint/x/callback`.
   - The Callback URL must be **exactly** the same as what you will
     later enter in `X_REDIRECT_URI`. One letter different, and X
     will refuse the login.
6. Fill in **Website URL** with the app's address, for example
   `https://xaverus.vercel.app`.
7. Fill in **Terms of Service URL** — required. If this field is
   empty, X refuses to save with a 400 error and no explanation.
   Fill it in with the app's address, for example
   `https://xaverus.vercel.app`, if there is no terms-of-service page
   of your own yet.
8. Press **Save**.

## Step 5: Get the Client ID and Client Secret

1. On the App page, open the **Keys and tokens** tab.
2. In the **OAuth 2.0 Client ID and Client Secret** section, press
   **Generate** (or **Regenerate**) if there isn't one yet.
3. Copy the **Client ID** and **Client Secret** that appear.
4. **The Client Secret is only shown once.** Save it somewhere safe
   (for example a password manager). If it is lost, you can
   regenerate it on the same page.

## Step 6: Fill in the environment variables (local)

1. In the Xaverus repo folder, open the `.env.local` file (create a
   new one if it doesn't exist yet — this file does not go to
   GitHub).
2. Add these three lines, with the values from Step 5:

   ```bash
   X_CLIENT_ID=<Client ID from the portal>
   X_CLIENT_SECRET=<Client Secret from the portal>
   X_REDIRECT_URI=http://localhost:3000/api/mint/x/callback
   ```

3. Save the file. Never put `.env.local` on GitHub.
4. Restart the local server (`npm run dev`) so the new variables
   are read.

## Step 7: Fill in the environment variables (production, Vercel)

1. Open the Vercel dashboard, select the Xaverus project.
2. Open **Settings → Environment Variables**.
3. Add these three variables (the Client ID and Client Secret values
   are the same as in Step 5):

   | Name | Value |
   | --- | --- |
   | `X_CLIENT_ID` | Client ID from the portal |
   | `X_CLIENT_SECRET` | Client Secret from the portal |
   | `X_REDIRECT_URI` | `https://xaverus.vercel.app/api/mint/x/callback` |

4. Save, then redeploy the project so the new variables are used.
5. Check: `X_REDIRECT_URI` in production must be exactly the same
   as the Callback URL you entered in the portal in Step 4.

## Step 8: Try connecting X

1. Open the mint page: `https://xaverus.vercel.app/mint`
   (or `http://localhost:3000/mint` for local).
2. Enter the wallet address, then press **Connect X**.
3. The browser moves to X.com. Press **Authorize app** to approve.
4. The browser returns to the mint page with X status **CONNECTED**
   and the X user ID shown automatically. Done!

## If something goes wrong

| Symptom | Likely cause |
| --- | --- |
| The mint page shows "X connection failed" | Check the three variables in `.env.local` / Vercel are filled in and the server has been restarted / redeployed. |
| X shows an error during authorize | The Callback URL in the portal is not exactly the same as `X_REDIRECT_URI`. Compare letter by letter. |
| A 400 error with no explanation when saving settings in the portal | The **Website URL** or **Terms of Service URL** field is empty. Fill in both, then save again. |
| Client Secret lost | Regenerate it in the **Keys and tokens** tab, then update `X_CLIENT_SECRET` in `.env.local` and Vercel. |

## Security notes

- Xaverus only asks for the `tweet.read` and `users.read`
  permissions: reading the X account's ID and username. Both are
  read-only; this app **cannot** post, read DMs, or change your
  account.
- Xaverus never asks for or stores your X password. Login always
  happens on the X.com site itself, not on Xaverus.
- The Client Secret is only used by the server to exchange the
  authorization code. It is never sent to the user's browser.
