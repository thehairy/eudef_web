CREATE TABLE `shop_product_draft` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`name` varchar(128) NOT NULL DEFAULT '',
	`type` varchar(16) NOT NULL DEFAULT '',
	`data` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_product_draft_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `shop_product_draft` ADD CONSTRAINT `shop_product_draft_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `shop_product_draft_member_idx` ON `shop_product_draft` (`member_id`);