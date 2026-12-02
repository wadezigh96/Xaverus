# Spec: English-only Xaverus repo (Indonesian audit + translation)

## Problem Statement

Xaverus is being submitted to the OKX X Layer Build X Series ("X Layer
TapeOut Accelerate"), judged in English. Seven documentation files in the
repo are written in Indonesian, because they were originally written for the
user (who reads Indonesian). A judge opening the repo hits Indonesian prose
in the setup guides, the deploy plan, and the TapeOut research notes. The
repo must read fully English, while the user's chat with the agent stays in
Indonesian.

## Solution

Translate every Indonesian passage in the repo to English, keeping meaning,
structure, and formatting identical. No behaviour changes, no content added
or removed, no restructuring. Code identifiers, URLs, commands, environment
variable names, addresses, and file paths stay unchanged.

## User Stories

1. As a Build X Series judge, I want every document I open in the repo to
   be in English, so that I can evaluate the submission without translation.
2. As a judge following the setup guides, I want the Privy, OKX Wallet, X
   developer portal, and Vercel KV guides in English, so that I can
   reproduce the minting setup.
3. As a judge reading the deploy plan, I want the factory/registry deploy
   plan and the Termux deploy guide in English, so that I can follow the
   mainnet deployment.
4. As a judge reading the research notes, I want the TapeOut research
   document in English, so that I can follow why the policy circuit and the
   anchor design were chosen.
5. As a contributor, I want no Indonesian words left in any tracked file
   (docs, code comments, strings, specs, build log), so that the repo has
   one language.
6. As the user, I want the translation to change nothing about how the app
   behaves, so that the live site and the verified tests are unaffected.
7. As the user, I want chat to stay in Indonesian, so that I can keep
   following the work in my own language; only repo files change language.

## Implementation Decisions

- **Audit first, translate second.** A grep sweep over all 143 tracked
  files (excluding `package-lock.json`, the other chat's
  `docs/BUILD-X-SUBMISSION.md`, `ci.yml`, and the `lib/forge-std`
  submodule) found Indonesian in exactly 7 files, all under `docs/`. Four
  independent word lists were used: function words (`yang`, `untuk`,
  `dengan`, `adalah`, `tidak`, `dari`, `pada`, `sudah`, `belum`, `kalau`,
  `jika`, `atau`, `saat`, `setelah`, `sebelum`, `juga`, `hanya`, `bisa`,
  `harus`, `perlu`, `akan`, `ini`, `itu`), content words (`pengguna`,
  `catatan`, `langkah`, `dompet`, `bukti`, `kunci`, ...), passive/affixed
  forms (`diterbitkan`, `ditandatangani`, `memverifikasi`, ...), and the
  time marker `pukul`. Everything outside the 7 files scored zero on all
  four lists, including `BUILD_LOG.md`, `GLOSSARY.md`, `README.md`, all of
  `lib/`, `app/`, `scripts/`, `contracts/`, `test/`, `.scratch/`, and
  `docs/adr/`. The earlier broad sweep's hits outside the 7 files were all
  false positives from English homographs (`API`, `data`, `air`, `jam`,
  `program`, `internet`).
- **The 7 files and their size** (1,443 lines total): the TapeOut research
  notes (655 lines); the Privy, OKX Wallet, and X developer portal setup
  guides (129 + 108 + 142 lines); the Vercel KV setup guide, the factory
  deploy plan, and the Termux deploy guide (156 + 140 + 113 lines). The
  full file list lives in the tickets, not here, so this spec does not go
  stale if a straggler is found.
- **Translation only.** Meaning stays identical. Keep markdown formatting
  intact (headings, tables, code blocks, lists). Keep the `WIB` timezone
  abbreviation as-is (it is the standard abbreviation, not prose).
- **Placeholder prose inside commands/URLs is translated.** Placeholders
  (e.g. `<ALAMAT_WRITER>`, `<prosesor>`) are meta-variables, not
  identifiers, so their prose is translated; real identifiers, URLs,
  commands, environment variable names, addresses, and file paths stay
  byte-identical.
- **Domain vocabulary comes from `GLOSSARY.md`**, which is already
  English: Human Proof, Safety Passport, X Binding, OKX UID claim,
  TapeOut, DeWEB, Cloud Memory, Mint Gate. Do not invent new terms.
- **Parallel implementation in one shared checkout**, one disjoint file
  set per implementer. The `implement-spec` skill prescribes a worktree
  per implementer, but this change is pure prose in disjoint `.md` files:
  no code is touched, no builds run, no shared files are edited, so
  worktrees would add cost without benefit. Implementers do not run
  `npm run build` or `npm ci` (a previous build's retro found concurrent
  `npm ci` breaks the shared `node_modules`); the coordinator runs the
  full verification once after integration.
- **One commit per ticket area**, each implementer committing only its own
  ticket's files (`git add <exact files>`), retrying on `index.lock`
  contention. No push; the parent handles pushing separately.
- **No TDD loop in the usual sense**: there is no new behaviour to drive.
  Each ticket's red/green check is the grep sweep on its files: red while
  Indonesian matches remain, green when the sweep reports zero. The
  existing test suite is the regression seam.

## Testing Decisions

- **Detection seam (highest): the grep sweep.** The same four word lists
  from the audit, run over all tracked files. A good check reports zero
  matches; any match must be judged (English homographs like `API` are
  not Indonesian) and either translated or recorded as a false positive.
- **Regression seam: the existing suite.** `npm test`, `npx tsc --noEmit`,
  `npm run build`, `npm run test:routes` (needs build first), `forge test`.
  Translation of `.md` files cannot change behaviour, so the suite guards
  against accidental edits outside the 7 files. Contracts must be
  untouched (`git diff` on `contracts/` must be empty).
- **No new tests.** Nothing behavioural is added, so there is nothing new
  to test. The sweep is the acceptance test.

## Out of Scope

- `docs/BUILD-X-SUBMISSION.md`: modified in the working tree by another
  chat's work, already English, must not be committed from this branch.
- `.github/workflows/ci.yml` and `lib/forge-std`: never touched.
- `.env.local`, `node_modules/`, `out/`, `.next/`: untracked/ignored.
- `package-lock.json`: no prose.
- Git history: only the working tree matters.
- Pushing to GitHub: the parent handles it.
- Behaviour, feature, or content changes of any kind.
- Changing the chat language: chat stays Indonesian.

## Further Notes

- The user approved this work explicitly ("audit lagi, jangan ada file
  yang pake bahasa Indonesia" — "audit again; no file should use
  Indonesian").
- The guides were written in Indonesian so the user could follow them;
  after translation the user follows steps from chat instead.
- If the final sweep finds an Indonesian straggler outside the 7 files,
  translate it too and record it; the goal is zero Indonesian in tracked
  files, not just the 7.
