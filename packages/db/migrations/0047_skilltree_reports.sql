CREATE TABLE `skilltree_report` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`area_id` int unsigned NOT NULL,
	`lms_project_id` varchar(128) NOT NULL,
	`lms_skill_id` varchar(128) NOT NULL,
	`lms_name` varchar(256) NOT NULL DEFAULT '',
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `skilltree_report_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `skilltree_report_condition` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`report_id` int unsigned NOT NULL,
	`kind` enum('role_hours','area_operation','area_training','milestone','role_events') NOT NULL,
	`role_id` int unsigned,
	`area_id` int unsigned,
	`milestone_id` int unsigned,
	`hours` decimal(7,2),
	`or_before` boolean NOT NULL DEFAULT false,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `skilltree_report_condition_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `skilltree_report_sent` (
	`report_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`status` enum('baseline','ok','approval','error') NOT NULL,
	`at` datetime(3) NOT NULL,
	`detail` varchar(512) NOT NULL DEFAULT '',
	`tries` smallint unsigned NOT NULL DEFAULT 0,
	`next_try_at` datetime(3),
	CONSTRAINT `skilltree_report_sent_report_id_member_id_pk` PRIMARY KEY(`report_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` MODIFY COLUMN `kind` enum('role_hours','area_operation','area_training','milestone','role_events') NOT NULL;--> statement-breakpoint
ALTER TABLE `skilltree_report` ADD CONSTRAINT `skilltree_report_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skilltree_report_condition` ADD CONSTRAINT `skilltree_report_condition_report_id_skilltree_report_id_fk` FOREIGN KEY (`report_id`) REFERENCES `skilltree_report`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skilltree_report_condition` ADD CONSTRAINT `skilltree_report_condition_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skilltree_report_condition` ADD CONSTRAINT `skilltree_report_condition_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skilltree_report_condition` ADD CONSTRAINT `skilltree_report_condition_milestone_id_milestone_id_fk` FOREIGN KEY (`milestone_id`) REFERENCES `milestone`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skilltree_report_sent` ADD CONSTRAINT `skilltree_report_sent_report_id_skilltree_report_id_fk` FOREIGN KEY (`report_id`) REFERENCES `skilltree_report`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skilltree_report_sent` ADD CONSTRAINT `skilltree_report_sent_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `skilltree_report_area_idx` ON `skilltree_report` (`area_id`);--> statement-breakpoint
CREATE INDEX `skilltree_report_condition_report_idx` ON `skilltree_report_condition` (`report_id`);--> statement-breakpoint
CREATE INDEX `skilltree_report_sent_member_idx` ON `skilltree_report_sent` (`member_id`);