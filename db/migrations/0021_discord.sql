CREATE TABLE `discord_mission` (
	`mission_id` int unsigned NOT NULL,
	`channel_id` varchar(32),
	`created_at` datetime(3),
	`signup_posted_at` datetime(3),
	`up1_posted_at` datetime(3),
	`up2_posted_at` datetime(3),
	`server_open_at` datetime(3),
	`archived_at` datetime(3),
	CONSTRAINT `discord_mission_mission_id` PRIMARY KEY(`mission_id`)
);
--> statement-breakpoint
CREATE TABLE `discord_role_state` (
	`discord_id` varchar(32) NOT NULL,
	`roles` json NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `discord_role_state_discord_id` PRIMARY KEY(`discord_id`)
);
--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `discord_posted_at` datetime(3);--> statement-breakpoint
ALTER TABLE `discord_mission` ADD CONSTRAINT `discord_mission_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;