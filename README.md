# Artha

*Copilot* operasional AI berbasis *Human-in-the-Loop* (HITL) untuk UMKM Indonesia yang dirancang untuk menyatukan dokumen/struk/PDF, inventaris, kontak, dan percakapan ke dalam alur persetujuan yang dapat ditinjau sebelum aksi dijalankan.

Proyek ini dikembangkan untuk cabang *Software Development* **Tech League 2026** (GDGoC IPB University) dengan tema *"Agentic Era: Human-AI Collaboration in the Digital Economy"*.

## Fitur Utama (*Key Features*)

### Tersedia di *branch* `main` saat ini
- **Alur Persetujuan (*Approvals* HITL):** Daftar, detail, pembuatan draf, keputusan *approve*/*reject* atomik (`pending_review` -> `approved` / `rejected`), penghapusan draf, pencegahan duplikasi via `idempotency_key`, dan pencatatan *audit log* (`public.audit_logs`).
- **Arsitektur *Backend* Modular (6-file):** API server Hono dengan validasi *Zod*, pembatasan *field* respons (`*.resource.ts`), format *envelope* seragam `{ success, message, data }`, dan pola *dependency injection* repositori untuk *unit test*.
- **Antarmuka *Frontend Feature-Sliced*:** SPA React + Vite+ dengan *design token* `oklch` (*light* dan *dark mode*), validasi *runtime* respons API via `apiRequest<T>()`, dan komponen aksesibel berbasis `shadcn/ui`.
- **Fondasi Basis Data & *Tooling* CLI:** 9 tabel inti Supabase Postgres, *private Storage bucket* `receipts`, publikasi *Realtime* (`notifications`, `action_drafts`), CLI migrasi (`-- @up` / `-- @down`), dan generator modul untuk *backend* serta *frontend*.

### Dalam Pengembangan / Rencana (*Planned*)
- Integrasi autentikasi penuh (*login*, *OAuth*, *OTP*) dan kewajiban autentikasi pada seluruh *endpoint* terlindungi.
- Orkestrasi agen AI (*beyond text generation*, *tool calling*, *reasoning & task decomposition*) yang menghasilkan draf tanpa efek samping langsung sebelum disetujui manusia.
- Eksekusi asinkron idempoten melalui *queue worker* (*BullMQ* + *Redis*) pasca-persetujuan.
- Pemrosesan dokumen untrusted (PDF/XLSX) dengan batas ukuran, rasio dekompresi, dan isolasi *timeout*.

## *Tech Stack*

Versi eksak seluruh dependensi mengacu pada [backend/package.json](backend/package.json) dan [frontend/package.json](frontend/package.json).

- ***Runtime* & *Package Manager*:** Bun
- ***Backend*:** Hono, Zod, `@supabase/supabase-js`, TypeScript (`nodenext`), `bun test`
- ***Frontend*:** React, React Router, Vite+ (`vite-plus`, *bundler* & *lint-only* Oxlint), Tailwind CSS v4, `shadcn/ui` (`radix-ui`), `lucide-react`, `sonner`, `react-hook-form`, Zod, `bun test`
- **Basis Data, *Auth* & *Storage*:** Supabase (Postgres, Auth, Storage, Realtime)
- **Dependensi AI, *Queue* & Dokumen (terpasang, belum di-*wire* di `main`):** `ai`, `@ai-sdk/groq`, `@ai-sdk/react`, `bullmq`, `ioredis`, `unpdf`, `exceljs`, `jszip`

## Prasyarat Sistem (*System Prerequisites*)

- **Bun** (runtime yang diuji secara lokal: `1.4.5`; `frontend/package.json` mencantumkan `packageManager: bun@1.4.0`).
- Proyek **Supabase** aktif (URL proyek, *service-role key*, *anon key*, dan URI *Session pooler* Postgres port `5432` untuk CLI migrasi).

## *Environment Variables*

Salin `.env.example` menjadi `.env` di masing-masing paket. Jangan pernah meng-*commit* berkas `.env` atau nilai rahasia ke repositori.

### `backend/.env` ([backend/.env.example](backend/.env.example))
- `PORT` - port HTTP server (default `3000`).
- `FRONTEND_URL` - *origin* CORS yang diizinkan (default `http://localhost:5173`).
- `SUPABASE_URL` - URL proyek Supabase.
- `SUPABASE_SERVICE_ROLE_KEY` - *key* admin khusus server (melewati RLS).
- `DATABASE_URL` - URI *Session pooler* Postgres (port `5432`), hanya dipakai CLI migrasi.
- `SUPABASE_ANON_KEY` - disiapkan di `.env.example` (belum dibaca `src/config/env.ts` pada `main`).

### `frontend/.env` ([frontend/.env.example](frontend/.env.example))
- `VITE_API_URL` - URL dasar API *backend* (fallback `http://localhost:3000`).
- `VITE_SUPABASE_URL` - disiapkan di `.env.example` (belum dibaca `src/config/env.ts` pada `main`).
- `VITE_SUPABASE_ANON_KEY` - disiapkan di `.env.example` (belum dibaca `src/config/env.ts` pada `main`).

## Panduan Memulai (*Getting Started*)

### 1. Jalankan *Backend* (`:3000`)

```bash
cd backend
cp .env.example .env
bun install
bun run migrate:status
bun run dev
```

### 2. Jalankan *Frontend* (`:5173`)

```bash
cd frontend
cp .env.example .env
bun install
bun run dev
```

### 3. Verifikasi Lokal

```bash
cd backend && bun run test && bun run typecheck && bun run build
cd frontend && bun run test && bun run lint && bun run build
```

## Contoh Penggunaan (*Usage Example*)

Buka `http://localhost:5173/approvals` untuk meninjau draf persetujuan melalui antarmuka web, atau uji API *backend* secara langsung (gunakan data sintetis):

```bash
curl -sS "http://localhost:3000/api/approvals"

curl -sS -X POST "http://localhost:3000/api/approvals" \
  -H "Content-Type: application/json" \
  -d '{
    "action_type": "purchase_order_draft",
    "title": "Contoh Draf PO Biji Kopi (Sintetis)",
    "summary": "Restok mingguan toko demo",
    "payload": {
      "details": [{ "label": "Jumlah", "value": "10 kg", "mono": true }]
    },
    "confidence_score": 92,
    "total_amount": 1500000,
    "idempotency_key": "demo-po-001"
  }'

curl -sS -X PATCH "http://localhost:3000/api/approvals/<draft-uuid>/decision" \
  -H "Content-Type: application/json" \
  -d '{ "decision": "approve" }'
```

Seluruh *endpoint* mengembalikan *envelope* `{ "success": true, "message": "...", "data": ... }` atau `{ "success": false, "message": "..." }`.

## Kredensial Demo & *Live Deployment* (*Demo Credentials*)

- ***Live URL*:** `[Akan diperbarui sebelum batas pengumpulan 6 Januari 2027]`
- **Akun Demo (data sintetis/fiktif saja):** `[Akan diperbarui setelah fitur autentikasi aktif di main; jangan cantumkan kredensial produksi]`

## Lisensi & Atribusi (*License & Acknowledgments*)

- **Lisensi:** Didistribusikan di bawah lisensi **ISC** oleh **aja-sendiri**. Lihat berkas [LICENSE](LICENSE).
- **Atribusi *Open-Source* & *Template*:** Dibangun di atas pustaka *open-source* yang tercantum pada [backend/package.json](backend/package.json) dan [frontend/package.json](frontend/package.json), serta primitif antarmuka dari `shadcn/ui` dan *font* `@fontsource-variable/geist`.
- **Transparansi Alat Bantu AI:** Penggunaan alat bantu AI dan atribusi lengkap dicatat secara berkelanjutan di [docs/competition.md](docs/competition.md) untuk disalin ke dokumen *submission* resmi (*Surat Pernyataan Orisinalitas*, *Proposal Teknis*, dan *Pitch Deck*).

## Indeks Dokumentasi

- [CODEBASE.md](CODEBASE.md) - Peta arsitektur dan indeks dokumen teknis
- [AGENTS.md](AGENTS.md) - Aturan kerja kontributor & *AI coding agent*
- [docs/backend.md](docs/backend.md) - Kontrak *backend* 6-file, *auth*/RLS, dan pola *testing*
- [docs/frontend.md](docs/frontend.md) - Kontrak *frontend feature-sliced*, `@/`, *theme*, dan performa React
- [docs/database.md](docs/database.md) - Migrasi, `service_role` *grants*, RLS, *Storage*, dan *Realtime*
- [docs/domain.md](docs/domain.md) - Aturan domain HITL dan keselarasan 4 kriteria agen AI
- [docs/quality.md](docs/quality.md) - Standar konsistensi, verifikasi *library*, dan *checklist* rilis
- [docs/competition.md](docs/competition.md) - Kepatuhan *Tech League 2026*, *code freeze*, dan log atribusi/AI
- [docs/research/agent-stack-best-practices.md](docs/research/agent-stack-best-practices.md) - Riset sumber primer stack AI, *queue*, dan *document parsing*
