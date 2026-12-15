CREATE TABLE `catalog_vehicle_kind` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(16) NOT NULL,
	`name` varchar(64) NOT NULL,
	`image_upload_id` int unsigned,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `catalog_vehicle_kind_id` PRIMARY KEY(`id`),
	CONSTRAINT `catalog_vehicle_kind_key_unique` UNIQUE(`key`),
	CONSTRAINT `catalog_vehicle_kind_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
ALTER TABLE `catalog_vehicle_kind` ADD CONSTRAINT `catalog_vehicle_kind_image_upload_id_upload_id_fk` FOREIGN KEY (`image_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
INSERT INTO `catalog_vehicle_kind` (`key`, `name`, `sort`) VALUES ('rad', 'Radfahrzeug', 1), ('kette', 'Kettenfahrzeug', 2), ('heli', 'Hubschrauber', 3), ('jet', 'Flächenflugzeug', 4), ('boot', 'Boot', 5), ('geschuetz', 'Geschütz / Statisch', 6), ('drohne', 'Drohne', 7);
