CREATE TABLE `gallery_like` (
	`image_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `gallery_like_image_id_member_id_pk` PRIMARY KEY(`image_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `gallery_like` ADD CONSTRAINT `gallery_like_image_id_gallery_image_id_fk` FOREIGN KEY (`image_id`) REFERENCES `gallery_image`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_like` ADD CONSTRAINT `gallery_like_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `gallery_like_member_idx` ON `gallery_like` (`member_id`);