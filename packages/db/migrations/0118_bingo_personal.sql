DROP TABLE `bingo_objection`;--> statement-breakpoint
ALTER TABLE `bingo_report` ADD `set_by_id` int unsigned;--> statement-breakpoint
ALTER TABLE `bingo_report` ADD CONSTRAINT `bingo_report_mission_ref_member_uq` UNIQUE(`mission_id`,`ref`,`reported_by_id`);--> statement-breakpoint
ALTER TABLE `bingo_report` DROP INDEX `bingo_report_mission_ref_uq`;--> statement-breakpoint
ALTER TABLE `bingo_report` ADD CONSTRAINT `bingo_report_set_by_id_member_id_fk` FOREIGN KEY (`set_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;
