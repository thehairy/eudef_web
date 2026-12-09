CREATE TABLE `credit_balance` (
	`member_id` int unsigned NOT NULL,
	`balance` int NOT NULL DEFAULT 0,
	`held` int NOT NULL DEFAULT 0,
	`opened_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `credit_balance_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
CREATE TABLE `credit_config` (
	`rev` int unsigned NOT NULL,
	`value` json NOT NULL,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `credit_config_rev` PRIMARY KEY(`rev`)
);
--> statement-breakpoint
CREATE TABLE `credit_entry` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`amount` int NOT NULL,
	`source` varchar(24) NOT NULL,
	`ref` varchar(64) NOT NULL DEFAULT '',
	`operation_id` int unsigned,
	`note` varchar(255) NOT NULL DEFAULT '',
	`reason` varchar(512) NOT NULL DEFAULT '',
	`by_id` int unsigned,
	`dedupe_key` varchar(96),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `credit_entry_id` PRIMARY KEY(`id`),
	CONSTRAINT `credit_entry_dedupe_uq` UNIQUE(`dedupe_key`)
);
--> statement-breakpoint
CREATE TABLE `credit_hold` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`kind` varchar(16) NOT NULL,
	`ref` varchar(64) NOT NULL,
	`amount` int NOT NULL,
	`status` enum('open','charged','released') NOT NULL DEFAULT 'open',
	`note` varchar(255) NOT NULL DEFAULT '',
	`entry_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`resolved_at` datetime(3),
	CONSTRAINT `credit_hold_id` PRIMARY KEY(`id`),
	CONSTRAINT `credit_hold_uq` UNIQUE(`member_id`,`kind`,`ref`)
);
--> statement-breakpoint
CREATE TABLE `credit_operation` (
	`operation_id` int unsigned NOT NULL,
	`rev` int unsigned NOT NULL,
	`booked_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `credit_operation_operation_id` PRIMARY KEY(`operation_id`)
);
--> statement-breakpoint
CREATE TABLE `credit_rule` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`conditions` json NOT NULL,
	`amount` int NOT NULL,
	`repeat` boolean NOT NULL DEFAULT false,
	`active` boolean NOT NULL DEFAULT true,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `credit_rule_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `credit_rule_award` (
	`rule_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`level` int unsigned NOT NULL,
	`paid` int NOT NULL DEFAULT 0,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `credit_rule_award_rule_id_member_id_level_pk` PRIMARY KEY(`rule_id`,`member_id`,`level`)
);
--> statement-breakpoint
ALTER TABLE `credit_balance` ADD CONSTRAINT `credit_balance_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_config` ADD CONSTRAINT `credit_config_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_entry` ADD CONSTRAINT `credit_entry_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_entry` ADD CONSTRAINT `credit_entry_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_entry` ADD CONSTRAINT `credit_entry_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_hold` ADD CONSTRAINT `credit_hold_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_hold` ADD CONSTRAINT `credit_hold_entry_id_credit_entry_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `credit_entry`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_operation` ADD CONSTRAINT `credit_operation_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_rule` ADD CONSTRAINT `credit_rule_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_rule_award` ADD CONSTRAINT `credit_rule_award_rule_id_credit_rule_id_fk` FOREIGN KEY (`rule_id`) REFERENCES `credit_rule`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `credit_rule_award` ADD CONSTRAINT `credit_rule_award_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `credit_entry_member_idx` ON `credit_entry` (`member_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `credit_entry_source_idx` ON `credit_entry` (`source`,`created_at`);--> statement-breakpoint
CREATE INDEX `credit_entry_ref_idx` ON `credit_entry` (`member_id`,`source`,`ref`);--> statement-breakpoint
CREATE INDEX `credit_hold_status_idx` ON `credit_hold` (`status`,`kind`);--> statement-breakpoint
INSERT INTO `penalty` (`code`, `name`, `effect`, `sort`) SELECT 'E10', 'Abzug Credits', 'credits', COALESCE(MAX(`sort`), 0) + 1 FROM `penalty` WHERE NOT EXISTS (SELECT 1 FROM `penalty` p2 WHERE p2.`code` = 'E10');
