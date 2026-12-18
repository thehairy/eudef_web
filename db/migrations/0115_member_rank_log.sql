CREATE TABLE `member_rank_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`from_rank_id` int unsigned,
	`to_rank_id` int unsigned,
	`at` datetime(3) NOT NULL,
	CONSTRAINT `member_rank_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `member_rank_log` ADD CONSTRAINT `member_rank_log_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_rank_log` ADD CONSTRAINT `member_rank_log_from_rank_id_rank_id_fk` FOREIGN KEY (`from_rank_id`) REFERENCES `rank`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_rank_log` ADD CONSTRAINT `member_rank_log_to_rank_id_rank_id_fk` FOREIGN KEY (`to_rank_id`) REFERENCES `rank`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `member_rank_log_member_at_idx` ON `member_rank_log` (`member_id`,`at`);