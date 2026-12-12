CREATE TABLE `mission_draft_attachment` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`draft_id` int unsigned NOT NULL,
	`title` varchar(128) NOT NULL,
	`upload_id` int unsigned NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `mission_draft_attachment_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `mission_draft_attachment` ADD CONSTRAINT `mission_draft_attachment_draft_id_mission_draft_id_fk` FOREIGN KEY (`draft_id`) REFERENCES `mission_draft`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_draft_attachment` ADD CONSTRAINT `mission_draft_attachment_upload_id_upload_id_fk` FOREIGN KEY (`upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `mission_draft_attachment_draft_idx` ON `mission_draft_attachment` (`draft_id`);