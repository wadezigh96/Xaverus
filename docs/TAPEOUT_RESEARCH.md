# TapeOut Research for Xaverus (Build X Series)

> **Research date:** 19 November 2026
> **Status:** Research from documents and public sources only. No transactions, deploys, or
> contract calls were executed during this research — all claims below come from
> reading, not from direct testing by us.
> **Context:** Xaverus is entering the OKX X Layer Build X Series ("X Layer TapeOut Accelerate")
> competition. Competition requirement: the project must use TapeOut (TapeOut circuits,
> contracts, or onchain data on X Layer, or run on X Layer DeWEB). Submission deadline:
> 7 December 2026 at 23:59 UTC (= 8 December 2026 at 06:59 WIB), still provisional on the
> official page.

---

## Recommendation summary

**What TapeOut is, briefly:** a protocol that turns digital logic gates (NAND and
LATCH) into on-chain assets. Transistors are ERC-1155 tokens, circuits are ERC-721
NFTs, and any circuit can be evaluated by anyone read-only and for free via an
`eval()` call to the processor contract. Each circuit is bound to one "container" (an
ERC-6551 account) that can store an entire website on-chain (this is what is called
DeWEB).

**Recommendation for Xaverus's "human-proof minting" feature:**

1. **Main option (most realistic): on-chain data anchoring + one small policy circuit.**
   - Tape out one small NAND circuit (tens to hundreds of gates) implementing a
     simple deterministic policy check, e.g.: "mint is allowed if the
     X-verified flag = 1 AND the OKX-UID-claim flag = 1 AND today's mint count < limit".
     This circuit is called read-only via `eval()` from the Xaverus frontend/contract.
   - Store the verification evidence (hash of the X handle, hash of the OKX UID,
     wallet signature, timestamp) as a JSON file in that circuit's container via
     SiteRegistry — this is "TapeOut onchain data" that anyone can verify via on-chain
     SHA-256. Note (19 Nov 2026, code-review fix): the final anchor format (v2) does NOT
     store raw signatures — the public on-chain file contains only hashes, and signatures
     stay server-side with the proof. See docs/TAPEOUT_ANCHORING.md §2.
   - This combination satisfies the competition requirement ("using TapeOut circuits,
     contracts, or onchain data on X Layer") with honest claims and is doable in ~2 weeks.
2. **Supporting option (optional):** publish one static page explaining verification /
   a Safety Passport viewer as a DeWEB site (`<id>.2.<processor>.tape`) using the TapeKit flow.
   Good as evidence of "running on DeWEB", but it cannot replace the Next.js
   app (DeWEB is static only, no server).
3. **What is NOT realistic:** verifying X.com OAuth or OKX UID *inside* the circuit.
   TapeOut circuits have no network access, cannot call X/OKX APIs, and cannot
   verify identity. A circuit only computes boolean logic from the input bits
   given — the honesty of the input still depends on whoever encodes the input.
   Do not claim the circuit "proves humanity"; what can be claimed is that the circuit
   "enforces policy rules openly and verifiably by anyone".
4. **Do not build on TAP drafts as a foundation.** The "Policy Circuit Gate" and "Agent
   Passports" drafts in the TAPs repo are highly relevant conceptually (they even discuss
   agent spending limits as circuits), but both are still unmerged drafts, and the
   on-chain functions they need (`evalFile`/`stepFile`) are not confirmed deployed.

**Rough cost (X Layer mainnet, from sources):** taping out a 3,829-gate circuit cost a net
of about 0.0023 OKB in October 2026; opening a container was recorded at 0.08 OKB on
X Layer (September 2026 data). So one small circuit + container likely costs far
below 0.5 OKB. Real mainnet OKB is still needed — **no TapeOut testnet** was found.

---

## 1. What is TapeOut?

TapeOut is an "on-chain hardware manufacturing" protocol: the design, fabrication,
verification, and composition of digital circuits are moved to the blockchain. Launched
15 August 2026 by a developer under the account name @Blonskr. Its first proof was
Behemoth, a 4-bit on-chain CPU imitating the Intel 4004 specification (1971).

