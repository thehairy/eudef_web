CREATE TABLE `changelog_image` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(48) NOT NULL,
	`mime` varchar(32) NOT NULL,
	`bytes` int unsigned NOT NULL,
	`data` mediumtext NOT NULL,
	`uploaded_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `changelog_image_id` PRIMARY KEY(`id`),
	CONSTRAINT `changelog_image_key_uq` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `changelog_pr` (
	`number` int unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`author` varchar(64) NOT NULL,
	`url` varchar(255) NOT NULL,
	`merged_at` datetime(3) NOT NULL,
	`suggestion` varchar(2000) NOT NULL,
	`type` enum('new','improved','fixed','removed') NOT NULL,
	`area` varchar(40) NOT NULL,
	`visibility` enum('all','admin','superuser') NOT NULL,
	`from_section` boolean NOT NULL DEFAULT false,
	`status` enum('open','taken','internal') NOT NULL DEFAULT 'open',
	`entry_id` int unsigned,
	`decided_by_id` int unsigned,
	`decided_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `changelog_pr_number` PRIMARY KEY(`number`)
);
--> statement-breakpoint
CREATE TABLE `changelog_seen` (
	`member_id` int unsigned NOT NULL,
	`seen_at` datetime(3) NOT NULL,
	CONSTRAINT `changelog_seen_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
CREATE TABLE `github_pull_info` (
	`number` int unsigned NOT NULL,
	`additions` int unsigned NOT NULL,
	`deletions` int unsigned NOT NULL,
	`changed_files` int unsigned NOT NULL,
	`migrations` json NOT NULL,
	`fetched_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `github_pull_info_number` PRIMARY KEY(`number`)
);
--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `edition` varchar(20);--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `summary` varchar(300) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `cover_image` varchar(48);--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `status` enum('draft','scheduled','waiting_live','published') DEFAULT 'published' NOT NULL;--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `publish_mode` enum('now','scheduled','live');--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `publish_at` datetime(3);--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `channels` json;--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `published_at` datetime(3);--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `created_by_id` int unsigned;--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD `updated_at` datetime(3) DEFAULT (CURRENT_TIMESTAMP(3)) NOT NULL;--> statement-breakpoint
ALTER TABLE `changelog_image` ADD CONSTRAINT `changelog_image_uploaded_by_id_member_id_fk` FOREIGN KEY (`uploaded_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `changelog_pr` ADD CONSTRAINT `changelog_pr_entry_id_changelog_entry_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `changelog_entry`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `changelog_pr` ADD CONSTRAINT `changelog_pr_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `changelog_seen` ADD CONSTRAINT `changelog_seen_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `changelog_pr_status_idx` ON `changelog_pr` (`status`,`merged_at`);--> statement-breakpoint
ALTER TABLE `changelog_entry` ADD CONSTRAINT `changelog_entry_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `changelog_entry_status_idx` ON `changelog_entry` (`status`,`published_at`);--> statement-breakpoint
UPDATE `changelog_entry` SET `published_at` = `created_at`, `publish_mode` = 'now' WHERE `published_at` IS NULL;
