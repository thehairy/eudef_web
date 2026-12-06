CREATE TABLE `portal_wish` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned,
	`kind` enum('wish','bug','feedback') NOT NULL,
	`title` varchar(160) NOT NULL,
	`body` text NOT NULL,
	`page` varchar(255),
	`status` enum('new','planned','done','declined') NOT NULL DEFAULT 'new',
	`reply` text,
	`note` text,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`status_changed_at` datetime(3),
	`status_changed_by_id` int unsigned,
	CONSTRAINT `portal_wish_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `portal_wish` ADD CONSTRAINT `portal_wish_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD CONSTRAINT `portal_wish_status_changed_by_id_member_id_fk` FOREIGN KEY (`status_changed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `portal_wish_status_idx` ON `portal_wish` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `portal_wish_member_idx` ON `portal_wish` (`member_id`);