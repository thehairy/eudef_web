ALTER TABLE `shop_purchase_item` ADD `granted_by_id` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD `grant_note` varchar(512) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD CONSTRAINT `shop_purchase_item_granted_by_id_member_id_fk` FOREIGN KEY (`granted_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;