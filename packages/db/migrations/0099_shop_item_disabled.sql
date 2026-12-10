ALTER TABLE `shop_purchase_item` ADD `disabled_at` datetime(3);--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD `disabled_note` varchar(512) DEFAULT '' NOT NULL;