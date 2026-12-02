# 01: Translate the TapeOut research notes to English

**What to build:** the TapeOut research document reads fully in English,
with identical meaning, structure, and formatting, so a judge can follow
why the policy circuit and the anchor design were chosen.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Files (only these):**
- `docs/TAPEOUT_RESEARCH.md` (655 lines, ~496 Indonesian function-word
  matches; fully Indonesian prose)

**Rules:**
- Translation only: no behaviour changes, no content added/removed/restructured.
- Keep markdown formatting intact (headings, tables, code blocks, lists).
- Keep code identifiers, URLs, commands, env var names, addresses, file
  paths, and the `WIB` timezone abbreviation unchanged.
- Use `GLOSSARY.md` vocabulary (Human Proof, Safety Passport, TapeOut,
  DeWEB, Mint Gate). Do not invent new terms.
- Do NOT touch any other file, especially not
  `docs/BUILD-X-SUBMISSION.md`, `.github/workflows/ci.yml`,
  `lib/forge-std`, or `.env.local`.
- Do NOT run `npm run build` or `npm ci` (shared checkout; the
  coordinator runs verification after integration).

**Red/green check (this ticket's TDD loop):** red = the grep sweep below
reports Indonesian matches in your file; green = zero matches.
Run the sweep before starting (red) and after finishing (green).

```sh
cd ~/workspace/Xaverus
grep -o -i -E '\b(yang|untuk|dengan|adalah|tidak|dari|pada|sudah|belum|kalau|jika|atau|saat|setelah|sebelum|juga|hanya|bisa|harus|perlu|akan|ini|itu|pengguna|catatan|langkah|dompet|bukti|kunci|pukul)\b' docs/TAPEOUT_RESEARCH.md | wc -l
```

- [ ] `docs/TAPEOUT_RESEARCH.md` reads fully in English; the sweep above reports 0
- [ ] Meaning, structure, and formatting identical to the Indonesian original
- [ ] No identifiers, URLs, commands, env vars, addresses, or paths changed
- [ ] Work committed on branch `build-x/human-proof-mint` (`git add` only the file above; retry on `index.lock` contention)
