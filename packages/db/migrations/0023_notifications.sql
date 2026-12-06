CREATE TABLE `notification` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('announcement','system','welcome') NOT NULL,
	`title` varchar(160) NOT NULL,
	`body` text NOT NULL,
	`link` varchar(255),
	`requires_ack` boolean NOT NULL DEFAULT false,
	`broadcast` boolean NOT NULL DEFAULT false,
	`dedupe_key` varchar(96),
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`withdrawn_at` datetime(3),
	CONSTRAINT `notification_id` PRIMARY KEY(`id`),
	CONSTRAINT `notification_dedupe_uq` UNIQUE(`dedupe_key`)
);
--> statement-breakpoint
CREATE TABLE `notification_receipt` (
	`notification_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`read_at` datetime(3),
	`ack_at` datetime(3),
	CONSTRAINT `notification_receipt_notification_id_member_id_pk` PRIMARY KEY(`notification_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `notification` ADD CONSTRAINT `notification_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_receipt` ADD CONSTRAINT `notification_receipt_notification_id_notification_id_fk` FOREIGN KEY (`notification_id`) REFERENCES `notification`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_receipt` ADD CONSTRAINT `notification_receipt_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `notification_created_idx` ON `notification` (`created_at`);--> statement-breakpoint
CREATE INDEX `notification_receipt_member_idx` ON `notification_receipt` (`member_id`,`read_at`);