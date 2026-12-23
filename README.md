# Cerca — neighbourhood pet ecosystem (demo)

A city-based pet app demo: a Lost & Found map, community posts and Q&A, daily learning with
streaks and badges, pet services (sitters, rehoming), a marketplace with cart, and **Cerca AI**,
a pet assistant grounded in a curated knowledge base.

**[▶ Live demo → cerca-parsa-6cfc.vercel.app](https://cerca-parsa-6cfc.vercel.app)**

**Stack:** Next.js 15 (App Router, JavaScript) · Tailwind + shadcn/ui · MongoDB · Leaflet + OpenStreetMap · Anthropic SDK (optional)

## Features

| Area | Route | What it does |
|---|---|---|
| Home | `/` | Nearby reports, today's lesson, streak, community highlights |
| Lost & Found | `/map` | Map + list, filters, multi-step report wizard, contact reporter |
| Community | `/community` | Posts (like, save, comment) and Q&A with answers and votes |
| Learn | `/learn` | Lessons, points, daily streak, badges |
| Services | `/services` | Sitter booking, rehoming interest, marketplace with cart |
| Messages | `/messages` | Chat with owners, finders and sitters; urgent "I found a pet" messages are pinned and flagged |
| Cerca AI | `/ai` | Retrieval-grounded assistant with emergency detection and off-topic guard |
| Profile | `/profile` | Owner, pet, progress, saved posts |

Every visitor gets a **private sandbox**: their own copy of the demo data, tied to an HttpOnly cookie and deleted automatically after 6 hours. Nothing one visitor does (posts, votes, cart, reports, resets) is visible to, or can break, anyone else's demo. The demo user is always Mia — there is no auth.

## Quick start

Requirements: Node 20+, Yarn 1, MongoDB.

```bash
yarn install
cp .env.example .env        # defaults work with a local MongoDB
docker compose up -d        # local MongoDB (or use Homebrew/Atlas; set MONGO_URL)
yarn dev                    # http://localhost:3000
```

Reset your own sandbox at any time: `curl -X POST localhost:3000/api/seed` (add `-c jar -b jar` to keep the cookie).

### Environment

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URL` | yes | MongoDB connection string |
| `DB_NAME` | no | Database name (default `cerca_demo`) |
| `NEXT_PUBLIC_BASE_URL` | no | Public base URL |
| `ANTHROPIC_API_KEY` | no | Enables live Cerca AI answers. Without it, Cerca AI answers offline from the knowledge base |
| `ANTHROPIC_MODEL` | no | Override the model (default `claude-haiku-5-5`) |
| `SANDBOX_TTL_HOURS` | no | Sandbox lifetime (default 6) |
| `MAX_SANDBOXES` / `MAX_SANDBOXES_PER_IP` | no | Caps on concurrent sandboxes (defaults 300 / 10); beyond them the API answers 503 |
| `MAX_WRITES_PER_SANDBOX` | no | Change budget per sandbox (default 500); beyond it 429 |
| `CORS_ORIGINS` | no | One extra origin allowed to call `/api` (same-origin only by default) |

## Architecture

```
app/                       pages (App Router) and the API entry point
  api/[[...path]]/route.js   thin catch-all: resolve route -> seed -> handler
components/cerca/          app components; components/ui/ is shadcn (generated)
lib/
  mongo.js                 cached MongoDB connection
  seed-data.js             demo content (versioned; bump SEED_VERSION to reseed)
  knowledge.js             Cerca AI knowledge base + keyword retrieval
  server/
    router.js              pattern router ("posts/:id/like") + error boundary
    http.js                ApiError, JSON helpers, id/clean utilities
    seed.js                idempotent, race-safe per-sandbox seeding
    sandbox.js             visitor cookie, scoped DB, TTL indexes, caps and write budget
    modules/               one file per feature: catalog, reports, community,
                           learning, services, marketplace, ai, chat
    chat/neighbours.js     scripted replies for simulated neighbours
    ai/                    prompt builder + Anthropic provider + offline fallback
tests/                     unit tests + API integration tests
```

Each module exports `routes = [{ method, path, handler }]`. Handlers throw `ApiError(status, message)`
for expected failures; unexpected errors become a generic 500 and are logged server-side.

### Messages

Every visitor lives in a private sandbox, so the people they chat with are **simulated neighbours**:
seeded conversations plus rule-based replies (`lib/server/chat/neighbours.js`). Starting a chat from a
lost-pet report with *I have found this pet* switches on **urgent** priority: the conversation is pinned
to the top, flagged in the list, and the neighbour answers with urgency. The bell in the header shows
unread counts (red when something is urgent). Real person-to-person chat would need accounts, a shared
store, moderation and rate limits; the conversation/message model is already shaped for that.

### Cerca AI

1. Detect emergencies (keyword rules) and retrieve the top knowledge documents.
2. Build a prompt with history, retrieved text and an emergency flag; the system prompt forbids diagnosis/dosing and restricts scope to pets.
3. With `ANTHROPIC_API_KEY`, call Claude; otherwise answer from the best-matching document. Sources are returned with every answer.

## Development

```bash
yarn lint     # ESLint (next/core-web-vitals)
yarn test     # Vitest: unit tests + API integration tests (needs MongoDB; uses DB `cerca_test`)
yarn build    # production build
```

CI (`.github/workflows/ci.yml`) runs lint, tests against a MongoDB service container, and the build on every push and pull request.

## Deployment

The app needs a Node runtime and MongoDB, so GitHub Pages (static only) cannot host it. Use:

1. **Database:** create a free MongoDB Atlas cluster, add a database user, allow access from Vercel (`0.0.0.0/0` for a demo), and copy the connection string.
2. **Hosting:** import the GitHub repo into Vercel (every push to `main` deploys).
3. **Variables:** set `MONGO_URL`, `DB_NAME`, `NEXT_PUBLIC_BASE_URL` (and optionally `ANTHROPIC_API_KEY`) in the Vercel project settings.
4. Add the deployed URL to the repo description on GitHub.

## Notes

- Public-demo safeguards: per-visitor sandboxes with TTL, caps on sandbox count and writes, 600 KB request limit, photo URL allow-list, 30 Cerca AI questions per hour per sandbox.
- Not a production design: there is no authentication. Do not store real data.
