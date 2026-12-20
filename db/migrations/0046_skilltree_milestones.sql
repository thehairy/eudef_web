ALTER TABLE `milestone` ADD `lms_project_id` varchar(128);--> statement-breakpoint
ALTER TABLE `milestone` ADD `lms_kind` enum('badge','skill');--> statement-breakpoint
ALTER TABLE `milestone` ADD `lms_ref` varchar(128);--> statement-breakpoint
ALTER TABLE `milestone` ADD `lms_name` varchar(256);