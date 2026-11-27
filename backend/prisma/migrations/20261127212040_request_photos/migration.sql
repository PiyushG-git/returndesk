-- CreateEnum
CREATE TYPE "photo_source" AS ENUM ('AGENT', 'CUSTOMER');

-- CreateTable
CREATE TABLE "request_photos" (
    "id" SERIAL NOT NULL,
    "request_id" INTEGER NOT NULL,
    "storage_key" VARCHAR(300) NOT NULL,
    "content_type" VARCHAR(40) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "original_name" VARCHAR(200),
    "source" "photo_source" NOT NULL DEFAULT 'AGENT',
    "uploaded_by" VARCHAR(80),
    "metadata" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "request_photos_storage_key_key" ON "request_photos"("storage_key");

-- CreateIndex
CREATE INDEX "request_photos_request_id_created_at_id_idx" ON "request_photos"("request_id", "created_at", "id");

-- AddForeignKey
ALTER TABLE "request_photos" ADD CONSTRAINT "request_photos_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "return_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===========================================================================
-- Hand-written guards for photos.
-- ===========================================================================
ALTER TABLE "request_photos"
  ADD CONSTRAINT "request_photos_allowed_type"
    CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  ADD CONSTRAINT "request_photos_size_limit"
    CHECK (size_bytes > 0 AND size_bytes <= 5242880);

CREATE TRIGGER "request_photos_append_only"
  BEFORE UPDATE OR DELETE ON "request_photos"
  FOR EACH ROW EXECUTE FUNCTION forbid_row_change('Photos are evidence and cannot be changed or deleted.');
