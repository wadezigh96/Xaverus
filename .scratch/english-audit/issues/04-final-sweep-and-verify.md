# 04: Final Indonesian sweep and verification

**What to build:** independent confirmation that no tracked file in the
repo contains Indonesian anymore, with any straggler translated and
reported, so the English-only goal is proven rather than assumed.

**Blocked by:** 01, 02, 03 (all translations must be in first).

**Status:** ready-for-agent

**What to do:**
1. Re-run the full four-list grep sweep over ALL tracked files
   (excluding `package-lock.json`, `docs/BUILD-X-SUBMISSION.md`,
   `.github/workflows/ci.yml`, `lib/forge-std`):
   - function words: `yang|untuk|dengan|adalah|tidak|dari|pada|sudah|belum|kalau|jika|atau|saat|setelah|sebelum|juga|hanya|bisa|harus|perlu|akan|ini|itu`
   - content words: `pengguna|catatan|langkah|dompet|tombol|masuk|tambah|hapus|simpan|pilih|tekan|kirim|salin|pasang|jalankan|perintah|pesan|peringatan|kesalahan|berhasil|gagal|penting|contoh|berikut|buka|tutup|baru|sekarang|nanti|halaman|akun|sandi|rahasia|aman|gratis|biaya|murah|cepat|besar|kecil|benar|salah|baik|mudah|sulit|jelas|mungkin|jangan|dapat|digunakan|membuat|menambahkan|menggunakan|dilakukan|tersebut|karena|ketika|selama|sampai|antara|oleh|kepada|mereka|kita|kami|saya|anda|kamu|dia|bukti|kunci|sebuah|semua|setiap|beberapa|lain|apa|siapa|dimana|kapan|bagaimana|mengapa|apakah|yaitu|yakni|misalnya|artinya|tentang|tanpa|dalam|luar|atas|bawah|depan|belakang|lewat|melalui|menuju|terhadap|secara|supaya|agar|meskipun|walaupun|namun|tetapi|melainkan|sedangkan|sementara|apabila|seandainya|seolah|seperti|bagai|hampir|saja|pun|lagi|masih|pernah|sering|jarang|kadang|selalu|biasanya|umumnya|khususnya|terutama|apalagi|bahkan|justru|memang|tentu|pasti|ternyata|semoga|tolong|maaf|selamat`
   - passive/affixed forms: `verifikasi|penjangkaran|terverifikasi|pencatatan|penandatangan|menandatangani|memverifikasi|diterbitkan|ditandatangani|dicatat|dipasang|dihapus|dibuat|ditambahkan|dijalankan|ditemukan|dikonfirmasi|dikirim|diterima|disimpan|diperbarui|diperbaiki|diuji|dicek|dibaca|ditulis|dilihat|didapat|diberikan|diminta|dipilih|ditekan|dibuka|ditutup|diisi|dicoba|diselesaikan|dimulai|ditampilkan|diunduh|diunggah|dibagikan`
   - time marker: `pukul`
   Use word boundaries (`\b...\b`) and case-insensitive matching.
2. Judge every match: English homographs (`API`, `data`, `air`, `jam`,
   `program`, `internet`) are NOT Indonesian. Real Indonesian must be
   translated (same rules as tickets 01–03: meaning identical, identifiers
   unchanged) — including stragglers outside the original 7 files.
3. Confirm the 7 translated files still read correctly (spot-check the
   translated prose for meaning and formatting).

**Rules:**
- Do NOT touch `docs/BUILD-X-SUBMISSION.md`, `.github/workflows/ci.yml`,
  `lib/forge-std`, or `.env.local`.
- Do NOT run `npm run build` or `npm ci` (shared checkout; the
  coordinator runs verification after integration).
- If you fix stragglers, commit only the files you changed
  (`git add` only those files; retry on `index.lock` contention).

- [ ] Full four-list sweep over all tracked files reports 0 real Indonesian matches
- [ ] Every match judged; false positives recorded in the report, real stragglers translated
- [ ] Spot-check of the 7 translated files: prose reads correctly, formatting intact
- [ ] Report lists the word lists used, the sweep result per list, and any files fixed
