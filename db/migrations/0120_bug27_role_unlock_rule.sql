ALTER TABLE `skilltree_report_condition` MODIFY COLUMN `kind` enum('role_hours','area_operation','area_training','milestone','role_events','area_events','lms','role_unlock') NOT NULL;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` MODIFY COLUMN `kind` enum('role_hours','area_operation','area_training','milestone','role_events','area_events','lms','role_unlock') NOT NULL;--> statement-breakpoint
ALTER TABLE `unlock_rule` ADD `live` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `unlock_rule_condition` ADD `levels` varchar(16);