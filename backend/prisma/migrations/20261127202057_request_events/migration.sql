/*
  Warnings:

  - You are about to drop the `request_status_changes` table. If the table is not empty, all the data it contains will be lost.

*/
-- CreateEnum
CREATE TYPE "request_event_type" AS ENUM ('CREATED', 'DETAILS_CORRECTED', 'STATUS_CHANGED', 'REMOVED');

-- CreateEnum
CREATE TYPE "actor_kind" AS ENUM ('HUMAN', 'AI');

-- DropForeignKey
ALTER TABLE "request_status_changes" DROP CONSTRAINT "request_status_changes_request_id_fkey";

-- DropTable
DROP TABLE "request_status_changes";

-- CreateTable
CREATE TABLE "request_events" (
    "id" SERIAL NOT NULL,
    "request_id" INTEGER NOT NULL,
    "type" "request_event_type" NOT NULL,
    "from_status" "request_status",
    "to_status" "request_status",
    "changes" JSONB,
    "actor_kind" "actor_kind" NOT NULL DEFAULT 'HUMAN',
    "actor_name" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "request_events_request_id_created_at_id_idx" ON "request_events"("request_id", "created_at", "id");

-- AddForeignKey
ALTER TABLE "request_events" ADD CONSTRAINT "request_events_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "return_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===========================================================================
-- Hand-written guards for the event log.
-- ===========================================================================

-- A status change records both ends; other events carry no statuses.
ALTER TABLE "request_events"
  ADD CONSTRAINT "request_events_statuses_match_type"
    CHECK ((type = 'STATUS_CHANGED') = (from_status IS NOT NULL AND to_status IS NOT NULL)),
  ADD CONSTRAINT "request_events_changes_only_for_corrections"
    CHECK ((type = 'DETAILS_CORRECTED') = (changes IS NOT NULL));

-- History is never rewritten (forbid_row_change() comes from the first migration).
CREATE TRIGGER "request_events_append_only"
  BEFORE UPDATE OR DELETE ON "request_events"
  FOR EACH ROW EXECUTE FUNCTION forbid_row_change('Request history is append-only.');
