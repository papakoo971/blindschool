ALTER TABLE "teacher_verification_requests" ADD COLUMN "screening" jsonb;--> statement-breakpoint
ALTER TABLE "teacher_verification_requests" ADD COLUMN "confirmation_hash" text;--> statement-breakpoint
CREATE INDEX "tvr_confirmation_hash_idx" ON "teacher_verification_requests" USING btree ("confirmation_hash");--> statement-breakpoint
CREATE INDEX "tvr_file_sha_idx" ON "teacher_verification_requests" USING btree ("file_sha256");