# GHOST INTEL

Tactical geospatial Wi-Fi intelligence and wireless security posture analysis workstation built with Next.js App Router, TypeScript, Tailwind CSS, Three.js / React Three Fiber, Leaflet, Recharts, and Supabase PostgreSQL.

## Setup

1. Install dependencies (Node.js 20+ required):
   ```bash
   npm install
   ```

2. Configure environment variables in `.env.local` (see `.env.example`):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
   ```

3. Apply the Supabase database migration in `supabase/migrations/0001_initial_schema.sql` using the Supabase SQL Editor or Supabase CLI (`supabase db push`).

4. Run verification & development server:
   ```bash
   npm test
   npm run typecheck
   npm run build
   npm run dev
   ```
