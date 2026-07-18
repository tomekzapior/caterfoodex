# Stack i architektura

React + Vite + TypeScript + Tailwind v4 + Supabase (SPA za loginem).

- Frontend: React + Vite + TypeScript, Tailwind v4 do stylu (config CSS-first przez @theme, nie tailwind.config).
- Baza: Supabase (Postgres). Cała logika dostępu przez RLS.
- Hosting: Netlify (front), Supabase (baza i auth).
- Komendy: `npm run dev` (lokalnie), `npm run build` (przed commitem).
- Priorytet to działający dev, nie zielone CI. Commit dopiero na wyraźne hasło usera.
