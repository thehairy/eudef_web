CREATE TABLE `briefing_attachment` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`title` varchar(128) NOT NULL,
	`mime` varchar(32) NOT NULL,
	`bytes` int unsigned NOT NULL,
	`data` mediumtext NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`uploaded_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `briefing_attachment_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `briefing_attachment` ADD CONSTRAINT `briefing_attachment_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `briefing_attachment` ADD CONSTRAINT `briefing_attachment_uploaded_by_id_member_id_fk` FOREIGN KEY (`uploaded_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `briefing_attachment_mission_idx` ON `briefing_attachment` (`mission_id`);