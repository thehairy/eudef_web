CREATE TABLE `shop_request` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('custom','service') NOT NULL,
	`product_id` int unsigned,
	`product_name` varchar(128) NOT NULL,
	`member_id` int unsigned NOT NULL,
	`provider_id` int unsigned,
	`status` enum('open','planning','working','prerelease','done','rejected','cancelled') NOT NULL DEFAULT 'open',
	`turn` enum('buyer','provider') NOT NULL DEFAULT 'provider',
	`info_requested` boolean NOT NULL DEFAULT false,
	`title` varchar(128) NOT NULL,
	`description` text NOT NULL,
	`class_name` varchar(255) NOT NULL DEFAULT '',
	`scope` enum('alle','nur','ausser') NOT NULL DEFAULT 'alle',
	`scope_classes` varchar(255) NOT NULL DEFAULT '',
	`priority` enum('normal','high','low') NOT NULL DEFAULT 'normal',
	`prio_mode` enum('pct','fixed') NOT NULL DEFAULT 'pct',
	`prio_value` int unsigned NOT NULL DEFAULT 0,
	`price` int unsigned NOT NULL DEFAULT 0,
	`offer_price` int unsigned,
	`offer_estimate` varchar(128) NOT NULL DEFAULT '',
	`counter_price` int unsigned,
	`fee` int unsigned NOT NULL DEFAULT 0,
	`rejection_fee` int unsigned NOT NULL DEFAULT 0,
	`refund_pct` int unsigned NOT NULL DEFAULT 0,
	`link_item` boolean NOT NULL DEFAULT true,
	`paid` int NOT NULL DEFAULT 0,
	`refunded` int NOT NULL DEFAULT 0,
	`round` int unsigned NOT NULL DEFAULT 0,
	`max_rounds` int unsigned NOT NULL,
	`deadline_days` int unsigned NOT NULL,
	`due_at` datetime(3),
	`reminded_at` datetime(3),
	`item_id` int unsigned,
	`prerelease_url` varchar(512) NOT NULL DEFAULT '',
	`closed_at` datetime(3),
	`close_reason` varchar(512) NOT NULL DEFAULT '',
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_request_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_request_entry` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`request_id` int unsigned NOT NULL,
	`author_id` int unsigned,
	`role` enum('buyer','provider','system') NOT NULL,
	`kind` varchar(16) NOT NULL,
	`text` text NOT NULL,
	`price` int,
	`data` json,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `shop_request_entry_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `shop_request_step` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`request_id` int unsigned NOT NULL,
	`title` varchar(128) NOT NULL,
	`due_on` date,
	`status` enum('open','doing','done') NOT NULL DEFAULT 'open',
	`sort` int unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `shop_request_step_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `shop_product` ADD `rejection_fee` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `request_fee` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `planning_refund_pct` int unsigned DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `max_rounds` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `deadline_days` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `provider_id` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `prio_high_mode` enum('pct','fixed') DEFAULT 'pct' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `prio_high_value` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `prio_low_mode` enum('pct','fixed') DEFAULT 'pct' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `prio_low_value` int unsigned DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `link_item` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_request` ADD CONSTRAINT `shop_request_product_id_shop_product_id_fk` FOREIGN KEY (`product_id`) REFERENCES `shop_product`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_request` ADD CONSTRAINT `shop_request_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_request` ADD CONSTRAINT `shop_request_provider_id_member_id_fk` FOREIGN KEY (`provider_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_request` ADD CONSTRAINT `shop_request_item_id_shop_purchase_item_id_fk` FOREIGN KEY (`item_id`) REFERENCES `shop_purchase_item`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_request_entry` ADD CONSTRAINT `shop_request_entry_request_id_shop_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `shop_request`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_request_entry` ADD CONSTRAINT `shop_request_entry_author_id_member_id_fk` FOREIGN KEY (`author_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `shop_request_step` ADD CONSTRAINT `shop_request_step_request_id_shop_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `shop_request`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `shop_request_member_idx` ON `shop_request` (`member_id`,`status`);--> statement-breakpoint
CREATE INDEX `shop_request_kind_idx` ON `shop_request` (`kind`,`status`,`due_at`);--> statement-breakpoint
CREATE INDEX `shop_request_provider_idx` ON `shop_request` (`provider_id`,`status`);--> statement-breakpoint
CREATE INDEX `shop_request_entry_request_idx` ON `shop_request_entry` (`request_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `shop_request_step_request_idx` ON `shop_request_step` (`request_id`,`sort`);--> statement-breakpoint
ALTER TABLE `shop_product` ADD CONSTRAINT `shop_product_provider_id_member_id_fk` FOREIGN KEY (`provider_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;