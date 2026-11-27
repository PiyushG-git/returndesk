# ReturnDesk

A returns desk for a small online store. Support agents raise return requests against
orders and work them through review, a decision (refund, replacement or store credit) and
close-out, leaving notes along the way.

> **Status: in progress.** This README is updated as features land. Anything not listed
> under "What works" is not built yet.

## Repository layout

| Folder | What it is |
|---|---|
| `backend/` | REST API: Node.js, Express 5, TypeScript, Prisma, PostgreSQL (hosted on Supabase) |
| `frontend/` | Web app: Next.js 16 (App Router), React 19, Tailwind CSS 4 |

## What works so far

- Backend skeleton: `GET /api/health`, plus JSON error responses for unknown routes
  (404) and malformed JSON bodies (400).

## Running locally

Requirements: Node.js 22.9 or newer.

```bash
# API: http://localhost:4000/api/health
cd backend
cp .env.example .env
npm install
npm run dev
```

```bash
# Web app: http://localhost:3000
cd frontend
npm install
npm run dev
```
