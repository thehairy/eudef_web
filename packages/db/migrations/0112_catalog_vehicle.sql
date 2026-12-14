CREATE TABLE `catalog_vehicle` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`kind` varchar(16) NOT NULL,
	`seats` smallint unsigned,
	`armament` varchar(200) NOT NULL DEFAULT '',
	`dlc_id` int unsigned,
	`image_upload_id` int unsigned,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `catalog_vehicle_id` PRIMARY KEY(`id`),
	CONSTRAINT `catalog_vehicle_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
ALTER TABLE `upload` MODIFY COLUMN `kind` enum('rank_insignia','map_image','briefing','changelog','landing','gallery','wish','shop_product','mission_cover','vehicle_image') NOT NULL;--> statement-breakpoint
ALTER TABLE `catalog_vehicle` ADD CONSTRAINT `catalog_vehicle_dlc_id_catalog_dlc_id_fk` FOREIGN KEY (`dlc_id`) REFERENCES `catalog_dlc`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `catalog_vehicle` ADD CONSTRAINT `catalog_vehicle_image_upload_id_upload_id_fk` FOREIGN KEY (`image_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;