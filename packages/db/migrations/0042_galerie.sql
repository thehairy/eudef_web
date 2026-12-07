CREATE TABLE `gallery_file` (
	`image_id` int unsigned NOT NULL,
	`variant` enum('large','thumb') NOT NULL,
	`mime` varchar(32) NOT NULL,
	`bytes` int unsigned NOT NULL,
	`data` mediumblob NOT NULL,
	CONSTRAINT `gallery_file_image_id_variant_pk` PRIMARY KEY(`image_id`,`variant`)
);
--> statement-breakpoint
CREATE TABLE `gallery_image` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`uploader_id` int unsigned,
	`title` varchar(128) NOT NULL DEFAULT '',
	`phase` varchar(64) NOT NULL DEFAULT '',
	`width` smallint unsigned NOT NULL,
	`height` smallint unsigned NOT NULL,
	`bytes` int unsigned NOT NULL,
	`status` enum('visible','hidden','deleted') NOT NULL DEFAULT 'visible',
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`deleted_at` datetime(3),
	`deleted_by_id` int unsigned,
	`delete_reason` varchar(16) NOT NULL DEFAULT '',
	`delete_note` varchar(256) NOT NULL DEFAULT '',
	CONSTRAINT `gallery_image_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `gallery_report` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`image_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`reason` varchar(16) NOT NULL,
	`note` varchar(256) NOT NULL DEFAULT '',
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`resolved_at` datetime(3),
	`resolved_by_id` int unsigned,
	`outcome` enum('released','deleted'),
	CONSTRAINT `gallery_report_id` PRIMARY KEY(`id`),
	CONSTRAINT `gallery_report_image_member_uq` UNIQUE(`image_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `gallery_tag` (
	`image_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `gallery_tag_image_id_member_id_pk` PRIMARY KEY(`image_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `gallery_vote` (
	`week` date NOT NULL,
	`member_id` int unsigned NOT NULL,
	`image_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `gallery_vote_week_member_id_pk` PRIMARY KEY(`week`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `deletion_request` ADD `keep_gallery` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `gallery_file` ADD CONSTRAINT `gallery_file_image_id_gallery_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `gallery_image`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_image` ADD CONSTRAINT `gallery_image_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_image` ADD CONSTRAINT `gallery_image_uploader_id_member_id_fk` FOREIGN KEY (`uploader_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_image` ADD CONSTRAINT `gallery_image_deleted_by_id_member_id_fk` FOREIGN KEY (`deleted_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_report` ADD CONSTRAINT `gallery_report_image_id_gallery_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `gallery_image`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_report` ADD CONSTRAINT `gallery_report_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_report` ADD CONSTRAINT `gallery_report_resolved_by_id_member_id_fk` FOREIGN KEY (`resolved_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_tag` ADD CONSTRAINT `gallery_tag_image_id_gallery_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `gallery_image`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_tag` ADD CONSTRAINT `gallery_tag_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_tag` ADD CONSTRAINT `gallery_tag_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_vote` ADD CONSTRAINT `gallery_vote_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_vote` ADD CONSTRAINT `gallery_vote_image_id_gallery_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `gallery_image`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `gallery_image_mission_idx` ON `gallery_image` (`mission_id`);--> statement-breakpoint
CREATE INDEX `gallery_image_uploader_idx` ON `gallery_image` (`uploader_id`);--> statement-breakpoint
CREATE INDEX `gallery_image_status_idx` ON `gallery_image` (`status`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `gallery_image_created_idx` ON `gallery_image` (`created_at`);--> statement-breakpoint
CREATE INDEX `gallery_report_member_idx` ON `gallery_report` (`member_id`);--> statement-breakpoint
CREATE INDEX `gallery_tag_member_idx` ON `gallery_tag` (`member_id`);--> statement-breakpoint
CREATE INDEX `gallery_vote_image_idx` ON `gallery_vote` (`image_id`);--> statement-breakpoint
CREATE INDEX `gallery_vote_member_idx` ON `gallery_vote` (`member_id`);