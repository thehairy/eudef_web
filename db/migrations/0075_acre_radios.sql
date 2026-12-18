ALTER TABLE `catalog_radio` MODIFY COLUMN `tuning` enum('mhz','kanal','preset') NOT NULL DEFAULT 'mhz';--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `step_khz` smallint unsigned;--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `channel_label` varchar(16);--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `free_label` varchar(16);--> statement-breakpoint
UPDATE `catalog_radio` SET `tuning` = 'preset', `channels` = 12, `blocks` = NULL, `step_khz` = 25, `channel_label` = 'Kanal', `free_label` = 'Kanal H', `band_min` = 46, `band_max` = 65.975 WHERE `name` LIKE '%SEM%52%';--> statement-breakpoint
UPDATE `catalog_radio` SET `tuning` = 'preset', `channels` = 999, `blocks` = NULL, `step_khz` = 25, `channel_label` = 'AKW', `free_label` = 'HW', `band_min` = 30, `band_max` = 79.975 WHERE `name` LIKE '%SEM%70%';--> statement-breakpoint
UPDATE `catalog_radio` SET `tuning` = 'mhz', `step_khz` = 50, `band_min` = 30, `band_max` = 75.95 WHERE `name` LIKE '%PRC-77%';
