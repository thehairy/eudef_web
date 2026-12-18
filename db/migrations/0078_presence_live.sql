CREATE TABLE `presence_client` (
	`member_id` int unsigned NOT NULL,
	`client_id` varchar(40) NOT NULL,
	`started_at` datetime(3) NOT NULL,
	`last_seen_at` datetime(3) NOT NULL,
	`last_active_at` datetime(3),
	`path` varchar(160),
	`tab` varchar(160),
	`place_since` datetime(3),
	`typing` boolean NOT NULL DEFAULT false,
	`device` enum('desktop','phone','tablet') NOT NULL DEFAULT 'desktop',
	`browser` varchar(24) NOT NULL DEFAULT '',
	`os` varchar(24) NOT NULL DEFAULT '',
	`viewport` varchar(16) NOT NULL DEFAULT '',
	`app` boolean NOT NULL DEFAULT false,
	`build` varchar(64) NOT NULL DEFAULT '',
	`errors` smallint unsigned NOT NULL DEFAULT 0,
	`nudged_at` datetime(3),
	CONSTRAINT `presence_client_member_id_client_id_pk` PRIMARY KEY(`member_id`,`client_id`)
);
--> statement-breakpoint
CREATE TABLE `presence_sample` (
	`bucket` datetime(3) NOT NULL,
	`online` smallint unsigned NOT NULL DEFAULT 0,
	`present` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `presence_sample_bucket` PRIMARY KEY(`bucket`)
);
--> statement-breakpoint
CREATE TABLE `presence_trail` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`path` varchar(160) NOT NULL,
	`tab` varchar(160),
	`at` datetime(3) NOT NULL,
	CONSTRAINT `presence_trail_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `presence_client` ADD CONSTRAINT `presence_client_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `presence_trail` ADD CONSTRAINT `presence_trail_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `presence_client_seen_idx` ON `presence_client` (`last_seen_at`);--> statement-breakpoint
CREATE INDEX `presence_trail_member_idx` ON `presence_trail` (`member_id`,`at`);--> statement-breakpoint
CREATE INDEX `presence_trail_at_idx` ON `presence_trail` (`at`);