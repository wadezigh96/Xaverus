# 02: Translate the wallet and portal setup guides to English

**What to build:** the Privy, OKX Wallet, and X developer portal setup
guides read fully in English, with identical meaning, structure, and
formatting, so a judge can reproduce the minting setup.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Files (only these):**
- `docs/PRIVY_SETUP_GUIDE.md` (129 lines)
- `docs/OKX_WALLET_GUIDE.md` (108 lines)
- `docs/X_DEVELOPER_PORTAL_GUIDE.md` (142 lines)

**Rules:**
- Translation only: no behaviour changes, no content added/removed/restructured.
- Keep markdown formatting intact (headings, tables, code blocks, lists,
  numbered steps with one action per step).
- Keep code identifiers, URLs, commands, env var names, addresses, file
  paths, button labels quoted from the UIs, and the `WIB` timezone
  abbreviation unchanged. (Quoted UI text such as Privy dashboard labels
  stays as it appears in the product.)
- Use `GLOSSARY.md` vocabulary (Human Proof, Safety Passport, X Binding,
  OKX UID claim). Do not invent new terms.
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
grep -o -i -E '\b(yang|untuk|dengan|adalah|tidak|dari|pada|sudah|belum|kalau|jika|atau|saat|setelah|sebelum|juga|hanya|bisa|harus|perlu|akan|ini|itu|pengguna|catatan|langkah|dompet|bukti|kunci|pukul)\b' docs/PRIVY_SETUP_GUIDE.md docs/OKX_WALLET_GUIDE.md docs/X_DEVELOPER_PORTAL_GUIDE.md | wc -l
```

- [ ] All three guides read fully in English; the sweep above reports 0
- [ ] Meaning, structure, and formatting identical to the Indonesian originals
- [ ] No identifiers, URLs, commands, env vars, addresses, paths, or quoted UI labels changed
- [ ] Work committed on branch `build-x/human-proof-mint` (`git add` only the files above; retry on `index.lock` contention)
