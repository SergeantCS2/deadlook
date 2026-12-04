CREATE TABLE "player_matches" (
	"account_id" bigint NOT NULL,
	"match_id" bigint NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"hero_id" smallint NOT NULL,
	"outcome" smallint NOT NULL,
	"kills" smallint NOT NULL,
	"deaths" smallint NOT NULL,
	"assists" smallint NOT NULL,
	"net_worth" integer NOT NULL,
	"last_hits" smallint NOT NULL,
	"duration_s" integer NOT NULL,
	"ranked_badge" integer,
	"ranked_delta" smallint,
	CONSTRAINT "player_matches_account_id_match_id_pk" PRIMARY KEY("account_id","match_id")
);
--> statement-breakpoint
CREATE TABLE "players" (
	"account_id" bigint PRIMARY KEY NOT NULL,
	"personaname" text,
	"avatar" text,
	"view_count" integer DEFAULT 0 NOT NULL,
	"tracked" boolean DEFAULT false NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_viewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rank_snapshots" (
	"account_id" bigint NOT NULL,
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"badge" integer NOT NULL,
	"rank" smallint NOT NULL,
	"subrank" smallint NOT NULL,
	CONSTRAINT "rank_snapshots_account_id_captured_at_pk" PRIMARY KEY("account_id","captured_at")
);
--> statement-breakpoint
ALTER TABLE "player_matches" ADD CONSTRAINT "player_matches_account_id_players_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."players"("account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_snapshots" ADD CONSTRAINT "rank_snapshots_account_id_players_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."players"("account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_matches_time_idx" ON "player_matches" USING btree ("account_id","start_time");--> statement-breakpoint
CREATE INDEX "players_eviction_idx" ON "players" USING btree ("tracked","last_viewed_at");