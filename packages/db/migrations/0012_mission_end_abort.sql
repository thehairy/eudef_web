ALTER TABLE `mission_log` MODIFY COLUMN `kind` enum('slots_changed','approved','rejected','reset','briefing','details','announcement','published','ended') NOT NULL;--> statement-breakpoint
ALTER TABLE `mission` ADD `planned_ends_at` datetime(3);--> statement-breakpoint
ALTER TABLE `mission` ADD `aborted_at` datetime(3);--> statement-breakpoint
ALTER TABLE `mission` ADD `abort_reason` varchar(512) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `mission` ADD `abort_hours` enum('normal','none','partial','core_inf');--> statement-breakpoint
ALTER TABLE `aar` ADD `abort_hours` enum('normal','none','partial','core_inf');--> statement-breakpoint
ALTER TABLE `aar` ADD `abort_reason` varchar(512) DEFAULT '' NOT NULL;