# 03: Translate the KV guide, deploy plan, and Termux guide to English

**What to build:** the Vercel KV setup guide, the factory deploy plan,
and the Termux deploy guide read fully in English, with identical
meaning, structure, and formatting, so a judge can follow the cloud
memory setup and the mainnet deployment.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Files (only these):**
- `docs/KV_SETUP_GUIDE.md` (156 lines)
- `docs/FACTORY_DEPLOY_PLAN.md` (140 lines)
- `docs/TERMUX_DEPLOY_GUIDE.md` (113 lines)

**Rules:**
- Translation only: no behaviour changes, no content added/removed/restructured.
- Keep markdown formatting intact (headings, tables, code blocks, lists,
  numbered steps with one action per step).
- Keep code identifiers, URLs, commands, env var names, addresses, file
  paths, gas/cost figures, and the `WIB` timezone abbreviation unchanged.
- Use `GLOSSARY.md` vocabulary (Human Proof, Safety Passport, Cloud
  Memory, TapeOut, DeWEB, Mint Gate). Do not invent new terms.
- Do NOT touch any other file, especially not
  `docs/BUILD-X-SUBMISSION.md`, `.github/workflows/ci.yml`,
  `lib/forge-std`, or `.env.local`.
- Do NOT run `npm run build` or `npm ci` (shared checkout; the
  coordinator runs verification after integration).

**Red/green check (this ticket's TDD loop):** red = the grep sweep below
reports Indonesian matches in your files; green = zero matches.
Run the sweep before starting (red) and after finishing (green).

```sh
cd ~/workspace/Xaverus
grep -o -i -E '\b(yang|untuk|dengan|adalah|tidak|dari|pada|sudah|belum|kalau|jika|atau|saat|setelah|sebelum|juga|hanya|bisa|harus|perlu|akan|ini|itu|pengguna|catatan|langkah|dompet|bukti|kunci|pukul)\b' docs/KV_SETUP_GUIDE.md docs/FACTORY_DEPLOY_PLAN.md docs/TERMUX_DEPLOY_GUIDE.md | wc -l
```

- [ ] All three documents read fully in English; the sweep above reports 0
- [ ] Meaning, structure, and formatting identical to the Indonesian originals
- [ ] No identifiers, URLs, commands, env vars, addresses, paths, or figures changed
- [ ] Work committed on branch `build-x/human-proof-mint` (`git add` only the files above; retry on `index.lock` contention)
