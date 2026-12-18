ALTER TABLE `catalog_radio` ADD `reach` enum('kurz','lang') DEFAULT 'kurz' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `tuning` enum('mhz','kanal') DEFAULT 'mhz' NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `band_min` decimal(8,3);--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `band_max` decimal(8,3);--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `rec_min` decimal(8,3);--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `rec_max` decimal(8,3);--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `blocks` smallint unsigned;--> statement-breakpoint
ALTER TABLE `catalog_radio` ADD `channels` smallint unsigned;--> statement-breakpoint
ALTER TABLE `mission` ADD `radio` json;--> statement-breakpoint
ALTER TABLE `slot_group` ADD `radio` json;--> statement-breakpoint
ALTER TABLE `slot_squad` ADD `radio` json;--> statement-breakpoint
ALTER TABLE `team_set` ADD `radio` json;--> statement-breakpoint
UPDATE `catalog_radio` SET `band_min` = 200, `band_max` = 249, `rec_min` = 210, `rec_max` = 240 WHERE `name` LIKE '%PRC-152%';--> statement-breakpoint
UPDATE `catalog_radio` SET `reach` = 'lang', `band_min` = 300, `band_max` = 340, `rec_min` = 305, `rec_max` = 320 WHERE `name` LIKE '%PRC-117F%';--> statement-breakpoint
UPDATE `catalog_radio` SET `is_default` = 0 WHERE `reach` = 'lang';--> statement-breakpoint
UPDATE `catalog_radio` SET `is_default` = 1 WHERE `name` LIKE '%PRC-117F%' ORDER BY `id` LIMIT 1;
