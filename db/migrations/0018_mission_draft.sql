CREATE TABLE `mission_draft` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`title` varchar(255) NOT NULL DEFAULT '',
	`day` varchar(10) NOT NULL DEFAULT '',
	`type` enum('main_event','off_duty','drill','training') NOT NULL,
	`data` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `mission_draft_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `mission_draft` ADD CONSTRAINT `mission_draft_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `mission_draft_member_idx` ON `mission_draft` (`member_id`);