ALTER TABLE `aar` ADD `factor_request` decimal(5,3);--> statement-breakpoint
ALTER TABLE `aar` ADD `factor_status` enum('pending','approved','rejected');--> statement-breakpoint
ALTER TABLE `aar` ADD `factor_decided_by_id` int unsigned;--> statement-breakpoint
ALTER TABLE `aar` ADD `factor_decided_at` datetime(3);--> statement-breakpoint
ALTER TABLE `aar` ADD `factor_decision_reason` varchar(512) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `aar` ADD CONSTRAINT `aar_factor_decided_by_id_member_id_fk` FOREIGN KEY (`factor_decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;