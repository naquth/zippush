<p align="center"><img src="public/brand/logo-dark.png" alt="Naquth" width="320"></p>

# Naquth

Push **ZIP, folder, atau file** ke GitHub dalam **satu commit** — langsung dari browser, tanpa terminal, tanpa server.

## Desain
Gaya **native lembut dengan inti diff**: kanvas abu kebiruan, kartu putih berbentuk grup inset, aksen **biru ultramarin**, judul besar, tombol aksi pil 56px, dan tab bar melayang di HP (rail kiri di desktop). Layar Unggah mengalir dari Sumber → Tujuan → Antrean → Tinjau → Luncurkan; ringkasan perubahan tampil sebagai bar proporsi diffstat, pil jumlah, dan daftar file dengan glyph `+` baru / `~` diubah / `−` dihapus (hijau, kuning, merah). Halaman Penjelajah, Repositori, dan Pengaturan memakai pola daftar inset yang sama: baris dapat digeser ke kiri (atau ketuk ⋯) untuk menampilkan aksi Unduh dan Hapus, dan Pengaturan dibagi per bagian dengan caption dan catatan kaki. Mode gelap memakai palet grafit kebiruan yang sama. Font self-hosted: Figtree (UI) dan Geist Mono (path dan kode) — tanpa request ke pihak ketiga.

## Kenapa cepat & tidak timeout

Tool serupa mengirim **2 request per file, berurutan, 1 commit per file**. Naquth memakai Git Data API:

1. Membaca tree repo (3 request) dan menghitung SHA Git tiap file lokal → **hanya file yang berubah** yang dikirim.
2. File **teks** ditanam langsung di request tree (0 request tambahan). File **biner** diunggah sebagai blob, **paralel** (6 sekaligus).
3. Tree dibuat berantai → **1 commit** → **1 update branch**. Gagal di tengah jalan = repo tidak berubah; aman diulang.
4. Tahan banting: timeout 30 dtk/request, retry + backoff, patuh `Retry-After`/rate-limit GitHub, layar dijaga tetap menyala selama proses.

ZIP 600 file teks ≈ **<10 request** (sebelumnya 600+).

## Fitur
- Seret & lepas file/folder, pilih folder, atau ZIP (diekstrak di browser; sampah `__MACOSX`, `.DS_Store`, `.git`, path `../` dibuang; folder pembungkus otomatis dibuang)
- **Pratinjau perubahan** sebelum push (baru / diubah / dihapus / sama)
- Target folder, template pesan commit (`{filename} {count} {date}`), mode **mirror** (hapus file lama, dibatasi ke target folder)
- **Penjelajah**: telusuri, buka, hapus file/folder (1 commit)
- **Repositori**: daftar publik **dan privat**, jadikan target, buat, hapus (wajib ketik nama)
- Mode terang/gelap, PWA (service worker berversi), responsif mobile, deep-link per layar (`#settings`)

## Changelog AI
Aktifkan di **Pengaturan → Changelog AI**: setiap unggahan, pesan commit disusun otomatis dari perubahan nyata (file baru / diubah / dihapus) — subjek ≤72 karakter + poin-poin ringkas, Bahasa Indonesia atau English. Penyedia: Anthropic, OpenAI, Gemini, Groq, OpenRouter — OpenRouter tanpa model manual mengambil daftar model gratis yang sedang aktif lalu **membalapkan 3 model sekaligus** — yang pertama menjawab menang, jadi satu model yang lambat/macet tidak menahan commit (model bisa diisi manual) (API key milikmu, dipanggil langsung dari browser).
- Default hanya **nama file** yang dikirim; cuplikan isi file (±500 karakter, maks. 10 file teks) hanya bila kamu mengaktifkannya.
- AI gagal / timeout / kunci kosong → otomatis pakai template pesan commit; unggahan tidak pernah tertahan.
- Pratinjau (dry-run) tidak memanggil AI.

## Privasi & keamanan
- Tidak ada backend: browser → `api.github.com` langsung (dikunci oleh CSP `connect-src`).
- Token & kunci AI **default hanya di sessionStorage** (hilang saat tab ditutup). "Ingat token" opsional (disimpan tanpa enkripsi — jangan di perangkat bersama). Ekspor konfigurasi **tidak** menyertakan token.
- Scope token: `repo` (+ `workflow` bila menyentuh `.github/workflows`, + `delete_repo` untuk hapus repo). Fine-grained token per-repo lebih aman.

## Menjalankan
```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # hasil statis di dist/
npm run preview    # uji build produksi
npm test           # 33 tes engine + 16 tes AI + uji render aplikasi
npm run typecheck && npm run lint
```
Stack: **Vite + React + TypeScript + Tailwind** (SPA statis, tanpa server). Deploy: folder `dist/` ke hosting statis mana pun — Cloudflare Pages, Netlify, GitHub Pages, atau Vercel.
Header keamanan & CSP ada di `public/_headers` (Cloudflare Pages/Netlify) dan `vercel.json` (Vercel). Di GitHub Pages header tidak bisa diatur; pindahkan CSP ke tag `<meta http-equiv>` di `index.html`.

### Uji end-to-end (opsional)
`e2e/` berisi skrip Playwright (Python) + GitHub palsu yang menjalankan seluruh alur UI di build produksi:
```bash
pip install playwright && playwright install chromium
npm run build && npm run preview -- --port 3100 &
python3 e2e/e2e.py
```

## Lisensi
MIT © 2026 Naquth — lihat `LICENSE`.
