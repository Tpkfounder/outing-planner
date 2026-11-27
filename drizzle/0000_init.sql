CREATE TABLE `conditions_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`payload_json` text NOT NULL,
	`fetched_at` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`user_id` integer,
	`props_json` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `food_stops` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`near_location_ids` text DEFAULT '[]' NOT NULL,
	`kind` text NOT NULL,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `hike_details` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`location_id` integer NOT NULL,
	`route_name` text NOT NULL,
	`distance_mi` real NOT NULL,
	`elevation_gain_ft` integer NOT NULL,
	`route_type` text NOT NULL,
	`difficulty` text NOT NULL,
	`exposure` text NOT NULL,
	`summit_elevation_ft` integer,
	`seasonal_notes` text,
	`geojson_track` text,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `locations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`state` text NOT NULL,
	`region` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`elevation_base_ft` integer,
	`elevation_summit_ft` integer,
	`managing_agency` text,
	`official_map_url` text,
	`website_url` text,
	`parking_notes` text,
	`pass_or_permit_notes` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`verified` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `locations_slug_unique` ON `locations` (`slug`);--> statement-breakpoint
CREATE TABLE `plan_score_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plan_id` integer NOT NULL,
	`scored_at` text NOT NULL,
	`score` integer NOT NULL,
	`backup_score` integer,
	`factors_json` text NOT NULL,
	`change_note` text,
	FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `plans` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`trip_request_id` integer,
	`trip_date` text NOT NULL,
	`activity` text NOT NULL,
	`primary_location_id` integer NOT NULL,
	`backup_location_id` integer,
	`backup_type` text,
	`current_score` integer,
	`status` text DEFAULT 'draft' NOT NULL,
	`timing_json` text,
	`gear_json` text,
	`summary_text` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trip_request_id`) REFERENCES `trip_requests`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`primary_location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`backup_location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `ski_details` (
	`location_id` integer PRIMARY KEY NOT NULL,
	`vertical_ft` integer,
	`trail_count` integer,
	`lift_count` integer,
	`snowmaking_pct` integer,
	`typical_open_hour` integer,
	`typical_close_hour` integer,
	`pass_affiliations` text DEFAULT '[]' NOT NULL,
	`terrain_mix` text,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `trip_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`raw_text` text NOT NULL,
	`parsed_json` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`home_label` text NOT NULL,
	`home_lat` real NOT NULL,
	`home_lon` real NOT NULL,
	`max_drive_minutes_default` integer DEFAULT 150 NOT NULL,
	`units` text DEFAULT 'imperial' NOT NULL,
	`passes` text DEFAULT '[]' NOT NULL,
	`plan_tier` text DEFAULT 'free' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
