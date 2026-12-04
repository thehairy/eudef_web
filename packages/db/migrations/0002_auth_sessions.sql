CREATE TABLE `discord_account` (
	`discord_id` varchar(32) NOT NULL,
	`name` varchar(128) NOT NULL,
	`username` varchar(64) NOT NULL,
	`on_server` boolean NOT NULL DEFAULT false,
	`has_member_role` boolean NOT NULL DEFAULT false,
	`checked_at` datetime(3) NOT NULL,
	`profile_created_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `discord_account_discord_id` PRIMARY KEY(`discord_id`)
);
--> statement-breakpoint
ALTER TABLE `session` MODIFY COLUMN `member_id` int unsigned;--> statement-breakpoint
ALTER TABLE `session` ADD `discord_id` varchar(32) NOT NULL;--> statement-breakpoint
ALTER TABLE `external_identity` ADD `confirmed_at` datetime(3);--> statement-breakpoint
CREATE INDEX `session_discord_idx` ON `session` (`discord_id`);