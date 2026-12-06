CREATE TABLE `landing_image` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mime` varchar(32) NOT NULL,
	`bytes` int unsigned NOT NULL,
	`data` mediumtext NOT NULL,
	`uploaded_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `landing_image_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `landing_version` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`content` json NOT NULL,
	`note` varchar(200) NOT NULL DEFAULT '',
	`published_by_id` int unsigned,
	`published_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `landing_version_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `landing_image` ADD CONSTRAINT `landing_image_uploaded_by_id_member_id_fk` FOREIGN KEY (`uploaded_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `landing_version` ADD CONSTRAINT `landing_version_published_by_id_member_id_fk` FOREIGN KEY (`published_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;