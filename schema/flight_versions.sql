CREATE TABLE `flight_versions` (
	`version` integer PRIMARY KEY NOT NULL,
	`stamp` text NOT NULL,
	`action` text NOT NULL,
	`changes` text NOT NULL
);
