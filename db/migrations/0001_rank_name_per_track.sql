ALTER TABLE `rank` DROP INDEX `rank_name_unique`;--> statement-breakpoint
ALTER TABLE `rank` ADD CONSTRAINT `rank_track_name_uq` UNIQUE(`track_id`,`name`);