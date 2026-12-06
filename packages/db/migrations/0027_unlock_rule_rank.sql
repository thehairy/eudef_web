CREATE TABLE `unlock_rule_rank` (
	`rule_id` int unsigned NOT NULL,
	`rank_id` int unsigned NOT NULL,
	CONSTRAINT `unlock_rule_rank_rule_id_rank_id_pk` PRIMARY KEY(`rule_id`,`rank_id`)
);
--> statement-breakpoint
ALTER TABLE `unlock_rule` MODIFY COLUMN `if_role_id` int unsigned;--> statement-breakpoint
ALTER TABLE `unlock_rule` ADD `rank_mode` enum('and','or') DEFAULT 'and' NOT NULL;--> statement-breakpoint
ALTER TABLE `unlock_rule_rank` ADD CONSTRAINT `unlock_rule_rank_rule_id_unlock_rule_id_fk` FOREIGN KEY (`rule_id`) REFERENCES `unlock_rule`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule_rank` ADD CONSTRAINT `unlock_rule_rank_rank_id_rank_id_fk` FOREIGN KEY (`rank_id`) REFERENCES `rank`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `unlock_rule_rank_rank_idx` ON `unlock_rule_rank` (`rank_id`);