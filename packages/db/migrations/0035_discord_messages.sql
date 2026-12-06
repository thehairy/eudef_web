ALTER TABLE `discord_mission` ADD `intro_message_id` varchar(32);--> statement-breakpoint
ALTER TABLE `discord_mission` ADD `intro_hash` varchar(64);--> statement-breakpoint
ALTER TABLE `discord_mission` ADD `archive_thread_id` varchar(32);--> statement-breakpoint
UPDATE `discord_mission` SET `intro_hash` = 'legacy' WHERE `channel_id` IS NOT NULL;
