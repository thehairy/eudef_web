CREATE TABLE `error_event` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`group_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL,
	`member_id` int unsigned,
	`page` varchar(255),
	`browser` varchar(64),
	`release_sha` varchar(40),
	`deploy_no` int unsigned,
	CONSTRAINT `error_event_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `error_group` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key_hash` char(64) NOT NULL,
	`source` enum('server','browser') NOT NULL,
	`title` varchar(300) NOT NULL,
	`location` varchar(255) NOT NULL,
	`file` varchar(255),
	`stack` text,
	`page` varchar(255),
	`first_seen_at` datetime(3) NOT NULL,
	`last_seen_at` datetime(3) NOT NULL,
	`count` int unsigned NOT NULL DEFAULT 0,
	`people` int unsigned NOT NULL DEFAULT 0,
	`state` enum('open','expected','ticket','ignored','fixed') NOT NULL DEFAULT 'open',
	`state_changed_at` datetime(3),
	`state_changed_by_id` int unsigned,
	`fixed_release` varchar(40),
	`wish_id` int unsigned,
	`count_at_ticket` int unsigned,
	`first_release` varchar(40),
	`first_deploy_no` int unsigned,
	`last_release` varchar(40),
	`last_deploy_no` int unsigned,
	CONSTRAINT `error_group_id` PRIMARY KEY(`id`),
	CONSTRAINT `error_group_key_uq` UNIQUE(`key_hash`)
);
--> statement-breakpoint
ALTER TABLE `error_event` ADD CONSTRAINT `error_event_group_id_error_group_id_fk` FOREIGN KEY (`group_id`) REFERENCES `error_group`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `error_event` ADD CONSTRAINT `error_event_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `error_group` ADD CONSTRAINT `error_group_state_changed_by_id_member_id_fk` FOREIGN KEY (`state_changed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `error_group` ADD CONSTRAINT `error_group_wish_id_portal_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `portal_wish`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `error_event_group_idx` ON `error_event` (`group_id`,`at`);--> statement-breakpoint
CREATE INDEX `error_event_member_idx` ON `error_event` (`group_id`,`member_id`);--> statement-breakpoint
CREATE INDEX `error_event_at_idx` ON `error_event` (`at`);--> statement-breakpoint
CREATE INDEX `error_group_state_idx` ON `error_group` (`state`,`last_seen_at`);--> statement-breakpoint
CREATE INDEX `error_group_last_idx` ON `error_group` (`last_seen_at`);