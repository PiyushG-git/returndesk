-- CreateTable
CREATE TABLE "request_ai_reviews" (
    "id" SERIAL NOT NULL,
    "request_id" INTEGER NOT NULL,
    "model" VARCHAR(120) NOT NULL,
    "recommendation" VARCHAR(20) NOT NULL,
    "result" JSONB NOT NULL,
    "requested_by" VARCHAR(80),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_ai_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "request_ai_reviews_request_id_created_at_id_idx" ON "request_ai_reviews"("request_id", "created_at", "id");

-- AddForeignKey
ALTER TABLE "request_ai_reviews" ADD CONSTRAINT "request_ai_reviews_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "return_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===========================================================================
-- Hand-written guards.
-- ===========================================================================
ALTER TABLE "request_ai_reviews"
  ADD CONSTRAINT "request_ai_reviews_recommendation"
    CHECK (recommendation IN ('APPROVE', 'REJECT', 'NEED_MORE_INFO'));

CREATE TRIGGER "request_ai_reviews_append_only"
  BEFORE UPDATE OR DELETE ON "request_ai_reviews"
  FOR EACH ROW EXECUTE FUNCTION forbid_row_change('AI reviews are kept as an audit record.');
