# ReturnDesk: project memory

Living memory for this repo, loaded automatically by Claude Code. Read it first.
Update **Decisions** and **Progress** whenever something changes. Keep it short and true.

## What this is

Take-home for Frido's Software Developer Intern role (24 h). The brief is
`../ReturnDesk_Assignment_2.pdf`, deliberately kept **outside** the repo.
Support agents raise return requests against orders and work them through
review, decision (refund / replacement / store credit) and close-out, leaving notes.

Scoring: business rules 25 · data model 20 · API 20 · frontend 20 · code quality 10 · submission 5.
Instant fail: data not in Postgres · README that can't be followed · README claiming
unbuilt features · copied code the candidate can't explain.

## Non-negotiables from the brief

- Next.js App Router + React, Node.js backend, PostgreSQL, Tailwind. TypeScript.
- No CRUD/admin/ticketing template repos. No auto-generated BaaS CRUD: Supabase is
  **only a Postgres host** (via Prisma). Never use supabase-js / PostgREST for data.
- Every business rule enforced **on the server**; reviewers call the API directly.
- Search, filters, sort and paging all happen in SQL, together.
- Seed: at least 30 *visible* requests covering every status and every reason, notes on some,
  runnable on an empty database.
- Refusals: honest HTTP status + consistent JSON body. Never 200-with-error, never HTML,
  never 500 for something anticipated.
- Commit as you go; deployed URL + public GitHub repo; README honest about what is done.

## Repo layout and architecture

```
returndesk/
  backend/    Express 5 + TypeScript (ESM, TS 7) + Prisma + Postgres (Supabase). MVC.
  frontend/   Next.js 16 App Router + React 19 + Tailwind 4. Feature-based.
  CLAUDE.md   this file
```

### Backend (MVC): `backend/src/`

| Folder | Responsibility | Must not |
|---|---|---|
| `routes/` | Wire URL + method to a controller | contain logic |
| `controllers/` | Parse + validate HTTP input (zod), call one service, render a view | touch Prisma |
| `services/` | Business rules + transaction boundaries (the only home of rules) | know about req/res |
| `models/` | Data access with Prisma, one file per table/aggregate | make business decisions |
| `views/` | JSON presenters: DB row to API DTO (incl. `allowedActions`) | query the DB |
| `domain/` | Pure TS: enums, status policy, labels | import Express or Prisma |
| `errors/` | `AppError` + the one code-to-HTTP-status catalogue (`app-error.ts`) | |
| `middlewares/` | error handler, not-found, request guards | |
| `config/` | env parsing (zod), Prisma client | |

### Frontend (feature-based): `frontend/src/`

- `app/`: routes only; pages compose features.
- `features/<feature>/{api,components,hooks,types}`: e.g. `requests/`, `notes/`.
  Features don't import from each other; compose them in `app/`.
- `components/ui/`: shared, domain-agnostic primitives. `lib/`: API client, utils.
- The UI renders the server's `allowedActions`; it never re-implements business rules.
- Next.js 16 differs from older versions: read `frontend/node_modules/next/dist/docs/`
  before writing Next code (see `frontend/AGENTS.md`).

## Business rules (server-enforced)

| Status | Can move to | Edit details | Remove | Add note | Live (rule 3) |
|---|---|---|---|---|---|
| OPEN | IN_REVIEW | yes | yes | yes | yes |
| IN_REVIEW | APPROVED*, REJECTED | yes | no | yes | yes |
| APPROVED | COMPLETED | no | no | yes | yes |
| REJECTED | (final) | no | yes | yes | no |
| COMPLETED | (final) | no | no | yes | no |

\* APPROVED needs a resolution: REFUND with amount > 0, or REPLACEMENT / STORE_CREDIT with no amount.
Open to Rejected is illegal; so is any same-status move.

Assumptions we chose for gaps in the brief (repeat them in the README):
- Removed (soft-deleted) requests are not live, and are 404 everywhere (GET, edit, transition, notes, second DELETE).
- Uniqueness key for rule 3 is (order number, item SKU), normalised with trim + uppercase.
- Customer details are snapshotted on the request (a shared customers table would let edits leak into locked requests).
- Resolution is chosen at approval and fixed afterwards. A refund amount sent with a non-refund resolution is refused (422), not dropped.
- "Locked" covers every request field: customer, order, item, quantity, reason.
- No login; the public demo is open. Email required, phone optional.

## API conventions

- Success: `{ "data": ... }`, lists add `"meta": { page, pageSize, total, totalPages }`.
- Error: `{ "error": { "code", "message", "details"? } }`; codes live in `backend/src/errors/app-error.ts`.
- 400 malformed · 404 missing/removed · 409 conflicts with current state · 422 field validation · 500 bugs only.
- Status changes go through `POST /api/requests/:ref/transitions`, never through PATCH.
  Request schemas are strict: unknown fields (e.g. `status`, `reference`) are rejected.

## Working agreements

