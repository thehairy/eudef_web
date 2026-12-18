ALTER TABLE `member` ADD `activity_exempt_at` datetime(3);--> statement-breakpoint
ALTER TABLE `member` ADD `activity_exempt_reason` varchar(255) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `member` ADD `activity_exempt_by_id` int unsigned;--> statement-breakpoint
ALTER TABLE `member` ADD CONSTRAINT `member_activity_exempt_by_id_member_id_fk` FOREIGN KEY (`activity_exempt_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;