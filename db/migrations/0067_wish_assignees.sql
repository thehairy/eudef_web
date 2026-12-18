CREATE TABLE `portal_wish_assignee` (
	`wish_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `portal_wish_assignee_wish_id_member_id_pk` PRIMARY KEY(`wish_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `portal_wish` DROP FOREIGN KEY `portal_wish_assignee_id_member_id_fk`;
--> statement-breakpoint
ALTER TABLE `portal_wish_assignee` ADD CONSTRAINT `portal_wish_assignee_wish_id_portal_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `portal_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_assignee` ADD CONSTRAINT `portal_wish_assignee_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `portal_wish_assignee_member_idx` ON `portal_wish_assignee` (`member_id`);--> statement-breakpoint
INSERT INTO `portal_wish_assignee` (`wish_id`, `member_id`) SELECT `id`, `assignee_id` FROM `portal_wish` WHERE `assignee_id` IS NOT NULL;--> statement-breakpoint
ALTER TABLE `portal_wish` DROP COLUMN `assignee_id`;