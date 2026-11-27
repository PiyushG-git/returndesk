-- AlterTable
ALTER TABLE "return_requests" ADD COLUMN     "decision_reason" VARCHAR(1000),
ADD COLUMN     "tracking_token" VARCHAR(64) NOT NULL DEFAULT replace((gen_random_uuid())::text, '-'::text, ''::text);

-- CreateTable
CREATE TABLE "request_feedback" (
    "id" SERIAL NOT NULL,
    "request_id" INTEGER NOT NULL,
    "rating" SMALLINT NOT NULL,
    "comment" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "request_feedback_request_id_key" ON "request_feedback"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "return_requests_tracking_token_key" ON "return_requests"("tracking_token");

-- AddForeignKey
ALTER TABLE "request_feedback" ADD CONSTRAINT "request_feedback_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "return_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===========================================================================
-- Hand-written guards.
-- ===========================================================================

-- A decision reason belongs to decided requests only.
ALTER TABLE "return_requests"
  ADD CONSTRAINT "return_requests_reason_only_when_decided"
    CHECK (decision_reason IS NULL OR status IN ('APPROVED', 'REJECTED', 'COMPLETED')),
  ADD CONSTRAINT "return_requests_tracking_token_format"
    CHECK (tracking_token ~ '^[0-9a-f]{32}$');

ALTER TABLE "request_feedback"
  ADD CONSTRAINT "request_feedback_rating_range" CHECK (rating BETWEEN 1 AND 5);

CREATE TRIGGER "request_feedback_append_only"
  BEFORE UPDATE OR DELETE ON "request_feedback"
  FOR EACH ROW EXECUTE FUNCTION forbid_row_change('Feedback cannot be changed once given.');
