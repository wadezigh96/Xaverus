# Guide: Using OKX Wallet on the Xaverus Mint Page

This guide is for connecting OKX Wallet to the Xaverus mint page via
the native path: one button talks directly to the OKX Wallet
extension in your browser, with no intermediary. This path sits
alongside Privy login — you are free to use either one; both fill in
the same wallet address on the mint page.

What you need: a desktop browser (Chrome or similar) and the OKX
Wallet extension. If you are using a phone without extensions, see
the [On a phone without extensions](#on-a-phone-without-extensions)
section below.

## Step 1: Install the OKX Wallet extension

1. Open the official OKX Wallet page: https://web3.okx.com
   (or go straight to the Chrome Web Store:
   https://chrome.google.com/webstore/detail/okx-wallet/mcohilncbfahbmgdjkbpemcciiolgcge).
2. Install the extension, then create a new wallet or import a wallet
   you already have, following the instructions in the extension.
3. Make sure the extension is active and not locked.

> Download OKX Wallet only from the official OKX site. Do not install
> extensions from links sent by strangers.

## Step 2: Open the mint page and connect

1. Open the mint page: `https://xaverus.vercel.app/mint`
   (or `http://localhost:3000/mint` for local).
2. In the first step, press **Connect OKX Wallet**.

## What happens at each step

1. **Connect request.** The OKX Wallet extension shows a popup
   asking for permission to connect to Xaverus. Press approve. If
   you reject it, the page shows a polite message and the same button
   can be pressed again at any time — a rejection is not an error,
   and no second popup appears on its own.
2. **Switch to X Layer.** After connecting, the app moves your
   wallet to the X Layer network (chain 196), because minting only
   runs on X Layer. If X Layer is not in your wallet yet, the app
   asks you to add it first (the network name, RPC, and explorer
   are filled in automatically from the X Layer definition the app
   uses), then switches to that network. After switching, the app
   re-checks that your wallet is really on X Layer.
3. **Address filled in automatically.** Your wallet address appears
   in the mint page's address field — no need to type it yourself,
   so a typo is impossible.
4. **UID claim signature (step 3).** When you sign the OKX UID
   claim, the OKX Wallet popup appears to ask for your approval.
   This signature only proves you own the wallet; it does not move
   any funds.
5. **Mint transaction (step 4).** When you mint, the OKX Wallet
   popup appears with the transaction details (calling the mint
   factory). You check and approve it, then the wallet sends the
   transaction to X Layer.
6. **Change account or network.** If you change account or network
   in the OKX Wallet extension, the mint page updates its display on
   its own without needing a page refresh. If you move away from
   X Layer, the page shows a **Switch to X Layer** button to go
   back.

## On a phone without extensions

Browser extensions do not exist on phones, so the **Connect OKX
Wallet** button cannot work there. The mint page shows a link to the
official OKX Wallet download page (https://web3.okx.com) so you can
install the OKX Wallet app. For minting from a phone, the easiest way
right now is to log in via Privy with email (see
[docs/PRIVY_SETUP_GUIDE.md](PRIVY_SETUP_GUIDE.md)): a wallet is
created automatically, with nothing to install.

Xaverus deliberately does not use the `okx://` deep link to open the
OKX Wallet app: there is no official OKX source verifying that scheme
for use by third-party apps.

## Honest limit: the signature still awaits live verification

Message signing on this path uses `personal_sign`, the standard
EIP-1193 method. OKX names `personal_sign` in the official
documentation of its App Wallet SDK, but the official documentation
of its browser extension does not name that method — so live signing
via the OKX Wallet extension is **not yet verified** and remains an
open step (see the TODO in
[docs/BUILD-X-SUBMISSION.md](BUILD-X-SUBMISSION.md)). Connecting,
switching networks, and sending transactions use methods officially
documented for the extension. No part of this guide claims live
signing has been tried.

## If something goes wrong

| Symptom | Likely cause and what to do |
| --- | --- |
| The page says OKX Wallet is not installed, even though it is | The extension is not active yet, or the page was opened before the extension finished loading. Activate the extension, then refresh the mint page. |
| The approval popup does not appear | There may be an old request still pending in the extension — open the OKX Wallet icon and complete or reject the pending request, then try again. |
| You rejected the request, then the button cannot be pressed | The button is disabled while a request is running. Wait until the request finishes, then press it again. |
| The page says the wallet is not on X Layer after connecting | Press the **Switch to X Layer** button and approve the switch in the extension. If your wallet refuses to add the network, add X Layer manually in the extension (chain 196, RPC `https://rpc.xlayer.tech`), then press that button again. |
| The page says OKX Wallet reports two different networks | The wallet reports different networks via two read methods. Switch networks in the extension to X Layer manually, refresh the page, then try again. |
| MetaMask is also installed and the page behaves strangely | OKX Wallet and MetaMask both fill `window.ethereum`, so they can cover each other up. Xaverus's native path uses its own `window.okxwallet` and does not depend on `window.ethereum`; if the problem persists, temporarily disable one of the extensions. |

## Security notes

- Xaverus never asks for your wallet password, seed phrase, or
  private key. All approvals happen in the OKX Wallet extension's
  own popup.
- The UID claim signature does not move funds. The mint transaction
  only calls the mint factory and needs OKB gas — always check the
  transaction details in the popup before approving.
- OKX Wallet only allows connecting after you press the button and
  approve the popup. The site cannot connect on its own without your
  permission.
