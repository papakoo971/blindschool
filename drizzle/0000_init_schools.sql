CREATE TYPE "public"."school_import_status" AS ENUM('success', 'failed', 'held');--> statement-breakpoint
CREATE TYPE "public"."school_region" AS ENUM('gumi', 'gimcheon', 'gyeongsan', 'chilgok');--> statement-breakpoint
CREATE TYPE "public"."school_level" AS ENUM('elementary', 'middle', 'high', 'special', 'other');--> statement-breakpoint
CREATE TABLE "school_imports" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "school_imports_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" "school_import_status" NOT NULL,
	"fetched_count" integer DEFAULT 0 NOT NULL,
	"upserted_count" integer DEFAULT 0 NOT NULL,
	"deactivated_count" integer DEFAULT 0 NOT NULL,
	"message" text
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "schools_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"office_code" text NOT NULL,
	"source_school_code" text NOT NULL,
	"name" text NOT NULL,
	"region" "school_region" NOT NULL,
	"level" "school_level" NOT NULL,
	"level_source_name" text NOT NULL,
	"address" text,
	"homepage" text,
	"source" text DEFAULT '나이스 교육정보 개방 포털' NOT NULL,
	"source_updated_on" date,
	"last_imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "schools_source_uq" ON "schools" USING btree ("office_code","source_school_code");--> statement-breakpoint
CREATE INDEX "schools_region_level_idx" ON "schools" USING btree ("region","level");--> statement-breakpoint
CREATE INDEX "schools_name_idx" ON "schools" USING btree ("name");