CREATE TABLE `member_lms_achievement` (
	`member_id` int unsigned NOT NULL,
	`lms_project_id` varchar(128) NOT NULL,
	`lms_kind` enum('badge','skill') NOT NULL,
	`lms_ref` varchar(128) NOT NULL,
	`achieved_on` date NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `member_lms_achievement_pk` PRIMARY KEY(`member_id`,`lms_project_id`,`lms_kind`,`lms_ref`)
);
--> statement-breakpoint
ALTER TABLE `skilltree_report_condition` MODIFY COLUMN `kind` enum('role_hours','area_operation','area_training','milestone','role_events','area_events','lms') NOT NULL;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` MODIFY COLUMN `kind` enum('role_hours','area_operation','area_training','milestone','role_events','area_events','lms') NOT NULL;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD `lms_project_id` varchar(128);--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD `lms_kind` enum('badge','skill');--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD `lms_ref` varchar(128);--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD `lms_name` varchar(256);--> statement-breakpoint
ALTER TABLE `member_lms_achievement` ADD CONSTRAINT `member_lms_achievement_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;