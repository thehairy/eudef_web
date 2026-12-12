ALTER TABLE `shop_cart_item` ADD `period_days` int unsigned;--> statement-breakpoint
ALTER TABLE `shop_product` ADD `period_options` json;--> statement-breakpoint
ALTER TABLE `shop_purchase_item` ADD `period_days` int unsigned;