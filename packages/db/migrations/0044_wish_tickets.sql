CREATE TABLE `portal_wish_entry` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`wish_id` int unsigned NOT NULL,
	`author_id` int unsigned,
	`type` enum('comment','event') NOT NULL,
	`internal` boolean NOT NULL DEFAULT false,
	`body` text NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `portal_wish_entry_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE TABLE `portal_wish_file` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`wish_id` int unsigned,
	`uploader_id` int unsigned,
	`name` varchar(160) NOT NULL,
	`mime` varchar(64) NOT NULL,
	`bytes` int unsigned NOT NULL,
	`internal` boolean NOT NULL DEFAULT false,
	`staged` boolean NOT NULL DEFAULT false,
	`data` mediumblob NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `portal_wish_file_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE TABLE `portal_wish_pull` (
	`wish_id` int unsigned NOT NULL,
	`number` int unsigned NOT NULL,
	CONSTRAINT `portal_wish_pull_wish_id_number_pk` PRIMARY KEY(`wish_id`,`number`)
);--> statement-breakpoint
ALTER TABLE `portal_wish` MODIFY COLUMN `status` enum('new','planned','progress','done','declined') NOT NULL DEFAULT 'new';--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `seq` int unsigned NOT NULL;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `former_key` varchar(16);--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `priority` enum('low','mid','high','crit') DEFAULT 'mid' NOT NULL;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `assignee_id` int unsigned;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `auto_done` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `member_replied` boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Bestehende Einträge: Nummern je Art in Einreichungs-Reihenfolge
UPDATE `portal_wish` w JOIN (SELECT `id`, ROW_NUMBER() OVER (PARTITION BY `kind` ORDER BY `created_at`, `id`) AS `rn` FROM `portal_wish`) r ON r.`id` = w.`id` SET w.`seq` = r.`rn`;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD CONSTRAINT `portal_wish_kind_seq_uq` UNIQUE(`kind`,`seq`);--> statement-breakpoint
ALTER TABLE `portal_wish_entry` ADD CONSTRAINT `portal_wish_entry_wish_id_portal_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `portal_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_entry` ADD CONSTRAINT `portal_wish_entry_author_id_member_id_fk` FOREIGN KEY (`author_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_file` ADD CONSTRAINT `portal_wish_file_wish_id_portal_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `portal_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_file` ADD CONSTRAINT `portal_wish_file_uploader_id_member_id_fk` FOREIGN KEY (`uploader_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_pull` ADD CONSTRAINT `portal_wish_pull_wish_id_portal_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `portal_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `portal_wish_entry_wish_idx` ON `portal_wish_entry` (`wish_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `portal_wish_file_wish_idx` ON `portal_wish_file` (`wish_id`);--> statement-breakpoint
CREATE INDEX `portal_wish_file_staged_idx` ON `portal_wish_file` (`staged`,`created_at`);--> statement-breakpoint
ALTER TABLE `portal_wish` ADD CONSTRAINT `portal_wish_assignee_id_member_id_fk` FOREIGN KEY (`assignee_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Bisherige Antwort und interne Notiz werden zu Einträgen im Verlauf
INSERT INTO `portal_wish_entry` (`wish_id`, `author_id`, `type`, `internal`, `body`, `created_at`) SELECT `id`, `status_changed_by_id`, 'comment', false, `reply`, COALESCE(`status_changed_at`, `created_at`) FROM `portal_wish` WHERE `reply` IS NOT NULL AND `reply` <> '';--> statement-breakpoint
INSERT INTO `portal_wish_entry` (`wish_id`, `author_id`, `type`, `internal`, `body`, `created_at`) SELECT `id`, `status_changed_by_id`, 'comment', true, `note`, COALESCE(`status_changed_at`, `created_at`) FROM `portal_wish` WHERE `note` IS NOT NULL AND `note` <> '';--> statement-breakpoint
ALTER TABLE `portal_wish` DROP COLUMN `reply`;--> statement-breakpoint
ALTER TABLE `portal_wish` DROP COLUMN `note`;
