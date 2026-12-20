# Artha

**Human-in-the-Loop AI Operations Copilot untuk UMKM** — menyatukan data stok, nota foto/PDF, serta chat supplier dan pelanggan ke dalam satu alur review yang aman, terkontrol, dan bebas transaksi ganda.

---

## Ringkasan Tech Stack

| Lapisan | Teknologi | Hosting / Layanan |
| --- | --- | --- |
| **Frontend** | React 19, Vite 8, TypeScript, Tailwind CSS v4, shadcn/ui, React Router, TanStack Query | Vercel (`frontend/`) |
| **Backend** | Hono v5, TypeScript, Zod | Vercel (`backend/`) |
| **AI Engine** | Vercel AI SDK (`ai` + `@ai-sdk/google`), Gemini (`gemini-2.5-flash`) | Google Gemini API |
| **Database, Auth, Storage, Realtime** | Supabase Postgres + RLS + Storage (`receipts`) + Realtime | Supabase |
| **Notifikasi** | In-App (Supabase Realtime) + Telegram Bot API | Supabase + Telegram |

Lihat rancangan lengkap di [docs/architecture.md](docs/architecture.md) dan skema database awal di [supabase/migrations/0001_initial_schema.sql](supabase/migrations/0001_initial_schema.sql).

---

## Setup Lokal

### 1. Siapkan Database Supabase
1. Buat project baru di Supabase.
2. Buka **SQL Editor** di Supabase Dashboard, lalu jalankan seluruh isi file `supabase/migrations/0001_initial_schema.sql`.
3. Catat `Project URL`, `anon public key`, dan `service_role key` dari **Project Settings → API**.

### 2. Jalankan Backend (`backend/`)
```bash
cd backend
cp .env.example .env
# Isi SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, GOOGLE_GENERATIVE_AI_API_KEY, TELEGRAM_BOT_TOKEN
npm install
npm run dev
```
Server lokal berjalan di `http://localhost:3000` (cek `GET http://localhost:3000/api/health`).

### 3. Jalankan Frontend (`frontend/`)
```bash
cd frontend
cp .env.example .env
# Isi VITE_API_URL=http://localhost:3000, VITE_SUPABASE_URL, dan VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```
Aplikasi web berjalan di `http://localhost:5173`.

---

## Panduan Deploy ke Vercel (2 Project Terpisah)

Repositori ini dirancang agar `frontend/` dan `backend/` dapat dideploy sebagai **2 project Vercel terpisah** dari 1 repo GitHub yang sama:

1. **Project Backend (`artha-api`)**
   - **Root Directory:** `backend`
   - **Environment Variables:** `FRONTEND_URL` (URL Vercel frontend), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`.
2. **Project Frontend (`artha-web`)**
   - **Root Directory:** `frontend`
   - **Environment Variables:** `VITE_API_URL` (URL Vercel backend), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
