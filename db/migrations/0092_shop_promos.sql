CREATE TABLE `shop_coupon` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(32) NOT NULL,
	`title` varchar(128) NOT NULL DEFAULT '',
	`mode` enum('pct','fixed') NOT NULL DEFAULT 'pct',
	`value` int unsigned NOT NULL,
	`product_ids` json NOT NULL,
	`tag_ids` json NOT NULL,
	`types` json NOT NULL,
	`member_ids` json NOT NULL,
	`starts_at` datetime(3),
	`ends_at` datetime(3),
	`max_total` int unsigned,
	`max_per_member` int unsigned,
	`used` int unsigned NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_coupon_id` PRIMARY KEY(`id`),
	CONSTRAINT `shop_coupon_code_uq` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `shop_coupon_redemption` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`coupon_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`purchase_id` int unsigned,
	`amount` int NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_coupon_redemption_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_discount` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('event','offer') NOT NULL,
	`title` varchar(128) NOT NULL,
	`mode` enum('pct','price') NOT NULL DEFAULT 'pct',
	`value` int unsigned NOT NULL,
	`product_ids` json NOT NULL,
	`tag_ids` json NOT NULL,
	`types` json NOT NULL,
	`starts_at` datetime(3),
	`ends_at` datetime(3),
	`stock` int unsigned,
	`sold` int unsigned NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_discount_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_gift` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('credits','item') NOT NULL,
	`from_id` int unsigned NOT NULL,
	`to_id` int unsigned NOT NULL,
	`amount` int unsigned NOT NULL DEFAULT 0,
	`fee` int unsigned NOT NULL DEFAULT 0,
	`product_id` int unsigned,
	`name` varchar(128) NOT NULL DEFAULT '',
	`type` enum('permanent','subscription','seasonal','custom'),
	`class_names` json,
	`scope` enum('alle','nur','ausser') NOT NULL DEFAULT 'alle',
	`scope_classes` varchar(255) NOT NULL DEFAULT '',
	`always_allowed` boolean NOT NULL DEFAULT false,
	`period_days` int unsigned,
	`list_price` int,
	`discount_note` varchar(160) NOT NULL DEFAULT '',
	`request_id` int unsigned,
	`message` varchar(500) NOT NULL DEFAULT '',
	`status` enum('open','accepted','declined','expired','withdrawn') NOT NULL DEFAULT 'open',
	`expires_at` datetime(3),
	`answered_at` datetime(3),
	`item_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_gift_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `shop_purchase` ADD `coupon_id` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_purchase` ADD `discount` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD `list_price` int;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD `discount_note` varchar(160) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD `gift_id` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_request` ADD `gift_to_id` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_request` ADD `gift_message` varchar(500) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_coupon` ADD CONSTRAINT `shop_coupon_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_coupon_redemption` ADD CONSTRAINT `shop_coupon_redemption_coupon_id_shop_coupon_id_fk` FOREIGN KEY (`coupon_id`) REFERENCES `shop_coupon`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_coupon_redemption` ADD CONSTRAINT `shop_coupon_redemption_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_coupon_redemption` ADD CONSTRAINT `shop_coupon_redemption_purchase_id_shop_purchase_id_fk` FOREIGN KEY (`purchase_id`) REFERENCES `shop_purchase`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_discount` ADD CONSTRAINT `shop_discount_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_gift` ADD CONSTRAINT `shop_gift_from_id_member_id_fk` FOREIGN KEY (`from_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_gift` ADD CONSTRAINT `shop_gift_to_id_member_id_fk` FOREIGN KEY (`to_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_gift` ADD CONSTRAINT `shop_gift_product_id_shop_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `shop_product`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_gift` ADD CONSTRAINT `shop_gift_request_id_shop_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `shop_request`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_gift` ADD CONSTRAINT `shop_gift_item_id_shop_purchase_item_id_fk` FOREIGN KEY (`item_id`) REFERENCES `shop_purchase_item`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `shop_coupon_redemption_idx` ON `shop_coupon_redemption` (`coupon_id`,`member_id`);--> statement-breakpoint
CREATE INDEX `shop_discount_active_idx` ON `shop_discount` (`active`,`ends_at`);--> statement-breakpoint
CREATE INDEX `shop_gift_to_idx` ON `shop_gift` (`to_id`,`status`);--> statement-breakpoint
CREATE INDEX `shop_gift_from_idx` ON `shop_gift` (`from_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `shop_gift_status_idx` ON `shop_gift` (`status`,`expires_at`);--> statement-breakpoint
ALTER TABLE `shop_request` ADD CONSTRAINT `shop_request_gift_to_id_member_id_fk` FOREIGN KEY (`gift_to_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;