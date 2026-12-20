CREATE TABLE `dev_view_as` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`viewer_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`started_at` datetime(3) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`ended_at` datetime(3),
	`end_reason` enum('beendet','abgelaufen','ungueltig','ersetzt'),
	CONSTRAINT `dev_view_as_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `session` ADD `view_as_id` int unsigned;--> statement-breakpoint
ALTER TABLE `dev_view_as` ADD CONSTRAINT `dev_view_as_viewer_id_member_id_fk` FOREIGN KEY (`viewer_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `dev_view_as` ADD CONSTRAINT `dev_view_as_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `dev_view_as_started_idx` ON `dev_view_as` (`started_at`);--> statement-breakpoint
CREATE INDEX `dev_view_as_open_idx` ON `dev_view_as` (`ended_at`,`expires_at`);--> statement-breakpoint
ALTER TABLE `session` ADD CONSTRAINT `session_view_as_id_dev_view_as_id_fk` FOREIGN KEY (`view_as_id`) REFERENCES `dev_view_as`(`id`) ON DELETE set null ON UPDATE no action;