ALTER TABLE `mission` ADD `announce_note` varchar(1000) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `mission` ADD `reminder_note` varchar(1000) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `discord_mission` ADD `feedback_posted_at` datetime(3);