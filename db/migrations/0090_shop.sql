CREATE TABLE `shop_arma_item` (
	`item_id` int unsigned NOT NULL,
	`class_name` varchar(255) NOT NULL,
	`steam_id` varchar(32) NOT NULL,
	`until` datetime(3),
	`synced_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_arma_item_item_id_class_name_pk` PRIMARY KEY(`item_id`,`class_name`)
);
--> statement-breakpoint
CREATE TABLE `shop_cart_item` (
	`member_id` int unsigned NOT NULL,
	`product_id` int unsigned NOT NULL,
	`added_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`reminded_at` datetime(3),
	CONSTRAINT `shop_cart_item_member_id_product_id_pk` PRIMARY KEY(`member_id`,`product_id`)
);
--> statement-breakpoint
CREATE TABLE `shop_product` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`description` text NOT NULL,
	`image_upload_id` int unsigned,
	`type` enum('permanent','subscription','seasonal','custom','service') NOT NULL,
	`status` enum('active','disabled') NOT NULL DEFAULT 'active',
	`price` int unsigned NOT NULL,
	`min_price` int unsigned,
	`max_price` int unsigned,
	`scope` enum('alle','nur','ausser') NOT NULL DEFAULT 'alle',
	`scope_classes` varchar(255) NOT NULL DEFAULT '',
	`always_allowed` boolean NOT NULL DEFAULT false,
	`limit_per_member` int unsigned,
	`stock` int unsigned,
	`sold` int unsigned NOT NULL DEFAULT 0,
	`requires_product_id` int unsigned,
	`requires_mode` enum('own','bought') NOT NULL DEFAULT 'own',
	`confirm` boolean NOT NULL DEFAULT false,
	`confirm_days` int unsigned NOT NULL DEFAULT 3,
	`returnable` boolean NOT NULL DEFAULT false,
	`return_days` int unsigned NOT NULL DEFAULT 7,
	`refund_mode` enum('pct','fixed') NOT NULL DEFAULT 'pct',
	`refund_value` int unsigned NOT NULL DEFAULT 100,
	`period_days` int unsigned,
	`trial_days` int unsigned NOT NULL DEFAULT 0,
	`trial_once` boolean NOT NULL DEFAULT true,
	`resume_mode` enum('auto','click') NOT NULL DEFAULT 'auto',
	`available_from` date,
	`available_to` date,
	`hidden_outside` boolean NOT NULL DEFAULT true,
	`sort` int unsigned NOT NULL DEFAULT 0,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_product_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_product_class` (
	`product_id` int unsigned NOT NULL,
	`class_name` varchar(255) NOT NULL,
	`sort` int unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `shop_product_class_product_id_class_name_pk` PRIMARY KEY(`product_id`,`class_name`)
);
--> statement-breakpoint
CREATE TABLE `shop_product_tag` (
	`product_id` int unsigned NOT NULL,
	`tag_id` int unsigned NOT NULL,
	CONSTRAINT `shop_product_tag_product_id_tag_id_pk` PRIMARY KEY(`product_id`,`tag_id`)
);
--> statement-breakpoint
CREATE TABLE `shop_purchase` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`total` int NOT NULL,
	`entry_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_purchase_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_purchase_item` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`purchase_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`product_id` int unsigned,
	`name` varchar(128) NOT NULL,
	`type` enum('permanent','subscription','seasonal','custom','service') NOT NULL,
	`price` int NOT NULL,
	`status` enum('pending','active','paused','expired','returned','removed','rejected','unavailable') NOT NULL,
	`class_names` json NOT NULL,
	`scope` enum('alle','nur','ausser') NOT NULL DEFAULT 'alle',
	`scope_classes` varchar(255) NOT NULL DEFAULT '',
	`always_allowed` boolean NOT NULL DEFAULT false,
	`trial` boolean NOT NULL DEFAULT false,
	`auto_renew` boolean NOT NULL DEFAULT true,
	`confirm_by` datetime(3),
	`started_at` datetime(3),
	`expires_at` datetime(3),
	`paused_at` datetime(3),
	`ended_at` datetime(3),
	`refunded` int NOT NULL DEFAULT 0,
	`notice_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_purchase_item_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_purchase_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned,
	`purchase_id` int unsigned,
	`item_id` int unsigned,
	`action` varchar(32) NOT NULL,
	`actor_id` int unsigned,
	`amount` int,
	`note` varchar(512) NOT NULL DEFAULT '',
	`data` json,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_purchase_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_tag` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(48) NOT NULL,
	`sort` int unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `shop_tag_id` PRIMARY KEY(`id`),
	CONSTRAINT `shop_tag_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
ALTER TABLE `upload` MODIFY COLUMN `kind` enum('rank_insignia','map_image','briefing','changelog','landing','gallery','wish','shop_product') NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_arma_item` ADD CONSTRAINT `shop_arma_item_item_id_shop_purchase_item_id_fk` FOREIGN KEY (`item_id`) REFERENCES `shop_purchase_item`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_cart_item` ADD CONSTRAINT `shop_cart_item_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_cart_item` ADD CONSTRAINT `shop_cart_item_product_id_shop_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `shop_product`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_product` ADD CONSTRAINT `shop_product_image_upload_id_upload_id_fk` FOREIGN KEY (`image_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_product` ADD CONSTRAINT `shop_product_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_product_class` ADD CONSTRAINT `shop_product_class_product_id_shop_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `shop_product`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_product_tag` ADD CONSTRAINT `shop_product_tag_product_id_shop_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `shop_product`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_product_tag` ADD CONSTRAINT `shop_product_tag_tag_id_shop_tag_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `shop_tag`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_purchase` ADD CONSTRAINT `shop_purchase_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD CONSTRAINT `shop_purchase_item_purchase_id_shop_purchase_id_fk` FOREIGN KEY (`purchase_id`) REFERENCES `shop_purchase`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD CONSTRAINT `shop_purchase_item_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD CONSTRAINT `shop_purchase_item_product_id_shop_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `shop_product`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_purchase_log` ADD CONSTRAINT `shop_purchase_log_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_purchase_log` ADD CONSTRAINT `shop_purchase_log_actor_id_member_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `shop_product_status_idx` ON `shop_product` (`status`,`type`);--> statement-breakpoint
CREATE INDEX `shop_product_tag_tag_idx` ON `shop_product_tag` (`tag_id`);--> statement-breakpoint
CREATE INDEX `shop_purchase_member_idx` ON `shop_purchase` (`member_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `shop_purchase_item_member_idx` ON `shop_purchase_item` (`member_id`,`status`);--> statement-breakpoint
CREATE INDEX `shop_purchase_item_product_idx` ON `shop_purchase_item` (`product_id`,`status`);--> statement-breakpoint
CREATE INDEX `shop_purchase_item_status_idx` ON `shop_purchase_item` (`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `shop_purchase_log_member_idx` ON `shop_purchase_log` (`member_id`,`at`);--> statement-breakpoint
CREATE INDEX `shop_purchase_log_item_idx` ON `shop_purchase_log` (`item_id`);--> statement-breakpoint
INSERT IGNORE INTO `shop_tag` (`name`, `sort`) VALUES ('Uniform', 1), ('Waffe', 2), ('Item', 3);
