CREATE TABLE `credit_deposit` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`amount` int unsigned NOT NULL,
	`days` int unsigned NOT NULL,
	`rate_bp` int unsigned NOT NULL,
	`base_bp` int unsigned NOT NULL,
	`source` varchar(8) NOT NULL,
	`value_bp` int unsigned,
	`interest` int unsigned NOT NULL,
	`fee` int unsigned NOT NULL DEFAULT 0,
	`started_on` date NOT NULL,
	`due_on` date NOT NULL,
	`status` enum('open','paid','early') NOT NULL DEFAULT 'open',
	`renew` boolean NOT NULL DEFAULT false,
	`prev_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`ended_at` datetime(3),
	CONSTRAINT `credit_deposit_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `credit_deposit` ADD CONSTRAINT `credit_deposit_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `credit_deposit_member_idx` ON `credit_deposit` (`member_id`,`status`);--> statement-breakpoint
CREATE INDEX `credit_deposit_due_idx` ON `credit_deposit` (`status`,`due_on`);