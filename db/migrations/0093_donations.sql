CREATE TABLE `donation` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned,
	`amount` int unsigned NOT NULL,
	`fee` int unsigned NOT NULL DEFAULT 0,
	`received_on` date NOT NULL,
	`method` enum('paypal','transfer','other') NOT NULL DEFAULT 'paypal',
	`reference` varchar(64),
	`named` boolean NOT NULL DEFAULT false,
	`note` varchar(500) NOT NULL DEFAULT '',
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `donation_id` PRIMARY KEY(`id`),
	CONSTRAINT `donation_reference_uq` UNIQUE(`reference`)
);
--> statement-breakpoint
ALTER TABLE `donation` ADD CONSTRAINT `donation_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `donation` ADD CONSTRAINT `donation_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `donation_received_idx` ON `donation` (`received_on`);--> statement-breakpoint
CREATE INDEX `donation_member_idx` ON `donation` (`member_id`);