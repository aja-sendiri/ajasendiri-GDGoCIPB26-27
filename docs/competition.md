# Kepatuhan Lomba: Tech League 2026 (*Software Development*)

Ringkasan operasional dari *Guidebook Software Development Competition - Tech League 2026* (Google Developer Group on Campus IPB University, tema *"Agentic Era: Human-AI Collaboration in the Digital Economy"*). Dokumen ini bersifat internal-publik di repositori dan sengaja tidak memuat nomor kontak pribadi panitia; rujuk dokumen *guidebook* resmi dan *Dashboard Peserta* untuk komunikasi dan tautan resmi.

## 1. *Timeline* & Kebijakan *Code Freeze*

Seluruh waktu menggunakan **WIB (UTC+7)**. Keterlambatan 1 menit pada *Dashboard Peserta* otomatis ditolak sistem.

| Kegiatan | Jadwal |
| :--- | :--- |
| Periode Pengerjaan (*Preliminary*) | 7 Desember 2026 s.d. 6 Januari 2027 |
| *Regular Registration* | 10 Desember 2026 s.d. 4 Januari 2027 |
| ***Deadline Submission* Karya & *Code Freeze*** | **6 Januari 2027 (23.59 WIB)** |
| Seleksi Tahap *Preliminary* | 7 Januari 2027 s.d. 10 Januari 2027 |
| Pengumuman Finalis (5 tim terbaik) | 11 Januari 2027 (konfirmasi kehadiran maks. 23.59 WIB) |
| *Voting* Juara Favorit | 11 Januari 2027 s.d. 19 Januari 2027 (23.59 WIB) |
| *Technical Meeting* Finalis | 12 Januari 2027 |
| *Deadline Pitch Deck* | 16 Januari 2027 (23.59 WIB) |
| Presentasi Final & *Live Demo* (*Zoom*) | 17 Januari 2027 |
| Masa Aktif Minimal Tautan *Deployment*/Video/QR | **19 Januari 2027 (23.59 WIB)** |
| Pengumuman Juara | 20 Januari 2027 |
| *Awarding* (*offline*) | 30 Januari 2027 (minimal 1 perwakilan wajib hadir) |

### Aturan *Code Freeze* (Setelah 6 Januari 2027, 23.59 WIB)

- **Dilarang:** mengubah kode sumber, arsitektur sistem, maupun fitur inti aplikasi.
- **Diizinkan (*maintenance*):** *restart server*, *redeploy* pada *commit* yang sama, perpanjangan *hosting*, pengisian ulang kuota/API *key*, *reset* dan penambahan akun demo berdata *dummy*, serta perekaman video cadangan dari versi yang sudah dibekukan.

## 2. Empat Kriteria Wajib Agen AI (*Guidebook* hal. 7 & 15)