- **Commit after every logical step** (the user tracks progress through git history).
  Conventional messages (`feat(backend): ...`, `chore: ...`). Author is `PiyushG-git` only:
  **no `Co-Authored-By` or any Claude attribution lines** in commit messages (user's explicit rule).
- Never commit `.env`; keep every variable in the app's `.env.example`.
- The README only claims what works. Update it when a feature lands.
- The user must be able to explain every line in the technical round: prefer plain, readable code.
- Redis, LangChain and LLMs are **not used in the core**: no requirement needs them. An AI helper is an optional
  last step (see Decisions); it may only call the services, never decide what is legal.

## Decisions log

| Date | Decision | Why | Rejected |
|---|---|---|---|
| 2026-11-28 | Separate `backend/` (Express) and `frontend/` (Next.js) apps | User's choice; clean split, MVC backend | Next.js route handlers in one app |
| 2026-11-28 | Supabase as Postgres host only, accessed through Prisma | Brief bans BaaS auto-CRUD | supabase-js / PostgREST |
| 2026-11-28 | One error catalogue mapping code to HTTP status | Consistent, auditable status codes | Status codes scattered in controllers |
| 2026-11-28 | No Redis / LangChain / LLM in the core | No requirement needs them; the AI helper below is optional | Adding them for show |
| 2026-11-28 | Rules live in a pure TS policy; each write locks the row (`SELECT … FOR UPDATE`) in a Prisma transaction; DB CHECKs, partial unique index and append-only triggers as backstop; status history table | Judged best of 3 designs (A 4.58 vs C 3.78 vs B 3.45): safe, explainable, low risk. See `docs/adr/0001-where-business-rules-live.md` | B: lifecycle in triggers. C: event log + version/retry |
| 2026-11-28 | Prisma pinned to 7.10.1 (CLI + client + adapter) | The CLI's npm `latest` tag is an 8.0 RC; versions must match | Prisma 8 RC |
| 2026-11-28 | Local dev DB: Postgres 17 in Docker on port 5433 | Matches Supabase's major version; 5432 is taken by a native Postgres | Native Postgres 18 |
| 2026-11-28 | Cross-checked with the user's PDF "ReturnDesk AI Agent: Two Architectures": its shared foundation is our Approach A | 5 approaches judged: A 4.65, C 3.70, B 3.40, PDF-2 3.33, PDF-1 2.35 | |
| proposed | Optional AI helper, only after core + UI + deploy + README: PDF Approach 2 (one LLM call to read the message, then code: load, rule precheck, human confirm, service call, templated reply) | Predictable, 1 model call per turn, testable without a model, replies can't invent results | PDF Approach 1 (ReAct tool loop): 1-8 calls, unpredictable, hard to test |

## Progress

- [x] Brief analysed
- [x] Next.js scaffold moved to `frontend/`
- [x] Backend skeleton: health route, JSON errors, env validation
- [x] GitHub remote github.com/PiyushG-git/returndesk (repo-local credential helper pins pushes to PiyushG-git)
- [x] Core-logic approach judged and chosen (ADR 0001)
- [x] Prisma schema + migration with constraints, verified with direct SQL attacks; local Postgres in Docker
- [x] Supabase connected (password URL-encoded), migrations deployed, seed loaded (38 visible / 2 removed)
- [x] Borrowed from the 5-way comparison: `request_events` with actor, seed through the service, race tests
- [x] Seed script (`npm run db:setup` = migrate deploy + seed)
- [x] API: list/search, create, get, correct, transition, remove, notes, meta; 57 integration tests passing
- [x] Frontend: list, detail, create/edit, actions, notes, history, all states (build + lint clean)
- [ ] Click-through in a real browser incl. 375px (not done by Claude: no browser tool)
- [x] Deploy: frontend on Vercel, API on Render, Supabase Postgres + Storage; README complete (8 hours)
- [x] Extras (user-requested): evidence photos + EXIF signals (local/Supabase storage), decision reason + customer
      tracking link + feedback, advisory AI review and AI helper via Groq qwen/qwen3.8-27b (fake model in tests). 92 tests.
- [x] Production config: Supabase Storage bucket return-photos + service key, Groq key/model, on Render
- [x] Live AI check with Groq
- [ ] Optional: re-seed Supabase (ask first: it wipes demo data)
- [x] "Time spent" in README: 8 hours

## Commands

```bash
# backend
cd backend && cp .env.example .env && npm install   # postinstall generates the Prisma client
npm run db:up       # local Postgres 17 in Docker (port 5433)
npm run db:migrate  # apply migrations (prisma migrate dev)
npm run dev         # http://localhost:4000/api/health
npm run typecheck && npm run build
# frontend
cd frontend && npm install && npm run dev   # http://localhost:3000
```

## Gotchas

- Postgres CHECK constraints pass when the expression is NULL: write rules with `CASE` / `IS NOT NULL`.
- `pg` returns `bigint`, `numeric` and `count(*)` as strings.
- Order by a unique tiebreaker (`id`) after any sort column, or pages repeat or skip rows.
- Escape `%` and `_` in search terms; whitelist sort columns.
- create-next-app's `.gitignore` ignores `.env*`; `!.env.example` re-includes the template.
- Prisma 7: no `directUrl` in config; CLI uses `datasource.url` (= DIRECT_URL), the app uses the pg adapter with DATABASE_URL.
  `migrate dev/reset` no longer run the seed: run `prisma db seed` explicitly.
- Prisma 7 may surface a unique violation as P2002 *or* a DriverAdapterError with SQLSTATE 23505: handle both.
- Reference numbers can have gaps after failed inserts (sequences are not transactional). Expected.
- `prisma init` drops AI skill folders (`.agents/`, `.claude/`, `.windsurf/`) into backend/; they are gitignored.
