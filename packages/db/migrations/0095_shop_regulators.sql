CREATE TABLE `credit_period` (
	`period` varchar(7) NOT NULL,
	`accounts` int unsigned NOT NULL DEFAULT 0,
	`total` int NOT NULL DEFAULT 0,
	`median` int NOT NULL DEFAULT 0,
	`ref_product_id` int unsigned,
	`ref_price` int unsigned,
	`index_bp` int unsigned,
	`decay_count` int unsigned NOT NULL DEFAULT 0,
	`decay_sum` int NOT NULL DEFAULT 0,
	`interest_count` int unsigned NOT NULL DEFAULT 0,
	`interest_sum` int NOT NULL DEFAULT 0,
	`price_changes` int unsigned NOT NULL DEFAULT 0,
	`ran_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `credit_period_period` PRIMARY KEY(`period`)
);
--> statement-breakpoint
CREATE TABLE `shop_price_change` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`product_id` int unsigned NOT NULL,
	`old_price` int unsigned NOT NULL,
	`new_price` int unsigned NOT NULL,
	`source` enum('manual','auto','suggestion') NOT NULL,
	`index_bp` int unsigned,
	`actor_id` int unsigned,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_price_change_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `shop_product` ADD `auto_price` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `auto_base_price` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `auto_base_index` int unsigned;--> statement-breakpoint
ALTER TABLE `credit_period` ADD CONSTRAINT `credit_period_ref_product_id_shop_product_id_fk` FOREIGN KEY (`ref_product_id`) REFERENCES `shop_product`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_price_change` ADD CONSTRAINT `shop_price_change_product_id_shop_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `shop_product`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_price_change` ADD CONSTRAINT `shop_price_change_actor_id_member_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `shop_price_change_product_idx` ON `shop_price_change` (`product_id`,`at`);--> statement-breakpoint
CREATE INDEX `shop_price_change_at_idx` ON `shop_price_change` (`at`);