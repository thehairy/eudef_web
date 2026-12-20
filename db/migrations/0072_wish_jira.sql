CREATE TABLE `portal_epic` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`seq` int unsigned NOT NULL,
	`title` varchar(120) NOT NULL,
	`color` varchar(7) NOT NULL,
	`body` text,
	`closed_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `portal_epic_id` PRIMARY KEY(`id`),
	CONSTRAINT `portal_epic_seq_uq` UNIQUE(`seq`)
);
--> statement-breakpoint
CREATE TABLE `portal_release` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`note` varchar(200),
	`state` enum('next','planned','live') NOT NULL,
	`planned_for` date,
	`live_at` datetime(3),
	`sha` varchar(40),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `portal_release_id` PRIMARY KEY(`id`),
	CONSTRAINT `portal_release_sha_uq` UNIQUE(`sha`)
);
--> statement-breakpoint
CREATE TABLE `portal_wish_link` (
	`from_id` int unsigned NOT NULL,
	`to_id` int unsigned NOT NULL,
	`type` enum('blocks','relates','duplicates') NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `portal_wish_link_from_id_to_id_pk` PRIMARY KEY(`from_id`,`to_id`)
);
--> statement-breakpoint
CREATE TABLE `portal_wish_watcher` (
	`wish_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	CONSTRAINT `portal_wish_watcher_wish_id_member_id_pk` PRIMARY KEY(`wish_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `stage` varchar(32);--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `component` varchar(32);--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `labels` json;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `fields` json;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `checklist` json;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `epic_id` int unsigned;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `release_id` int unsigned;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `due_on` date;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `due_notified_at` datetime(3);--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `points` smallint unsigned;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `backlog_rank` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD `reminder_step` smallint unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `portal_wish_link` ADD CONSTRAINT `portal_wish_link_from_id_portal_wish_id_fk` FOREIGN KEY (`from_id`) REFERENCES `portal_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_link` ADD CONSTRAINT `portal_wish_link_to_id_portal_wish_id_fk` FOREIGN KEY (`to_id`) REFERENCES `portal_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_watcher` ADD CONSTRAINT `portal_wish_watcher_wish_id_portal_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `portal_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_watcher` ADD CONSTRAINT `portal_wish_watcher_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `portal_release_state_idx` ON `portal_release` (`state`,`live_at`);--> statement-breakpoint
CREATE INDEX `portal_wish_link_to_idx` ON `portal_wish_link` (`to_id`);--> statement-breakpoint
CREATE INDEX `portal_wish_watcher_member_idx` ON `portal_wish_watcher` (`member_id`);--> statement-breakpoint
ALTER TABLE `portal_wish` ADD CONSTRAINT `portal_wish_epic_id_portal_epic_id_fk` FOREIGN KEY (`epic_id`) REFERENCES `portal_epic`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish` ADD CONSTRAINT `portal_wish_release_id_portal_release_id_fk` FOREIGN KEY (`release_id`) REFERENCES `portal_release`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `portal_wish_epic_idx` ON `portal_wish` (`epic_id`);--> statement-breakpoint
CREATE INDEX `portal_wish_release_idx` ON `portal_wish` (`release_id`);--> statement-breakpoint
INSERT INTO `portal_release` (`name`, `note`, `state`) VALUES ('Nächster Deploy', 'alles, was mit dem nächsten Deploy-PR live gehen soll', 'next');
