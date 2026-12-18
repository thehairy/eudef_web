ALTER TABLE `upload` MODIFY COLUMN `kind` enum('rank_insignia','map_image','briefing','changelog','landing','gallery','wish','shop_product','mission_cover') NOT NULL;--> statement-breakpoint
ALTER TABLE `mission` ADD `cover_upload_id` int unsigned;--> statement-breakpoint
ALTER TABLE `mission_draft` ADD `cover_upload_id` int unsigned;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_cover_upload_id_upload_id_fk` FOREIGN KEY (`cover_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_draft` ADD CONSTRAINT `mission_draft_cover_upload_id_upload_id_fk` FOREIGN KEY (`cover_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;