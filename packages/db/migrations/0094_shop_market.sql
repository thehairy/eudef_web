ALTER TABLE `shop_product` ADD `seller_id` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `market_status` enum('pending','approved','rejected');--> statement-breakpoint
ALTER TABLE `shop_product` ADD `market_note` varchar(512) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `market_reviewed_by_id` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `market_reviewed_at` datetime(3);--> statement-breakpoint
ALTER TABLE `shop_request` ADD `market` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_request` ADD `market_fee_pct` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_request` ADD `payout` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_request` ADD `market_fee` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_request` ADD `dispute` enum('buyer','provider');--> statement-breakpoint
ALTER TABLE `shop_request` ADD `dispute_at` datetime(3);--> statement-breakpoint
ALTER TABLE `shop_product` ADD CONSTRAINT `shop_product_seller_id_member_id_fk` FOREIGN KEY (`seller_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_product` ADD CONSTRAINT `shop_product_market_reviewed_by_id_member_id_fk` FOREIGN KEY (`market_reviewed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `shop_product_seller_idx` ON `shop_product` (`seller_id`);--> statement-breakpoint
CREATE INDEX `shop_request_market_idx` ON `shop_request` (`market`,`status`);