Source: official whitepaper (Mandarin),
[TapeOut-Protocol.pdf](https://tapeout.net/TapeOut-Protocol.pdf);
[tapeout.net](https://tapeout.net/);
[ODaily: An In-Depth Overview of the TapeOut Ecosystem](https://www.odaily.news/en/post/5213070).

### Brief architecture

| Layer | On-chain form | Notes |
| --- | --- | --- |
| Transistor (NAND, LATCH) | ERC-1155 token (fungible) | NAND = basic logic gate (the only gate needed — all logic can be built from NAND); LATCH = 1-bit memory cell. |
| Circuit | ERC-721 NFT | Netlist (a list of "which gate connects to which gate") immortalized on-chain. Burning transistors equal to the gate count → one Circuit NFT is born. |
| Processor | Contract cloned from a factory | The "factory" where circuits are taped out. Each processor has its own transistor price and stock. All processors cloned from the factory have identical bytecode, so circuits on any processor can call each other. |
| Container | ERC-6551 account owned by the Circuit NFT | Each circuit has one container; this is where DeWEB site files are stored. The NFT holder controls the container. |
| Evaluation | `eval(tokenId, bits)` read-only | Anyone can run a circuit without a wallet and free of charge (read-only calls). Other contracts can also call a circuit as part of their logic — the whitepaper stresses that a circuit cannot call other contracts or write state, so "the worst case is only returning a wrong answer". |

**Economic flow (Proof of Design / PoD):** developers submit circuits to solve
defined tasks; once verified, a circuit can be registered as a "mining machine"
entitled to `$BEM` token rewards (total supply 21 million, launched on BNB
Chain 21 August 2026). PoD is relevant for incentives, not for Xaverus's technical
integration.

**Supported chains:** BNB Smart Chain (56), X Layer (196), Base (8453). On-chain
names use area codes: `<#ID>.<processor>` on BNB, `<#ID>.2.<processor>` on X Layer,
`<#ID>.3.<processor>` on Base, plus the `.tape` suffix (X Layer example: `1.2.0.tape`).
Source: [TapeKit README — Mainnet constants](https://github.com/TapeOutProtocol/TapeKit).

**Security / governance status (important for submission honesty):**

- 22 October 2026: TapeOut processors were "frozen" on all three chains — processor
  beacons no longer have an owner, so existing processor code can no longer be changed.
  However, **the factory itself can still be upgraded**.
  Source: [TapeKit README — Status and roadmap](https://github.com/TapeOutProtocol/TapeKit).
- The SiteRegistry contract on BNB Chain (per an independent read-only inspection on
  14 November 2026) has as its admin an ordinary single-key wallet, not a multisig,
  and has not relinquished control — meaning file records could in principle be changed
  via an upgrade.
  Source: [21 NAND docs — Check it yourself](https://nand.aihashrate.stream/en/start/verify.html).
- TapeKit (kernel + gateway) has **not been independently audited**.
  Source: [TapeKit README](https://github.com/TapeOutProtocol/TapeKit).
- The official tapeout.net site states that protocol v2.0 is still in development and
  not yet deployed, so the current factory contract remains upgradeable under a 3/5 multisig.
  Source: [tapeout.net](https://tapeout.net/) (legal statement section at the bottom of the page).

**Do not confuse:** the `TAPEOUTX` token on X Layer is a separate token unrelated
to the TapeOut Protocol (the protocol token is `$BEM`).
Source: [Bitrue — TapeOut X (TAPEOUTX)](https://www.bitrue.com/blog/tapeout-x-tapeoutx-price-contract-address-how-to-buy).

### Main official links

| Source | Link |
| --- | --- |
| Official TapeOut site | https://tapeout.net/ |
| Whitepaper / manifesto | https://tapeout.net/TapeOut-Protocol.pdf |
| Official GitHub organization (TapeOut Labs) | https://github.com/TapeOutProtocol |
| TapeKit repo (browser kernel + TapeSend) | https://github.com/TapeOutProtocol/TapeKit |
| TAPs repo (protocol standard proposals) | https://github.com/TapeOutProtocol/TAPs |
| TapeKit gateway | https://tapekit.org/ |
| Official OKX competition page | https://web3.okx.com/xlayer/build-x-series |
| X Layer docs (OKX) | https://web3.okx.com/xlayer/docs/developer/rpc-endpoints/rpc-endpoints |

### TapeOut contracts on X Layer (chain 196)

From the TapeKit README ("Mainnet constants" section) and the 21 NAND docs ("Contract
addresses" section). **Existence verification (19 Nov 2026, read-only):** the six
addresses below were checked via `cast code --rpc-url https://rpc.xlayer.tech` and all
returned bytecode (factory 262 hex characters, container opener 5,210, SiteRegistry
354/proxy, DomainBinding 354/proxy, DeWebHub 158/proxy, DeWebHub implementation 25,402)
— so those contracts really exist on X Layer mainnet. What is still unverified is
each one's behaviour/ABI (e.g. the exact form of `eval()` for cross-contract calls)
— must be validated before use in code.

| Contract | Address on X Layer |
| --- | --- |
| Processor factory | `0x1f09DAeFA827f02CBb40967cc91b259763760761` |
| Container opener | `0x536adD8F30f03b69f6fbF29d425A816A0dC50106` |
| SiteRegistry (proxy) | `0xd6EFb7adCc9c83dC4924Ad56f6a8E4e969b9ADB6` |
| DomainBinding (proxy) | `0x68809Fd2fb343aA57D0aeB7f33Defe477c9666f9` |
| DeWebHub / TapeSend hub (proxy) | `0xe61A9C7213a6Aa616C246a2B569e555B417b25ee` (X Layer implementation per 21 NAND: `0xdCC57797089eBD9f26e686379A4323f353a3F9C6`) |

Source: [TapeKit README](https://github.com/TapeOutProtocol/TapeKit),
[21 NAND docs — Contract addresses](https://nand.aihashrate.stream/en/reference/contracts.html).

---

## 2. How developers integrate TapeOut

### 2.1 Circuits: language and workflow

There is no TapeOut-specific programming language. Logic is written as a **NAND-only
netlist** (a list of gates + wire connections between gates). The documented flow:

1. **Define a small computation** with a clear result — e.g.: adding two 8-bit
   numbers (~70 gates), comparing two numbers, or a small table lookup.
2. **Write the NAND-only netlist.** You can write the logic first in **Verilog**, then use
   the open-source synthesis tool **Yosys** to convert it into a NAND-only netlist. Test
   all inputs on your own computer before going on-chain.
3. **Choose a processor.** A processor is the "factory" in TapeOut; each has a transistor
   price and remaining stock. Buy transistors equal to the number of gates in your circuit.
4. **Tape out.** Via a wallet, write the netlist on-chain in a single transaction. Once done,
   the circuit gets a number (e.g. `3.2.245`) and one Container account.
5. **Run and verify.** Running a circuit on-chain read-only is free; anyone
   can call and check the results.

Code-free alternative: **Canvas** on tapeout.net — drag-and-drop NAND/LATCH components in
the browser; simulation runs locally and free until you're satisfied, then tape out.
Source: [21 NAND docs — Build a small circuit](https://nand.aihashrate.stream/en/build/),
whitepaper §3.

**Size limits:** a circuit must be written in a single transaction. On BNB Chain, the
per-transaction gas limit of 16,777,216 (BEP-652) with ~2,900 gas per NAND gate limits
circuits to ~5,700 gates. The equivalent figure for X Layer was **not found** in this
research — needs checking (see §8). Read-only `eval()` evaluation was measured by the
community at around 2,468 gas per gate (not an official protocol figure).
Source: [21 NAND docs — Build a small circuit](https://nand.aihashrate.stream/en/build/),
[TAPI-25 §3](https://github.com/brucelanlan/tapeapi/blob/HEAD/spec/TAPI-25.md).

### 2.2 Minimal hello world (circuit)

```text
1. Write an 8-bit adder (or comparator) in Verilog.
2. Yosys: synthesize to a NAND-only netlist; simulate all inputs locally.
3. On tapeout.net, choose an X Layer processor, buy transistors = gate count.
4. Tape out via wallet (needs a little OKB) → get Circuit ID + container.
5. Verify read-only with Foundry cast (example pattern from the 21 NAND docs):

   cast call <processor-contract-address> \
     "eval(uint256,bytes)(bytes)" <circuit-id> 0xff7f \
     --rpc-url https://rpc.xlayer.tech
```

A documented real example: circuit #279 ("21 gates that drive") on BNB Chain
was run with `cast call 0x6Fb4089e7Cbaa9660Fd11056274Cbd8117EE5B38
"eval(uint256,bytes)(bytes)" 279 0xff7f`.
Source: [21 NAND docs — Check it yourself](https://nand.aihashrate.stream/en/start/verify.html).

### 2.3 Contracts on X Layer calling a circuit

The whitepaper (§5) states that any contract on the same chain can use a circuit as
part of its logic via an `eval()` call. The ecosystem weekly report for 12–18 October
2026 also notes "smart contracts on X Layer can directly call the circuit an NFT is
bound to". However: **no official code example / canonical documented ABI was found
for this cross-contract call** — the TAPI-25 specification says the normative `eval()`
ABI is still TODO and the figures available come from "community measurements".
Source: [whitepaper](https://tapeout.net/TapeOut-Protocol.pdf),
[TapeOut Ecosystem Weekly Report Oct 12–18](https://teletype.in/@wessd6/tapeoutweekrep?utm_source=teletype&utm_medium=feed_atom&utm_campaign=wessd6),
[TAPI-25](https://github.com/brucelanlan/tapeapi/blob/HEAD/spec/TAPI-25.md).

Practical implication: for Xaverus, the safest approach is to call `eval()` read-only
from the backend/frontend (off-chain) and/or from a contract only after its ABI is
confirmed by reading the actual processor contract. Do not assume the ABI
from secondary documents.

### 2.4 On-chain data (DeWEB / SiteRegistry)

A whole website is stored in the SiteRegistry contract under the circuit container's
name. Each file records its size, content type, and the SHA-256 declared by the owner;
readers verify every byte against that hash.

Publication flow (from the TapeKit Site Owner Handbook):

1. Own a circuit (NFT) and its container is already **opened** (via the container
   opener; the HashPort console does this for you).
2. Prepare a static folder: `index.html` at the root, assets in subfolders, relative
   paths, ASCII file names (NFC). No server code.
3. Publish via the HashPort console (hosted, wallet signature) **or** via
   direct contract calls:
   - `putFile(container, path, contentType, sha256Hash, firstChunk)` — first chunk
     ≤ 24,000 bytes; if the file already exists, this **replaces** it entirely.
   - `appendChunk(container, path, expectIndex, chunk)` per 24,000-byte chunk.
   - Optional `setFallback(container, path)` for SPAs (extensionless routes fall back
     to `index.html`).
   - `removeFile(container, path)` to delete.
4. **Name activation:** spec-compliant clients only display sites whose names
   have been activated — payment in the DomainBinding contract. The price listed in
   the TapeKit README is `monthlyFee` = 0.08 BNB per 30 days (BNB Chain price; the
   X Layer price is not listed — see §8). One payment per container; remaining time
   transfers if the NFT is sold.

Limits (SPEC §5–§6): 24,000-byte chunks; one file max 350 chunks = 8,400,000 bytes;
clients display max 5,000 paths; 96 KB read per call. Each chunk is deployed as a
small contract, so cost is roughly proportional to byte count (~200 gas per byte of
deployed code + overhead) — **minify and compress first; never publish source maps
or `node_modules`**.

Note: TapeRelay (announced 18 November 2026, still in a ~2-week test phase on X Layer
mainnet) extends the per-file limit from 8.4 MB to ~1 PiB via off-chain storage
on relay nodes, with gasless messages and `$BEM`-paid storage above a free allowance
of 5 GiB per circuit per node. However, files/hashes are NOT recorded on-chain in
TapeRelay — only the node list, encryption public keys, and payment data. For
Xaverus's needs (evidence verifiable on-chain), SiteRegistry remains the right path.
Source: [TapeKit README — Site owner handbook](https://github.com/TapeOutProtocol/TapeKit),
[KuCoin Insight — TapeRelay](https://www.kucoin.com/news/insight/X/6afd698a9278e40007d87d41).

### 2.5 DeWEB

DeWEB = sites/applications whose files live entirely on-chain in a circuit container,
read directly from the chain and verified per byte (TapeKit), without DNS, without a
server. They can be opened via the name `tape://<id>.<processor>.tape`, via the TapeKit
gateway (`https://<id>-<processor>.tapekit.org/`), via a browser extension, or via a
regular domain bound to the container (domain binding, launched by TapeCode 13 October
2026 — regular-domain access still depends on DNS and gateway services; independent
on-chain verification requires a client supporting the TapeKit verification rules).
Source: [TapeKit README](https://github.com/TapeOutProtocol/TapeKit),
[TapeOut Ecosystem Weekly Report Oct 12–18](https://teletype.in/@wessd6/tapeoutweekrep?utm_source=teletype&utm_medium=feed_atom&utm_campaign=wessd6).

---

## 3. FabX, TapeCode, TapeKit, TapeSend

The competition page names all four as examples of ecosystem capabilities ("use of any
particular project or tool is not required").

### FabX — TapeOut community miner on X Layer

- Site: [fabx.tech](https://fabx.tech/). First winner of the TapeOut Genesis Transistor
  Hackathon.
- "The first community miner for TapeOut on X Layer": a `$FAB` mining mechanism (7,200 FAB
  per day; 99% for verified miners). The leaner the circuit design and the more popular
  the bound DeWEB, the more `$FAB` is mined. Hashrate = (base burn
  + design premium) × processor weight. There is acceleration via BEM and OKB staking.
- **Relevance for Xaverus: low.** FabX is an incentive/mining layer, not an
  integration tool. The only connection: if Xaverus publishes a heavily visited DeWEB,
  it could raise the mining weight of the bound miner — not something the human-proof
  minting feature needs. No need to use it.

### TapeCode — AI development tool for DeWEB

- The ecosystem's official TapeOut AI tool: generates applications from natural language,
  auto-reviews code, creates circuit containers, and deploys smart contracts + on-chain
  sites in one click. Supports turning game rules into on-chain circuits with verification
  when the game starts.
- 12 October 2026: passed a penetration test by security firm Salus. 13 October 2026:
  launched domain binding (regular domain → on-chain container). During the X Layer ×
  TapeOut accelerator program, every TapeCode compute-credit top-up gets a +50% bonus
  (unlimited, until end of 2026, paid for personally by Blonskr).
- **No official TapeCode website URL / standalone documentation was found** in this
  research (searches only returned weekly reports and X posts). Probably accessed via
  tapeout.net or a standalone app — ask in the competition support Telegram channel.
- **Relevance for Xaverus: low-medium.** TapeCode is a build-assist tool (AI
  coding + deploy), not a runtime component used by the app. Xaverus already has its
  own Next.js + Foundry codebase; using TapeCode to regenerate the app makes no sense.
  Potential use: speeding up creation of the companion static DeWEB page or deploying
  contracts via its flow — but without official documentation to read, do not make
  this a critical path.

### TapeKit — open-source browser kernel for DeWEB (MOST RELEVANT)

- Official repo: [github.com/TapeOutProtocol/TapeKit](https://github.com/TapeOutProtocol/TapeKit)
  (MIT for code, CC0 for spec text; created 13 September 2026; 27 commits at the time
  of this research).
- Repo contents: `kernel/` (`@tapekit/kernel`, dependency-free ES module — name resolution,
  multi-node agreement, per-file SHA-256 verification, cache), `sw-gateway/` (Service Worker
  gateway so ordinary browsers open on-chain sites), `extension/` (Chrome MV3 extension),
  `viewer/` (preview-mode viewer), `send/` + `apps/tapesend/` (TapeSend),
  `SPEC.md` (`tape://` v0.2 specification, 13 September 2026 — normative for BNB Chain;
  X Layer/Base constants are in `kernel/src/config.js`).
- **Quick usage (from the README):**
  ```js
  import { createKernel } from './kernel/src/index.js';
  const kernel = createKernel();                       // default: 4 public nodes, 2 must agree
  const res = await kernel.resolve('1.2.0.tape');      // status 'ok' | 'unpaid' | ...
  const site = await kernel.openSite(res);             // manifest only
  const file = await site.get('index.html');           // bytes verified vs on-chain SHA-256
  ```
  No npm release yet (`@tapekit/kernel` on npm is still on the roadmap) — import directly
  from the repo. Tests: `npm test` (unit, offline), `npm run test:mainnet` (read-only mainnet,
  no keys/transactions), `npm run dev:gateway` (local gateway on port 8096).
- **Relevance for Xaverus: high.** TapeKit is the canonical way to (a) read and
  verify TapeOut on-chain data from our app, and (b) publish + verify the companion
  DeWEB site. Its kernel can be used in Node/Next.js to read evidence files from our
  circuit container with hash verification.

### TapeSend — DeWEB messaging layer

- Messages between containers, recorded in an on-chain inbox on the sender's chain;
  identity = circuit container; endpoints carry the chain ID so one address works across
  chains. TAP-10 specification (draft v0.5, 17 September 2026). DeWebHub live on BNB Chain
  (and per the 21 NAND docs also deployed on X Layer and Base, same proxy address).
  Every TapeSend message is written on-chain and charged gas (unlike TapeRelay, whose
  messages are gasless but off-chain).
- Code is in the TapeKit repo (`send/`, `send/contracts/` — a Foundry project with unit,
  fuzz, invariant, and fork tests; `send/module/` = `@tapekit/send`; `apps/tapesend/` =
  web client, Electron desktop, iOS/Android Capacitor).
- **Relevance for Xaverus: low.** TapeSend is messaging infrastructure between containers
  (chat between agents/sites). The human-proof minting feature needs no messaging between
  containers. No need to use it, except if a future need for inter-agent notifications arises.

### Other related names

- **TapeAPI** (community, not official protocol): a service/API layer on top of TapeOut —
  on-chain service identity, verifiable signed answers, MCP support.
  Repo [github.com/BruceLanLan/tapeapi](https://github.com/brucelanlan/tapeapi), SDK
  `@tapeapi/sdk` v3.0.0 (6 November 2026), not yet on npm (install from GitHub release
  tarball). Relevance: medium — the pattern of "signed service answers bound to a
  circuit container" resembles what Xaverus needs for verification evidence, but TapeAPI
  is BNB-Chain-oriented and its payment escrow is not yet deployed. More useful as a
  design reference than a dependency.
- **TapeRelay** (new, 18 November 2026): large-file storage network + encrypted messages
  on X Layer mainnet, ~2-week test phase, npm clients `@taperelay/client` and
  `@tapestore/client`. Relevance: low for now (still in test phase, data off-chain).
- **TAPs** (standards proposal repo): seven drafts already merged as Draft (TAP-11, TAP-13
  through TAP-18; "merge is not adoption") and seven more under review. Two drafts highly
  relevant conceptually for Xaverus — both from BruceLanLan, both **not yet
  merged** (as of 24 October 2026):
  - *Policy Circuit Gate* ([PR #84](https://github.com/TapeOutProtocol/TAPs/pull/84)):
    agent spending limits written as a small circuit (`tapnet/1`, max 49,152 bytes, 128 input
    pins, 8 output pins); input carries one "request word" (amount, asset class, counterparty
    class, request type, UTC day index, hour, day of week); binding via an EIP-712
    `PolicyBinding` statement. Off-chain verification with the TAP-02 reference evaluator,
    or on-chain via `evalFile`/`stepFile` "if the policy is small" — however,
    `evalFile`/`stepFile` come from another draft (#67) that is **not yet merged**. This draft
    also honestly states: the gate only constrains parties that check it; it is not a
    signing guard.
  - *Agent Passports for Container Services*
    ([PR #83](https://github.com/TapeOutProtocol/TAPs/pull/83)): binds one ERC-8004 identity
    to one TapeOut circuit whose container hosts an agent service; the passport is
    valid if one wallet owns both tokens. The concept aligns with Xaverus's "Safe Agent
    Passport", but it is still a draft and refers to an ERC-8004 registry on BNB Chain.

---

## 4. Testnet, testing, costs, and account needs

### TapeOut testnet: not found

- **No TapeOut testnet, faucet, or protocol deployment on any test network was found.**
  All documentation and examples refer to mainnet: BNB Chain (56), X Layer (196),
  Base (8453). Even TapeRelay's "test phase" runs on X Layer **mainnet** (test mode,
  not a testnet).
- X Layer itself **has** a testnet (chain 1952, RPC `https://testrpc.xlayer.tech/terigon`,
  faucet at `web3.okx.com/xlayer/faucet`, testnet explorer) — but there is no evidence
  the TapeOut factory contract is deployed there. The X Layer testnet remains useful for
  testing Xaverus's own contracts, not TapeOut integration.
  Source: [X Layer docs — Network information](https://web3.okx.com/ua/xlayer/docs/developer/build-on-xlayer/network-information),
  [Chainstack — X Layer tooling](https://docs.chainstack.com/docs/xlayer-tooling).

### How to test without mainnet (what is available)

1. **Free local simulation:** Canvas on tapeout.net (in-browser simulation, free);
   Yosys + local netlist simulator to test all inputs before tape-out; TAP-02 reference
   evaluator (mentioned in the Policy Circuit Gate draft) for off-chain verification.
2. **Free read-only mainnet tests:** `cast call` to `eval()` and `fileInfo()` needs no
   wallet and costs nothing. TapeKit provides `npm run test:mainnet`
   (read-only, no keys).
3. **Local mainnet fork:** Foundry `anvil --fork-url https://rpc.xlayer.tech` allows
   testing cross-contract `eval()` calls without real transactions. (General Foundry
   practice; not official TapeOut guidance.)
4. **Mainnet with a very small circuit:** taping out a small circuit costs very little
   (see below) — this is probably the cheapest real testing path.

### Costs (all from sources; token prices fluctuate)

| Item | Recorded cost | Source |
| --- | --- | --- |
| Tape-out of a 3,829-gate circuit (DOT32_T, processor #245, X Layer, 5 Oct 2026) | Protocol fee 0.0013 OKB; total net cost ~0.0023 OKB (including gas); transistor purchase 0.38356 OKB (recoverable because the processor is self-owned) | [21 NAND docs — Build a small circuit](https://nand.aihashrate.stream/en/build/) |
| Open container (X Layer) | 0.08 OKB (25 Sep 2026 data) | [TapeOut Complete Beginner's Guide v1.5](https://tapeoutdaily.ai/downloads/tapeout-complete-beginners-guide-v1.5-en.pdf) |
| Create processor (BNB Chain) | 0.001 BNB (officially listed, 25 Sep 2026 data) | Same guide |
| `.tape` name activation | 0.08 BNB / 30 days, 1–120 months per transaction, non-refundable (BNB Chain price; X Layer price unconfirmed) | [TapeKit README §8](https://github.com/TapeOutProtocol/TapeKit) |
| DeWEB file publication | ~200 gas per byte of chunk code + overhead; proportional to byte size | [TapeKit README §3](https://github.com/TapeOutProtocol/TapeKit) |
| Running a circuit (read-only) | Free | Whitepaper §5 |

**Account/key needs:** only an EVM wallet (OKX Wallet / MetaMask) holding a little
X Layer OKB for gas and fees. No account registration, API key, or KYC is needed to use
the TapeOut protocol. (TapeCode uses paid compute credits for its AI features; read-only
TapeKit needs nothing.)

---

## 5. SDK, CLI, examples, and official starter templates

| Tool | Status | Link / how to use |
| --- | --- | --- |
| **TapeKit kernel** `@tapekit/kernel` | Official repo, MIT. Not on npm yet — import from the repo. Offline unit tests + read-only mainnet tests. | [github.com/TapeOutProtocol/TapeKit](https://github.com/TapeOutProtocol/TapeKit) — `npm install && npm test`; `npm run dev:gateway` for a local gateway |
| **`tape://` v0.2 specification** (`SPEC.md`) | Normative (English), CC0. Covers URL format, resolution, verification, and **contract interfaces in Appendix B** (factory, opener, processor, container, SiteRegistry, DomainBinding). | [SPEC.md](https://github.com/tapeoutprotocol/tapekit/blob/HEAD/SPEC.md) |
| **TapeKit sw-gateway / extension / viewer** | Reference implementations in the same repo. | TapeKit repo |
| **TapeSend** (`@tapekit/send`, DeWebHub Foundry contracts) | In the TapeKit repo (`send/`). Contracts: unit + fuzz + invariant + fork tests. Not independently audited. | TapeKit repo, `send/README.md` |
| **TapeAPI SDK** `@tapeapi/sdk` (community) | v3.0.0 (6 Nov 2026). Not on npm yet — install from GitHub release tarball or clone the repo. Includes `tapeapi-doctor` (diagnostics) and `tapeapi connect`. | [github.com/BruceLanLan/tapeapi](https://github.com/brucelanlan/tapeapi) |
| **tapemule** (verification CLI, community) | **Repo not yet public** when the 21 NAND docs were written — its commands are documented but not yet usable. | [21 NAND docs — Check it yourself](https://nand.aihashrate.stream/en/start/verify.html) |
| **TapeKit publishing CLI** | **Still on the roadmap** ("open-source publishing CLI is on the roadmap; until then use the console or your own script"). | [TapeKit README §3](https://github.com/TapeOutProtocol/TapeKit) |
| **Official starter template** | **Not found.** No official TapeOut template/starter kit (e.g. `create-tapeout-app`) in the researched sources. | — |
| **Real circuit examples** | Circuit #279 (21 gates, BNB), DOT32_T 3,829 gates (X Layer, processor #245), XBOT consensus circuit 3.2.268 (X Layer), Behemoth 4-bit CPU. | [21 NAND docs](https://nand.aihashrate.stream/en/), [xbotprocessor.com](https://www.xbotprocessor.com/) |
| **Yosys** (Verilog → NAND synthesis) | General open-source tool, not owned by TapeOut. Mentioned as the standard path to create a netlist. | — |

**Important note:** no official SDK for *creating/taping out circuits programmatically*
was found — the documented tape-out flow is via the tapeout.net site (Canvas + wallet)
or via direct contract calls (ABI in SPEC Appendix B). The team must be prepared to
write its own Foundry/cast scripts for contract calls if automation is wanted, and to
validate the ABI against the actual contracts.

---

## 6. Realistic assessment for Xaverus "human-proof minting"

### Fundamental limitations to accept

1. **A circuit cannot verify a human.** A TapeOut circuit is combinational logic
   (+ LATCH for state) computed from input bits. It cannot call the X.com API,
   cannot check OAuth, cannot contact OKX, has no oracle. Verification of a
   "real human" always happens off-chain (the Xaverus server verifies X OAuth and
   accepts a signed OKX UID claim); all TapeOut can do is (a) enforce policy rules
   transparently over the results of that verification, and (b) anchor the
   verification evidence so anyone can inspect it.
2. **The OKX UID claim remains a signed claim, not OKX verification** — no TapeOut
   mechanism changes this status. Do not let the TapeOut integration be used to
   imply that OKX has verified anything.
3. **Circuit size is limited** (~5,700 gates per transaction on BNB; the X Layer figure
   is unknown). Verifying cryptographic signatures inside NAND gates is not realistic
   within this budget.

### Options

#### Option A — Anchor verification evidence in a DeWEB container (RECOMMENDED, core)

- **How:** tape out one circuit (any small circuit will do — even one whose function
  is used by Option B), open its container, then write a JSON evidence file per mint
  (e.g. `proofs/<wallet>.json`: hash of the X handle, hash of the OKX UID, wallet
  signature over the claim, timestamp, container address) to the X Layer SiteRegistry.
  The Xaverus frontend/contract reads and verifies its hash via the TapeKit kernel
  or `cast call fileInfo`.
- **Why realistic:** all primitives are officially documented (putFile/appendChunk,
  fileInfo, SHA-256 verification). No complex circuit design needed. Small cost
  (small JSON files = few chunks). Satisfies the competition requirement via "TapeOut
  onchain data".
- **Trade-off:** evidence is stored on-chain publicly — only hashes and signatures
  may be stored, never raw personal data (the X handle and OKX UID are stored as
  hashes). Writing evidence needs a transaction (gas) per mint or per batch — the
  design must decide who pays (Xaverus server vs user). This is "anchoring",
  not "proving": its honest value is transparency and auditability, not a guarantee
  of humanity.

#### Option B — Small policy circuit for mint eligibility checks (RECOMMENDED, complements A)

- **How:** design a small NAND circuit whose inputs are the verification-result bits
  (e.g. bit 0 = X verified, bit 1 = UID claim signed, bits 2–9 = today's mint count
  vs limit) and whose output is a single ALLOW/DENY bit. Tape out on an X Layer
  processor (own or public). The Xaverus mint flow calls `eval()` read-only and records
  the Circuit ID + evaluation result; optionally: the mint contract calls `eval()`
  on-chain after the ABI is confirmed.
- **Why realistic:** a circuit of tens to hundreds of gates is very doable in 2 weeks
  (documented examples: 8-bit adder ~70 gates; a 21-gate circuit already live).
  Yosys + Verilog is the standard flow. Tape-out cost is small.
- **Trade-off:** this circuit's value is *openness of the rules* (eligibility rules can
  be read and run by anyone), not strong additional security — because its input bits
  are prepared off-chain by the Xaverus server, anyone who does not trust the server
  still has to trust the input. Be honest in the submission: the circuit enforces policy
  transparently; Human Proof stays off-chain. Also, calling `eval()` from
  inside the mint contract needs ABI validation first (no official example yet); if in
  doubt, call from the backend and record the result on-chain in Xaverus's own contract.

#### Option C — Static DeWEB mirror (OPTIONAL, complement)

- **How:** build a static export of the passport explanation/checker page, publish it to
  the circuit container, activate the `.tape` name, optionally bind a domain.
- **Why realistic but limited:** the publication flow is fully documented. But the
  Xaverus Next.js app cannot just "move" to DeWEB (no SSR/API routes; all off-chain
  fetches remove the "100% on-chain" badge; max 8.4 MB per file).
  Its submission value: satisfies the alternative competition requirement path ("run on
  X Layer DeWEB") and gives judges a `tape://` URL they can open.
- **Trade-off:** medium effort (static export + publication script + per-byte cost +
  name activation cost) for small added value compared to A+B. Do it only if time remains.

#### Option D — Human Proof verification inside the circuit (NOT REALISTIC)

- Verifying X OAuth or OKX UID (or verifying ECDSA/EdDSA signatures) purely
  in NAND gates: no network/oracle access, gate budget per transaction only in the
  thousands, and not a single official example or specification shows this is possible.
  **Do not promise it.**
- Relying on TAP drafts (Policy Circuit Gate / Agent Passports) as finished standards:
  both unmerged; `evalFile`/`stepFile` functions not confirmed deployed;
  TAPI-25 (circuit-verified methods) explicitly states "Not implemented".
  They may be cited as design inspiration, but must not be claimed as an integration
  in use.

### Final recommendation

**Do A + B as one package** ("Xaverus Human-Proof Minting, anchored on TapeOut"):
one small policy circuit + a container storing per-mint hash evidence. This gives the
submission: one Circuit ID + processor contract address (required for circuit projects),
onchain data judges can verify via `cast`/TapeKit, and an honest product story:
human verification is done off-chain to clear standards, the rules are enforced by an
open circuit, the evidence is anchored on-chain. Add C only if time remains.

---

## 7. What MUST be provided at submission (TapeOut-related)

From the official competition page
([web3.okx.com/xlayer/build-x-series](https://web3.okx.com/xlayer/build-x-series)):

1. **Core requirement:** the project builds within the TapeOut ecosystem and **uses
   TapeOut circuits, contracts, or onchain data on X Layer, OR runs on X Layer DeWEB.**
2. **Circuit projects must submit: processor contract address and Circuit ID.**
3. **Websites, apps, and tools must provide: access link + explanation of which
   TapeOut ecosystem project/feature is used.**
4. **The project description must explain:** product/service, target users and how to
   reach them, the proposed revenue model, and why users would pay and keep using it.
   (Circuit/tool/mechanism projects may explain the use cases and commercial
   applications they support.)
5. **Existing projects (like Xaverus) must** include substantial new development
   during the event and explain what was added — **only new work during the event
   is judged.**
6. **Official FAQ that helps:**
   - Interfaces, computation, and other features **may run outside the circuit** —
     explain which features use TapeOut in the project description.
   - **Existing TapeOut processors, circuits, and developer tools may be used** (no
     obligation to create your own processor).
   - Projects not yet generating revenue may enter.
   - Interfaces and other components **are not required to be deployed on-chain**.
7. **Demo video:** recommended ≤ 3 minutes, covering the problem, core feature demo,
   target users and business model, and how the project uses TapeOut / related ecosystem
   tools.
8. **Deadline:** 7 December 2026 at 23:59 UTC (provisional; the official page decides
   the final date). Submit via the submission form on the official page.
9. **Judging criteria:** user value & commercial potential; innovation; ecosystem
   integration (effective use of DeWEB, FabX, TapeCode, TapeKit, TapeSend — "use of any
   particular project or tool is not required"); product readiness & UX; demo video.
10. **Other:** prizes paid in stages based on milestones agreed after the event;
    winners must provide a self-custodial wallet; participants retain IP;
    teams passing selection attend an offline Demo Day.

**TapeOut artifact checklist for the Xaverus submission (from this research):**

- [ ] Processor contract address (X Layer) where the policy circuit is taped out
- [ ] Policy circuit Circuit ID (+ `.tape` name, e.g. `<id>.2.<processor>.tape`)
- [ ] Circuit container address
- [ ] Transaction / proof of writing evidence files to SiteRegistry (or explorer link)
- [ ] App access link + explanation of TapeOut features used (Options A+B)
- [ ] Description of "what is new during the event" (human-proof minting + TapeOut integration)
- [ ] Demo video ≤ 3 minutes showing the `eval()` call / evidence verification

---

## 8. Uncertainties and what is unverified

The items below **could not be confirmed** from the sources read; do not treat them as
assumptions in a spec without further verification (on-chain checks / asking in the
competition support Telegram channel):

1. **Per-transaction tape-out gas limit on X Layer** (the ~5,700-gate figure is only known
   for BNB Chain). Affects the maximum size of the policy circuit.
2. **Canonical `eval()` ABI for cross-contract calls** on X Layer. The
   `eval(uint256,bytes)(bytes)` pattern is documented via `cast` examples (read-only,
   off-chain); use from inside a Solidity contract has no official example yet.
3. **`.tape` name activation price on X Layer** (the TapeKit README lists only the BNB
   price: 0.08 BNB/30 days) and the current container-opening price on X Layer (the
   0.08 OKB figure comes from a September 2026 guide).
4. **TapeCode official site URL / documentation.** Not found via search; only
   descriptions in weekly reports and X posts.
5. **Whether the TapeOut factory is deployed on the X Layer testnet (1952).** No evidence
   found at all — assume not until proven otherwise.
6. **Contract addresses in §1** were copied from documents (TapeKit README, 21 NAND docs) —
   their existence was verified 19 Nov 2026 via `cast code` (all returned bytecode, see
   the note in §1), but each one's behaviour/ABI is unverified.
   Validation is mandatory before use.
7. **TAP draft status** (Policy Circuit Gate, Agent Passports, #67 netlist-bound NFT)
   as of 24 October 2026 still draft/unmerged PRs; status as of November 2026 not
   re-checked one by one.
8. **TapeRelay** still in test phase (~2 weeks since 18 November 2026); details may change
   quickly and are not relevant to the main recommendation path.
9. **Costs in §4** come from September–October 2026 examples and changing token prices;
   run a small trial tape-out first to measure actual costs.
10. **The ecosystem is ~3 months old** (launched August 2026): documentation, tools, and
    contracts change fast; re-check the competition page and official repos near submission.

---

## Source list

**Primary (official TapeOut / X Layer / OKX):**

- Official TapeOut site — https://tapeout.net/
- TapeOut whitepaper (manifesto, Mandarin) — https://tapeout.net/TapeOut-Protocol.pdf
- TapeOutProtocol GitHub (org) — https://github.com/TapeOutProtocol
- TapeKit (repo, README, SPEC.md) — https://github.com/TapeOutProtocol/TapeKit
- TAPs (standards proposal repo) — https://github.com/TapeOutProtocol/TAPs
- X Layer TapeOut Accelerate competition page — https://web3.okx.com/xlayer/build-x-series
- X Layer docs: RPC endpoints — https://web3.okx.com/xlayer/docs/developer/rpc-endpoints/rpc-endpoints
- X Layer docs: Network information — https://web3.okx.com/ua/xlayer/docs/developer/build-on-xlayer/network-information
- FabX — https://fabx.tech/

**Secondary / community (useful, but not official protocol sources):**

- 21 NAND docs (circuit guide, contract addresses, verification commands) — https://nand.aihashrate.stream/en/
- TapeOut Complete Beginner's Guide v1.5 (English translation, 25 Sep 2026 data) — https://tapeoutdaily.ai/downloads/tapeout-complete-beginners-guide-v1.5-en.pdf
- TapeOut Ecosystem Weekly Report, 12–18 Oct 2026 (translation) — https://teletype.in/@wessd6/tapeoutweekrep?utm_source=teletype&utm_medium=feed_atom&utm_campaign=wessd6
- TapeAPI (BruceLanLan community repo; docs, TAPI-25, guides) — https://github.com/BruceLanLan/tapeapi
- TAP draft Policy Circuit Gate (PR #84) — https://github.com/TapeOutProtocol/TAPs/pull/84
- TAP draft Agent Passports for Container Services (PR #83) — https://github.com/TapeOutProtocol/TAPs/pull/83
- ODaily: An In-Depth Overview of the TapeOut Ecosystem — https://www.odaily.news/en/post/5213070
- KuCoin Insight: TapeRelay Launches on X Layer — https://www.kucoin.com/news/insight/X/6afd698a9278e40007d87d41
- XBOT Processor (X Layer circuit example 3.2.268) — https://www.xbotprocessor.com/
- Bitrue: TapeOut X (TAPEOUTX) — unrelated-token clarification — https://www.bitrue.com/blog/tapeout-x-tapeoutx-price-contract-address-how-to-buy
- Chainstack: X Layer tooling (testnet faucet, RPC) — https://docs.chainstack.com/docs/xlayer-tooling
