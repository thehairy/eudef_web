CREATE TABLE `github_pull_review` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`number` int unsigned NOT NULL,
	`verdict` enum('tested','broken') NOT NULL,
	`comment` varchar(2000) NOT NULL DEFAULT '',
	`head_sha` varchar(40) NOT NULL,
	`member_id` int unsigned,
	`wish_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `github_pull_review_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `github_pull_review` ADD CONSTRAINT `github_pull_review_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `github_pull_review` ADD CONSTRAINT `github_pull_review_wish_id_portal_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `portal_wish`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `github_pull_review_number_idx` ON `github_pull_review` (`number`,`created_at`);