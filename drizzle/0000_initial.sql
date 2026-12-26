CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_daily" (
	"day" date NOT NULL,
	"path" text NOT NULL,
	"event" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "analytics_daily_pkey" PRIMARY KEY("day","path","event"),
	CONSTRAINT "analytics_daily_count_check" CHECK ("analytics_daily"."count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "asset" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"filename" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"width" integer,
	"height" integer,
	"alt" text,
	"storage_key" text NOT NULL,
	"preview_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_storage_key_key" UNIQUE("storage_key"),
	CONSTRAINT "asset_bytes_check" CHECK ("asset"."bytes" > 0),
	CONSTRAINT "asset_sha256_check" CHECK ("asset"."sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "content_entry" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"slug" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"draft" jsonb,
	"published" jsonb,
	"version" integer DEFAULT 1 NOT NULL,
	"origin" text DEFAULT 'owner' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "content_entry_kind_slug_key" UNIQUE("kind","slug"),
	CONSTRAINT "content_entry_kind_check" CHECK ("content_entry"."kind" in ('profile', 'availability', 'contact', 'education', 'copy', 'project', 'skill-cluster', 'event')),
	CONSTRAINT "content_entry_origin_check" CHECK ("content_entry"."origin" in ('seed', 'owner')),
	CONSTRAINT "content_entry_text_check" CHECK ("content_entry"."draft" is not null or "content_entry"."published" is not null)
);
--> statement-breakpoint
CREATE TABLE "external_stat" (
	"source" text PRIMARY KEY NOT NULL,
	"data" jsonb,
	"origin" text DEFAULT 'api' NOT NULL,
	"fetched_at" timestamp with time zone,
	"checked_at" timestamp with time zone,
	"etag" text,
	"status" text,
	"message" text,
	CONSTRAINT "external_stat_origin_check" CHECK ("external_stat"."origin" in ('api', 'import'))
);
--> statement-breakpoint
CREATE TABLE "message" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"purpose" text NOT NULL,
	"body" text NOT NULL,
	"status" text DEFAULT 'unread' NOT NULL,
	"delivery" text DEFAULT 'saved' NOT NULL,
	"idempotency_key" text NOT NULL,
	"content_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	CONSTRAINT "message_idempotency_key_key" UNIQUE("idempotency_key"),
	CONSTRAINT "message_status_check" CHECK ("message"."status" in ('unread', 'read', 'archived')),
	CONSTRAINT "message_delivery_check" CHECK ("message"."delivery" in ('saved', 'delivered', 'failed', 'not-configured'))
);
--> statement-breakpoint
CREATE TABLE "rate_limit_bucket" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "asset_sha256_idx" ON "asset" USING btree ("sha256");--> statement-breakpoint
CREATE INDEX "content_entry_kind_position_idx" ON "content_entry" USING btree ("kind","position");--> statement-breakpoint
CREATE INDEX "message_status_created_idx" ON "message" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "message_content_hash_idx" ON "message" USING btree ("content_hash","created_at");--> statement-breakpoint
CREATE INDEX "rate_limit_bucket_reset_idx" ON "rate_limit_bucket" USING btree ("reset_at");