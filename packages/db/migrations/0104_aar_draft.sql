CREATE TABLE `aar_draft` (
	`mission_id` int unsigned NOT NULL,
	`data` json NOT NULL,
	`rev` int unsigned NOT NULL DEFAULT 1,
	`updated_by_id` int unsigned,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `aar_draft_mission_id` PRIMARY KEY(`mission_id`)
);
--> statement-breakpoint
ALTER TABLE `aar_draft` ADD CONSTRAINT `aar_draft_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_draft` ADD CONSTRAINT `aar_draft_updated_by_id_member_id_fk` FOREIGN KEY (`updated_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;