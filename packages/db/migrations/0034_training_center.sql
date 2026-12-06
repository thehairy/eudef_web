CREATE TABLE `member_milestone` (
	`member_id` int unsigned NOT NULL,
	`milestone_id` int unsigned NOT NULL,
	`achieved_on` date NOT NULL,
	`by_id` int unsigned,
	`note` varchar(512) NOT NULL DEFAULT '',
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `member_milestone_member_id_milestone_id_pk` PRIMARY KEY(`member_id`,`milestone_id`)
);
--> statement-breakpoint
CREATE TABLE `milestone` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`area_id` int unsigned NOT NULL,
	`name` varchar(128) NOT NULL,
	`description` text,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `milestone_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `unlock_grant` (
	`member_id` int unsigned NOT NULL,
	`role_id` int unsigned NOT NULL,
	`level` enum('X','1','2','N') NOT NULL,
	`at` datetime(3) NOT NULL,
	CONSTRAINT `unlock_grant_member_id_role_id_pk` PRIMARY KEY(`member_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `unlock_rule_condition` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`rule_id` int unsigned NOT NULL,
	`kind` enum('role_hours','area_operation','area_training','milestone') NOT NULL,
	`role_id` int unsigned,
	`area_id` int unsigned,
	`milestone_id` int unsigned,
	`hours` decimal(7,2),
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `unlock_rule_condition_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `member_milestone` ADD CONSTRAINT `member_milestone_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_milestone` ADD CONSTRAINT `member_milestone_milestone_id_milestone_id_fk` FOREIGN KEY (`milestone_id`) REFERENCES `milestone`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_milestone` ADD CONSTRAINT `member_milestone_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `milestone` ADD CONSTRAINT `milestone_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_grant` ADD CONSTRAINT `unlock_grant_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_grant` ADD CONSTRAINT `unlock_grant_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD CONSTRAINT `unlock_rule_condition_rule_id_unlock_rule_id_fk` FOREIGN KEY (`rule_id`) REFERENCES `unlock_rule`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD CONSTRAINT `unlock_rule_condition_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD CONSTRAINT `unlock_rule_condition_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD CONSTRAINT `unlock_rule_condition_milestone_id_milestone_id_fk` FOREIGN KEY (`milestone_id`) REFERENCES `milestone`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `member_milestone_milestone_idx` ON `member_milestone` (`milestone_id`);--> statement-breakpoint
CREATE INDEX `milestone_area_idx` ON `milestone` (`area_id`);--> statement-breakpoint
CREATE INDEX `unlock_rule_condition_rule_idx` ON `unlock_rule_condition` (`rule_id`);