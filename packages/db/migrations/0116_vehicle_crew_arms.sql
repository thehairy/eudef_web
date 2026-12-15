ALTER TABLE `catalog_vehicle` ADD `crew` smallint unsigned;--> statement-breakpoint
ALTER TABLE `catalog_vehicle` ADD `passengers` smallint unsigned;--> statement-breakpoint
ALTER TABLE `catalog_vehicle` ADD `arms` json;--> statement-breakpoint
UPDATE `catalog_vehicle` SET `passengers` = `seats`;--> statement-breakpoint
UPDATE `catalog_vehicle` SET `arms` = CASE WHEN TRIM(`armament`) IN ('', '-', '–') THEN '[]' ELSE CONCAT('["', REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(`armament`), '\\', '\\\\'), '"', '\\"'), ';', ','), '/', ','), ',', '","'), '"]') END;--> statement-breakpoint
ALTER TABLE `catalog_vehicle` MODIFY `arms` json NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_vehicle` DROP COLUMN `seats`;--> statement-breakpoint
ALTER TABLE `catalog_vehicle` DROP COLUMN `armament`;
