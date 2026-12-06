CREATE TABLE `member_briefing_template` (
	`member_id` int unsigned NOT NULL,
	`value` json NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `member_briefing_template_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
ALTER TABLE `member_briefing_template` ADD CONSTRAINT `member_briefing_template_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;