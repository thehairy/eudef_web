CREATE TABLE `feature_flag` (
	`key` varchar(64) NOT NULL,
	`stage` varchar(8) NOT NULL,
	`changed_at` datetime(3) NOT NULL,
	`changed_by_id` int unsigned,
	CONSTRAINT `feature_flag_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `feature_tester` (
	`member_id` int unsigned NOT NULL,
	`added_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`added_by_id` int unsigned,
	CONSTRAINT `feature_tester_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `flag` varchar(64);--> statement-breakpoint
ALTER TABLE `feature_flag` ADD CONSTRAINT `feature_flag_changed_by_id_member_id_fk` FOREIGN KEY (`changed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feature_tester` ADD CONSTRAINT `feature_tester_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `feature_tester` ADD CONSTRAINT `feature_tester_added_by_id_member_id_fk` FOREIGN KEY (`added_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `portal_wish_flag_idx` ON `portal_wish` (`flag`);