CREATE TABLE `rank_insignia` (
	`rank_id` int unsigned NOT NULL,
	`mime` varchar(32) NOT NULL,
	`data` mediumtext NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `rank_insignia_rank_id` PRIMARY KEY(`rank_id`)
);
--> statement-breakpoint
ALTER TABLE `offense_record` ADD `decayed_at` datetime(3);--> statement-breakpoint
ALTER TABLE `offense_record` ADD `import_ref` varchar(64);--> statement-breakpoint
ALTER TABLE `offense_stage_penalty` ADD `params` json;--> statement-breakpoint
ALTER TABLE `offense_record` ADD CONSTRAINT `offense_record_import_ref_uq` UNIQUE(`import_ref`);--> statement-breakpoint
ALTER TABLE `rank_insignia` ADD CONSTRAINT `rank_insignia_rank_id_rank_id_fk` FOREIGN KEY (`rank_id`) REFERENCES `rank`(`id`) ON DELETE cascade ON UPDATE no action;