# ADR 0001: Where the business rules live

- **Status:** Accepted
- **Date:** 2026-11-28

## Context

The five business rules are the heart of the brief (25 of 100 points) and reviewers test them
by calling the API directly. Whatever we choose must:

- hold when two agents act on the same request at the same moment;
- refuse with a precise, consistent error (`INVALID_TRANSITION`, `REQUEST_LOCKED`, ...);
- be explainable line by line in the technical round;
- be buildable, with tests, inside a 24-hour window.

## Options considered

Three designs were written up independently, then compared.

| | Approach | Core idea |
|---|---|---|
| **A** | Application-layer policy | One pure TypeScript policy module holds the rules. Every write runs in a transaction that locks the row (`SELECT … FOR UPDATE`), asks the policy, writes, commits. Postgres CHECK constraints and a partial unique index are the backstop. |
| **B** | Database as the rule engine | Triggers plus a `status_transitions` table enforce the lifecycle and the locks; the app translates custom SQLSTATE codes into HTTP errors. |
| **C** | Command / event aggregate | A pure `decide(state, command)` returns events; events are appended to a log and applied to a projection row with optimistic concurrency (`version` column, retry on conflict). |

## Scoring

Weights follow the brief's rubric, plus delivery risk and explainability.

| Criterion (weight) | A | B | C |
|---|---|---|---|
| Rule correctness under concurrency (25%) | 4.5 | 5 | 5 |
| Data model + API rubric fit (20%) | 5 | 4 | 4 |
| 24-hour build risk, 5 = low (20%) | 4 | 2 | 2 |
| Explainable line by line (15%) | 5 | 2 | 2.5 |
| Code quality and testability (10%) | 5 | 3 | 5 |
| Scalability (10%) | 4 | 4 | 4.5 |
| **Weighted total** | **4.58** | **3.45** | **3.78** |

B is the strongest guarantee but splits the logic across plpgsql and TypeScript, has no pure unit
tests, and depends on how Prisma 7's driver adapter surfaces custom error codes. C has the best
audit story but roughly doubles the moving parts (events, versions, retries) for a desk of a few
hundred requests.

## Decision

**Approach A**, hardened with the cheap, high-value parts of B and C:

- From **B**: CHECK constraints for rules 2 and 5, the partial unique index for rule 3, and
  triggers that make notes and status history append-only and forbid hard deletes. These hold for
  every writer, including the seed and `psql`.
- From **C**: a `request_status_changes` history table, written in the same transaction as each
  move, so the detail page can show a timeline.
- **Deferred:** B's trigger-based lifecycle, and C's `version` column with `If-Match` / `412`
  (a candidate for "if you finish early").

## Consequences

- **Single source of truth.** The policy is one framework-free module, unit-tested without a
  database. The same functions compute `allowedActions` in API responses, so the UI never
  re-implements a rule.
- **Concurrency.** The row lock serialises writes to one request; the second of two simultaneous
  approvals sees the new state and gets `409 INVALID_TRANSITION`. Two simultaneous identical creates
  are settled by the unique index (`409 DUPLICATE_LIVE_REQUEST`), which also holds across any number
  of API instances.
- **Accepted gap.** Rules 1 (lifecycle) and 4 (lock once decided) are enforced by the API, not by
  Postgres; a hand-written SQL update could break them. The API is the only writer, and tests
  cover both rules.
- **Known duplication.** The set of "live" statuses appears in the TypeScript policy and in the
  index predicate. A test that tries a duplicate in every status catches drift.
- **Prisma detail.** Prisma 7 can surface a unique violation as `P2002` or as a driver-adapter
  error carrying SQLSTATE `23505`. One helper recognises both, and a test pins the behaviour.
