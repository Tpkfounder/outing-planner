CREATE TABLE `ride_details` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`location_id` integer NOT NULL,
	`route_name` text NOT NULL,
	`distance_mi` real NOT NULL,
	`elevation_gain_ft` integer NOT NULL,
	`route_type` text NOT NULL,
	`difficulty` text NOT NULL,
	`surface` text NOT NULL,
	`traffic` text NOT NULL,
	`outbound_heading_deg` integer NOT NULL,
	`max_elevation_ft` integer,
	`seasonal_notes` text,
	`geojson_track` text,
	FOREIGN KEY (`location_id`) REFERENCES `locations`(`id`) ON UPDATE no action ON DELETE cascade
);
