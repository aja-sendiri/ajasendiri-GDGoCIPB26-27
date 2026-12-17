# Artha — Arsitektur & Cetak Biru Minggu Pertama

**Artha** adalah *Human-in-the-Loop (HITL) AI Operations Copilot* untuk UMKM yang menyatukan data operasional yang tersebar (spreadsheet stok/pesanan, nota PDF/foto, dan chat pelanggan/supplier) ke dalam satu alur kerja yang aman, terkontrol, dan bebas transaksi ganda.

---

## 1. Tech Stack Final (Ringan, Cepat, & Bebas Over-Engineering)

| Lapisan | Pilihan | Alasan Pemilihan |
| --- | --- | --- |
| **Frontend** | React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + shadcn/ui + React Router + TanStack Query | Bundle ringan (shadcn/ui hanya menyalin komponen yang dipakai), UI responsif untuk dashboard UMKM, caching & refetch approval queue mulus. |
| **Backend** | Hono v5 + TypeScript (stateless) | Sangat ringan, native support di Vercel Functions sekaligus mudah dijalankan lokal via `@hono/node-server`. |
| **AI Engine** | Vercel AI SDK (`ai` + `@ai-sdk/google`) + Gemini (`gemini-2.5-flash`) | Menggunakan `generateText` + `Output.object({ schema })` dengan validasi Zod untuk ekstraksi nota/chat terstruktur yang cepat dan murah. |
| **Database, Auth, Storage, Realtime** | Supabase (`@supabase/supabase-js` via HTTPS) | Menghindari isu *connection pool exhaustion* di lingkungan serverless, sekaligus menyediakan Postgres, Auth, Storage (upload nota langsung), dan Realtime (notifikasi In-App). |
| **Antrean & Anti-Duplikat** | Tanpa Redis + BullMQ — pakai *status state machine* + `idempotency_key` di Postgres | Menghemat RAM/biaya server Redis dan mencegah kuota polling habis; cukup untuk skala proses AI 2–5 detik dengan persetujuan manusia. |
| **Notifikasi** | In-App (Supabase Realtime) + Telegram Bot API | Gratis, setup cepat tanpa custom domain (berbeda dengan Resend yang dibatasi jika belum punya domain), dan mendukung tombol *Approve/Reject* langsung dari HP UMKM. |
| **Hosting** | 2 Project Terpisah di Vercel (`frontend/` & `backend/`) | Gratis tanpa *cold start* tidur 50 detik (seperti Render Free) dan tetap menjaga batas release terpisah antara UI dan API. |

---

## 2. Diagram Alur Arsitektur (End-to-End HITL)

```mermaid
flowchart LR
    U["Pelaku UMKM (Browser / HP)"] --> FE["React + Vite (Vercel Frontend)"]
    FE -->|Auth & Upload Nota Langsung| SB_AS["Supabase Auth & Storage (Bucket: receipts)"]
    FE -->|REST API + Bearer JWT| BE["Hono API (Vercel Backend)"]
    BE -->|Validasi JWT & RLS| SB_DB["Supabase Postgres"]
    BE -->|Ekstraksi Terstruktur| AI["Gemini API (via Vercel AI SDK)"]
    AI -->|JSON + Confidence + Cek Duplikat| BE
    BE -->|Simpan Draf + idempotency_key| SB_DB
    SB_DB -->|Realtime Event| FE
    BE -->|Kirim Alert + Inline Approve/Reject| TG["Telegram Bot API"]
    TG -->|Webhook Callback| BE
    U -->|Review / Edit / Approve| FE
    U -->|Quick Approve / Reject| TG
    FE -->|POST /api/approvals/:id/decision| BE
    BE -->|Eksekusi Transaksi + Mutasi Stok + Audit Log| SB_DB
```

### Catatan Penting Batas Upload (Vercel Serverless)
Vercel Functions memiliki batas body request sebesar **4.5 MB**. Oleh karena itu, file foto atau PDF nota **tidak** dikirim langsung ke backend Hono, melainkan diunggah langsung dari Frontend ke **Supabase Storage** (`receipts` bucket), lalu Frontend hanya mengirim `document_id` / `storage_path` ke Hono untuk diproses oleh Gemini.

---

## 3. Struktur Folder Repositori