1. ***Beyond Text Generation*:** bukan sekadar *chatbot* / *prompt-response wrapper* yang hanya mengembalikan teks.
2. ***Tool Calling / Action Execution*:** agen memanggil API internal/eksternal, menjalankan *query* basis data, membaca/menulis berkas, atau memicu *webhook* layanan pihak ketiga.
3. ***Reasoning & Task Decomposition*:** memecah instruksi tingkat tinggi menjadi sub-tugas (*sub-tasks*) secara berurutan atau adaptif.
4. ***Human-in-the-Loop* (HITL):** memiliki gerbang persetujuan (*approval gate*/*checkpoint*) sebelum aksi kritis atau permanen dieksekusi.

Produk wajib berbentuk perangkat lunak interaktif utuh dengan antarmuka pengguna dan logika *backend* (bukan *CLI prompt* atau gambar rancangan semata). *No-code platform* hanya boleh dipakai untuk komponen antarmuka pendukung dan wajib diuraikan pada Proposal Teknis.

## 3. *Checklist* Format *Deliverables*

| *Deliverable* | Ketentuan Format | Penamaan Berkas |
| :--- | :--- | :--- |
| Proposal Teknis | PDF, maks. 10 MB, A4 *portrait*, Times New Roman (14 judul / 12 isi), spasi 1,5, *justified*, margin kiri 4 cm / atas-kanan-bawah 3 cm; maks. 10 hal. isi + daftar pustaka IEEE (maks. 1 hal.) + lampiran (maks. 5 hal., 3-6 *screenshot* utama, blok kode maks. 10 baris Courier New 10 pt); wajib memakai *Template Cover* resmi | `SoftDev_Nama Tim_Nama Ketua Tim_Proposal` |
| Poster Karya | JPG/PNG, maks. 5 MB, potret 4:5 (`1080 x 1350` px); memuat identitas tim, judul karya, arsitektur/fitur utama, visual UI, dan *QR code* *preview* aktif tanpa *login* s.d. 19 Jan 2027 | `SoftDev_Nama Tim_Nama Ketua Tim_Poster` |
| Video Demonstrasi | 90 detik s.d. 3 menit, min. `720p`, *one take* berkelanjutan (tanpa potongan yang menyembunyikan *error*), data sintetis/*open data*, sesuai versi *deployment*, YouTube (*Unlisted*) atau Google Drive (*Anyone with the link can view*) | Tautan URL |
| Surat Pernyataan Orisinalitas | PDF, maks. 2 MB, memakai *template* resmi, ditandatangani ketua tim + meterai (boleh digital), mencantumkan nama, NIM/NISN, tanggal, serta deklarasi penggunaan AI | `SoftDev_Nama Tim_Nama Ketua Tim_Orisinalitas` |
| Repositori Publik | *Public repository* GitHub/GitLab dengan `README.md` 9 bagian (lihat [README.md](../README.md)) | Tautan URL |
| *Live Deployment* | URL aktif tanpa hambatan otorisasi (atau disertai akun demo berdata sintetis), aktif minimal s.d. 19 Jan 2027 23.59 WIB | Tautan URL |
| *Pitch Deck* (Final) | PDF, maks. 20 MB, maks. 15 *slide* (di luar *cover* & lampiran); wajib memuat daftar *library*/*dependency* beserta lisensi, deklarasi alat AI, dan data sintetis | `SoftDev_Nama Tim_Nama Ketua Tim_PitchDeck` |

### Ketentuan Bahasa (*Guidebook* hal. 13)

- Dokumen karya lomba dan *UI copy* menggunakan Bahasa Indonesia yang baik dan benar; istilah teknis berbahasa asing ditulis miring (*italic*).
- *Code identifiers*, *commit messages*, nama *field* API, dan dokumentasi teknis internal pengembang tetap menggunakan Bahasa Inggris sesuai kesepakatan tim di [AGENTS.md](../AGENTS.md).

## 4. Matriks Pelanggaran & Sanksi (*Guidebook* hal. 25)

| Tingkat | Contoh Pelanggaran | Sanksi |
| :--- | :--- | :--- |
| Ringan | Berkas tidak sesuai format atau video di luar rentang 90 detik - 3 menit | Pengurangan 5 poin |
| Sedang | Ketidakhadiran tanpa izin, tidak menaati arahan panitia, atau pelanggaran tata tertib | Pengurangan 15 poin |
| Besar | Plagiarisme, pemalsuan data/dokumen, **penggunaan AI atau karya pihak lain tanpa deklarasi**, kecurangan/joki, konten terlarang (SARA, pornografi, kekerasan, diskriminasi, pencemaran nama baik), *malware*, atau mengganggu jalannya kegiatan | **Diskualifikasi dan pencabutan penghargaan** |

Pelanggaran oleh satu anggota berlaku bagi seluruh tim. Klarifikasi dugaan pelanggaran disampaikan melalui ketua tim dalam 1 x 24 jam.

## 5. Bobot Penilaian

- ***Preliminary*:** Implementasi Agen AI & Kolaborasi Manusia (**25%**), Fungsionalitas & Kualitas Teknis Produk (**20%**), Identifikasi Masalah & Nilai Solusi (**20%**), Arsitektur Sistem & Rekayasa Teknis (**15%**), Rancangan UI/UX & Visual Poster (**10%**), Potensi Dampak & Keberlanjutan (**10%**).
- **Final:** Demonstrasi *Live* & Eksekusi Agen AI (**30%**), Penguasaan Teknis & Tanya Jawab (**25%**), Fungsionalitas & Stabilitas Aplikasi (**20%**), Kualitas Presentasi & *Pitch Deck* (**15%**), UI/UX & Kesiapan Pengguna (**10%**).

Pada Final, alokasi waktu adalah 10 menit presentasi + *live demo* dan 10 menit tanya jawab (pemulihan kendala teknis maks. 2 menit sebelum beralih ke video cadangan). Mentor/dosen dilarang masuk ruang penjurian, dan seluruh anggota yang presentasi wajib menguasai kode sumber, arsitektur, serta logika agen AI.

## 6. Log Kode Pra-Lomba, Alat Bantu AI & Atribusi Pihak Ketiga

Perbarui bagian ini setiap kali menambah *library*, *template*, aset, atau memakai alat bantu AI, lalu salin ke Proposal Teknis, Surat Pernyataan Orisinalitas, dan *Pitch Deck*.

### A. Kode Pra-Lomba (Sebelum 7 Desember 2026)

- **Status di *git history* (`main`):** Tidak ada. *Commit* paling awal (`076c84d`) tercatat pada **15 Desember 2026**, di dalam periode lomba (7 Desember 2026 s.d. 6 Januari 2027).
- **Tindakan tim sebelum *submission*:** Pastikan tidak ada berkas kode pribadi lama dari luar *git* (sebelum 7 Desember 2026) yang disalin masuk tanpa deklarasi tertulis.

### B. Deklarasi Penggunaan Alat Bantu AI (*Wajib Disalin ke Surat Orisinalitas & Pitch Deck*)

| Alat AI | Peran / Kegunaan (*brainstorming*, dokumentasi, *debugging*, *refactoring*, dll.) | Cakupan / Modul | Tanggal / Catatan |
| :--- | :--- | :--- | :--- |
| Claude Code (Claude Opus 5.5 dan 5.6, Anthropic) | Implementasi kode, *code review*, *debugging*, penulisan *unit test*, dan perbaikan keamanan berdasarkan *review* tim | `backend/src/modules/contexts/`, `backend/src/modules/notifications/`, `backend/src/modules/audit-logs/`, preferensi notifikasi di `backend/src/modules/auth/`, `backend/src/modules/background-jobs/`, pelacakan progres dan pengiriman *email* di `backend/src/jobs/` serta `backend/src/lib/mailer.ts`, koneksi Gmail di `backend/src/modules/gmail/`, `backend/src/lib/google-oauth.ts`, dan `frontend/src/features/settings/`, migrasi terkait, dan *unit test* modul tersebut | 21-24 Desember 2026; seluruh hasil ditinjau tim lewat *pull request* (PR #25, PR #29, PR #32, PR #39, dan PR #42) |
| Antigravity (Google DeepMind) | Perancangan arsitektur, implementasi *backend* dan UI, *unit test*, dan audit keamanan modul Chat AI | `backend/src/modules/chat/`, `backend/src/modules/approvals/`, `frontend/src/features/chat/`, `frontend/src/components/custom/chat-*`, `frontend/src/components/ui/` (*AI Elements*), `frontend/tests/chat-*.test.ts` | 23-24 Desember 2026; ditinjau tim melalui *code review* dan pengujian lokal |
| `[Isi oleh tim sebelum submission]` | `[contoh: brainstorming, review dokumentasi, debugging]` | `[contoh: docs/, backend/, frontend/]` | `[Wajib jujur & lengkap]` |

### C. Atribusi *Library*, *Template*, & Aset Pihak Ketiga

| Kategori | Sumber / Nama | Lisensi | Penggunaan di Artha |
| :--- | :--- | :--- | :--- |
| *Backend runtime & dependencies* | Lihat [backend/package.json](../backend/package.json) (`hono`, `zod`, `@supabase/supabase-js`, `ai`, `@ai-sdk/groq`, `@ai-sdk/openai-compatible`, `@ai-sdk/google`, `bullmq`, `ioredis`, `exceljs`, `jszip`, `nodemailer`, `unpdf`) | `Apache-2.0`: `ai`, `@ai-sdk/google`, `@ai-sdk/groq`, `@ai-sdk/openai-compatible`; `MIT`: `@supabase/supabase-js`, `bullmq`, `exceljs`, `hono`, `ioredis`, `unpdf`, `zod`; `MIT-0`: `nodemailer`; `jszip`: `(MIT OR GPL-3.0-or-later)` (memilih opsi lisensi `MIT`) | API server, validasi, DB/Auth, fondasi AI/queue/parser |
| *Frontend dependencies* | Lihat [frontend/package.json](../frontend/package.json) (`react`, `react-router`, `nuqs`, `vite-plus`, `@voidzero-dev/vite-plus-core`, `oxlint`, `oxfmt`, `vitest`, `tsrs`, `tailwindcss`, `radix-ui`, `lucide-react`, `sonner`, `zod`, `react-hook-form`, `@supabase/supabase-js`, `@mirayavandiepen/bricka`, `@shadcn/react`, `shiki`) | `MIT`: `nuqs`, `vite-plus`, `@voidzero-dev/vite-plus-core`, `oxlint`, `oxfmt`, `vitest`, `@mirayavandiepen/bricka`, `shiki`; `Apache-2.0`: `tsrs`; cek lisensi paket lain sebelum *submission* | Antarmuka web SPA, *bundler*, *linter*, *routing*, *URL query state*, *styling*, *state*, *chat composer*, *syntax highlighting* (`@ai-sdk/react` telah dihapus karena *streaming* memakai *custom* SSE *replay*) |
| Komponen UI / *Template* | `shadcn/ui` (*primitives* & *AI Elements* di `frontend/src/components/ui/`), `@fontsource-variable/geist` | Cek lisensi resmi (`MIT` / `OFL` - verifikasi ulang sebelum *submission*) | Komponen dasar UI, *chat primitives*, dan *font* cadangan yang dikustomisasi |
| Aset gambar / ikon / data *dummy* | Foto *hero* halaman `/auth` dari [Unsplash (`photo-1499750310107-5fef28a66643`)](https://images.unsplash.com/photo-1499750310107-5fef28a66643?q=80&w=1170&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D) | *Unsplash License* | Visual editorial halaman *login* (`frontend/src/features/auth/pages/auth.page.tsx`) |
| Referensi token tema | [tweakcn.com](https://tweakcn.com/) (struktur token *Tailwind CSS v4 OKLCH* dari preset *Modern Minimal*, *Twitter*, dan *Starry Night*) | Referensi desain / *MIT* (tweakcn) | Kalibrasi palet *Cobalt Blue* di `frontend/src/global.css` (`:root` & `.dark`) dengan kontras WCAG AA/AAA |

## 7. Data Pribadi, Privasi Penyedia AI & Status Evaluasi Agen

- Seluruh data pada akun demo, *seed*, tangkapan layar Proposal, Poster, Video Demonstrasi, dan *Pitch Deck* **wajib berupa data sintetis/fiktif** atau *open data* sesuai lisensi.
- Data pribadi nyata hanya diperbolehkan dengan bukti persetujuan tertulis dari pemilik data.
- **Catatan privasi *provider* LLM:** *Gemini Free Tier* tidak mengecualikan Indonesia dari kebijakan peningkatan produk berbasis data pengguna. Oleh karena itu, jangan mengirim data pribadi nyata ke *Gemini Free Tier*; gunakan *Paid Tier*, *Ollama Cloud*, atau *endpoint* *9Router* yang terverifikasi untuk data nyata, dan batasi demo/pengembangan pada data sintetis.
- **Ringkasan hasil evaluasi (`T18`):**
  - **Uji *mock*/unit lokal (`backend/tests/modules/chat/agent-evals.test.ts`):** Lulus untuk ke-4 kriteria *agentic* (dekomposisi *multi-step*, *tool calling* ber-*closure* `userId`, *draft-only* HITL `pending_review`, serta ketahanan *indirect prompt injection* dengan *wrapping* `<untrusted_data level="2">` dan *stripping* *field* terlarang) memakai data sintetis tanpa PII nyata.
  - **Uji *provider* AI *live* & Postgres *live*:** **Belum dijalankan** pada *worktree* lokal ini karena `DATABASE_URL` dan *API key* penyedia AI tidak diset; wajib dijalankan pada lingkungan *staging*/demo sebelum *code freeze* `2027-01-06 23.59 WIB`.
