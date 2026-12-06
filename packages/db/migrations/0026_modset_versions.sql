CREATE TABLE `modset_version` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`version` varchar(32) NOT NULL,
	`content` json NOT NULL,
	`saved_on` date,
	`saved_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `modset_version_id` PRIMARY KEY(`id`),
	CONSTRAINT `modset_version_version_uq` UNIQUE(`version`)
);
--> statement-breakpoint
ALTER TABLE `modset_option` ADD `warning` varchar(1000) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `modset_option` ADD `default_on` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `mission` ADD `modset_version` varchar(32) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `modset_version` ADD CONSTRAINT `modset_version_saved_by_id_member_id_fk` FOREIGN KEY (`saved_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;