```text
ajasendiri-GDGoCIPB26-27/
├── docs/
│   └── architecture.md              # Dokumen arsitektur, kontrak API, & pembagian kerja
├── supabase/
│   └── migrations/
│       └── 0001_initial_schema.sql  # Skema tabel, RLS, trigger, storage bucket, realtime
├── backend/                         # Project Vercel #2 (Root Directory: backend)
│   ├── src/
│   │   ├── config/env.ts            # Validasi env dengan Zod
│   │   ├── lib/
│   │   │   ├── ai.ts                # Vercel AI SDK + Gemini structured output helper
│   │   │   ├── supabase.ts          # Admin client & User RLS-scoped client
│   │   │   └── telegram.ts          # Wrapper ringan Telegram Bot API
│   │   ├── middleware/auth.ts       # Verifikasi Supabase JWT
│   │   ├── routes/
│   │   │   ├── health.ts            # GET /api/health
│   │   │   ├── me.ts                # GET /api/me
│   │   │   └── approvals.ts         # GET /api/approvals, POST /api/approvals/:id/decision
│   │   ├── app.ts                   # Komposisi Hono app (CORS, logger, error handler, routes)
│   │   ├── index.ts                 # Entrypoint Vercel (export default app)
│   │   └── server.ts                # Entrypoint lokal Node (@hono/node-server)
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
└── frontend/                        # Project Vercel #1 (Root Directory: frontend)
    ├── src/
    │   ├── components/
    │   │   ├── layout/AppLayout.tsx # Sidebar & mobile shell
    │   │   └── ui/                  # Komponen shadcn/ui ringan (button, card, badge)
    │   ├── context/AuthContext.tsx  # State session Supabase
    │   ├── lib/                     # api.ts, env.ts, query-client.ts, supabase.ts, utils.ts
    │   ├── pages/                   # Dashboard, Approvals, Ingest, Inventory, Auth
    │   ├── App.tsx
    │   └── main.tsx
    ├── components.json
    ├── vercel.json                  # SPA fallback rewrite
    ├── .env.example
    ├── package.json
    └── vite.config.ts
```

---

## 4. Kontrak API

### Tersedia di Boilerplate Minggu 1
| Method & Path | Auth | Deskripsi |
| --- | --- | --- |
| `GET /api/health` | Publik | Cek status server & kesiapan integrasi (`supabase`, `gemini`, `telegram`). |
| `GET /api/me` | Bearer JWT | Mengambil profil pengguna UMKM dari tabel `public.profiles`. |
| `GET /api/approvals` | Bearer JWT | Mengambil daftar `action_drafts` milik user (opsional `?status=pending_review`). |
| `POST /api/approvals/:id/decision` | Bearer JWT | Memproses keputusan `approved` atau `rejected` (beserta `edited_payload` opsional) secara idempoten dari status `pending_review` dan mencatat `audit_logs`. |

### Rencana Endpoint Minggu 2
| Method & Path | Auth | Deskripsi |
| --- | --- | --- |
| `GET/POST/PATCH /api/inventory` | Bearer JWT | CRUD produk/stok, ambang stok minimum, dan impor CSV/spreadsheet. |
| `GET/POST /api/contacts` | Bearer JWT | CRUD kontak supplier dan pelanggan. |
| `POST /api/ingest` | Bearer JWT | Memicu ekstraksi Gemini atas `storage_path` (nota foto/PDF) atau `raw_text` (chat/WA), mengecek `content_hash` untuk deteksi duplikat, lalu membuat baris `action_drafts` + notifikasi. |
| `POST /api/approvals/:id/execute` | Bearer JWT | Mengeksekusi draft yang sudah `approved` menjadi baris `transactions` & `stock_movements` (atau menyatukannya dalam transaksi atomik saat approve). |
| `POST /api/webhooks/telegram` | Secret Header | Menerima perintah `/start <token>` untuk pairing akun UMKM dan callback tombol *Approve/Reject* dari Telegram. |

---

## 5. Checklist Minggu Pertama & Pembagian Kerja Minggu Kedua

### Checklist Minggu Pertama (Target Fondasi)
- [x] Finalisasi tech stack ringan & arsitektur HITL
- [x] Skema database Supabase (`0001_initial_schema.sql`) + RLS + Storage + Realtime
- [x] Boilerplate Backend Hono siap deploy Vercel + local Node dev server
- [x] Boilerplate Frontend React + Tailwind v4 + shadcn/ui + TanStack Query + Auth
- [ ] Jalankan migrasi SQL di Supabase Dashboard & isi `.env` tim
- [ ] Deploy awal `frontend/` dan `backend/` ke Vercel

### Pembagian Kerja Paralel Minggu Kedua
1. **Track Backend & AI (`backend/src/routes/ingest.ts`, `inventory.ts`, `contacts.ts`):**
   - Implementasi endpoint `POST /api/ingest` memakai `extractStructured()` (Gemini) + pencocokan produk/kontak + deteksi duplikat `content_hash`.
   - Implementasi eksekusi atomik saat `approved` (insert `transactions`, update `products.stock_qty`, insert `stock_movements`).
   - Implementasi `POST /api/webhooks/telegram` untuk pairing & tombol inline *Approve/Reject*.
2. **Track Frontend (`frontend/src/pages/`):**
   - **Inventory & Contacts:** Tabel stok dengan indikator stok menipis, form tambah produk/kontak, dan parser impor CSV.
   - **Ingest AI:** Upload drag-and-drop nota ke Supabase Storage + input paste chat + preview hasil ekstraksi.
   - **Approval Queue:** Kartu review draf AI (edit nominal/qty sebelum klik Approve/Reject), penanda peringatan duplikat, dan lonceng notifikasi Realtime.
3. **Track QA & Demo Flow:**
   - Siapkan data contoh UMKM (daftar produk, 1 contoh foto nota supplier, 1 contoh teks chat pesanan pelanggan) dan uji skenario anti-duplikat serta Telegram quick-approve.
