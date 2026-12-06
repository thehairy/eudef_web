CREATE TABLE `catalog_map_image` (
	`map_id` int unsigned NOT NULL,
	`mime` varchar(32) NOT NULL,
	`data` mediumtext NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `catalog_map_image_map_id` PRIMARY KEY(`map_id`)
);
--> statement-breakpoint
ALTER TABLE `catalog_map` ADD `image` varchar(255);--> statement-breakpoint
ALTER TABLE `catalog_map_image` ADD CONSTRAINT `catalog_map_image_map_id_catalog_map_id_fk` FOREIGN KEY (`map_id`) REFERENCES `catalog_map`(`id`) ON DELETE cascade ON UPDATE no action;