-- The app connects as wisely_app: it may read and write rows, but not change the schema.
GRANT USAGE ON SCHEMA public TO wisely_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "budget", "items" TO wisely_app;
