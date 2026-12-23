# CLAUDE.md

Cerca: neighbourhood pet-ecosystem demo (Lost & Found map, community + Q&A, learning streaks,
pet services, marketplace, Cerca AI). Next.js 15 App Router (JavaScript), Tailwind + shadcn/ui,
MongoDB, Leaflet/OSM.

## Commands
- Install: `yarn install --frozen-lockfile` (yarn.lock is the source of truth; no npm lockfile)
- Lint: `yarn lint`. Test: `yarn test` (API tests need MongoDB; use DB `cerca_test`). CI mirrors these.
- Dev: `yarn dev` (http://localhost:3000). Build: `yarn build`. Start: `yarn start`
- Env: copy `.env.example` to `.env`. Never commit `.env`; never print secrets.
- Reset demo data: `curl -X POST localhost:3000/api/seed`

## Layout
- `app/` routes (pages); `app/api/[[...path]]/route.js` is a thin entry that dispatches to `lib/server/`
- `lib/server/modules/*` one file per feature, each exporting `routes = [{ method, path, handler }]`; throw `ApiError` for expected failures
- `lib/server/sandbox.js` per-visitor sandboxes: handlers only get a scoped `db`; never use the raw db in a handler (except `public: true` routes)
- `lib/server/chat/` + `modules/chat.js`: simulated-neighbour messaging; urgent = `priority: 'urgent'` + `reason` (see `URGENT_REASONS`)
- `lib/server/ai/` prompt, Anthropic provider, offline fallback (no key = answers from knowledge base)
- `components/cerca/` app components; `components/ui/` shadcn primitives (do not hand-edit)
- `lib/` mongo client, seed data, knowledge base (RAG source for Cerca AI), constants

## Conventions
- Keep the core features and routes stable; refactor structure without changing behavior.
- API: validate input at the boundary; return `{ error }` with a correct status code.
- No hardcoded secrets or provider-specific keys; read from `process.env`.
- Conventional Commits. Ask before commit/push/delete.
- Before finishing: lint + tests + a smoke run of the app against a real database.

## Status
Backend refactored and Emergent removed. Remaining: verify against MongoDB, then deploy (Vercel + Atlas).
