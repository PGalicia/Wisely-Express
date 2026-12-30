CREATE TABLE "budget" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"amount" bigint NOT NULL,
	"percent" smallint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_single_row" CHECK ("budget"."id" = 1),
	CONSTRAINT "budget_amount_nonnegative" CHECK ("budget"."amount" >= 0),
	CONSTRAINT "budget_percent_range" CHECK ("budget"."percent" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" text PRIMARY KEY NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"price" bigint NOT NULL,
	"link" text,
	"description" text,
	"priority" smallint NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "items_price_positive" CHECK ("items"."price" > 0),
	CONSTRAINT "items_priority_range" CHECK ("items"."priority" between 1 and 5)
);
