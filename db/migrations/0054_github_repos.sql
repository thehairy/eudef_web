CREATE TABLE `github_change` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`repo_id` int unsigned NOT NULL,
	`ref` varchar(40) NOT NULL,
	`kind` enum('pull','commit') NOT NULL,
	`title` varchar(255) NOT NULL,
	`author` varchar(64) NOT NULL,
	`url` varchar(255) NOT NULL,
	`merged_at` datetime(3) NOT NULL,
	`suggestion` varchar(2000) NOT NULL,
	`type` enum('new','improved','fixed','removed') NOT NULL,
	`area` varchar(40) NOT NULL,
	`visibility` enum('all','admin','superuser') NOT NULL,
	`from_section` boolean NOT NULL DEFAULT false,
	`status` enum('open','taken','internal') NOT NULL DEFAULT 'open',
	`live` boolean NOT NULL DEFAULT false,
	`entry_id` int unsigned,
	`decided_by_id` int unsigned,
	`decided_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `github_change_id` PRIMARY KEY(`id`),
	CONSTRAINT `github_change_ref_uq` UNIQUE(`repo_id`,`ref`)
);
--> statement-breakpoint
CREATE TABLE `github_repo` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`repo` varchar(140) NOT NULL,
	`theme` varchar(40) NOT NULL,
	`color` enum('blau','gruen','lila','tuerkis','rosa','gelb') NOT NULL DEFAULT 'tuerkis',
	`source` enum('pulls','commits') NOT NULL DEFAULT 'pulls',
	`branch` varchar(100) NOT NULL DEFAULT 'main',
	`release_branch` varchar(100) NOT NULL DEFAULT '',
	`inbox` boolean NOT NULL DEFAULT false,
	`area` varchar(40) NOT NULL DEFAULT '',
	`visibility` enum('all','admin','superuser') NOT NULL DEFAULT 'all',
	`token` varchar(600),
	`position` smallint unsigned NOT NULL DEFAULT 0,
	`inbox_since` datetime(3) NOT NULL,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `github_repo_id` PRIMARY KEY(`id`),
	CONSTRAINT `github_repo_repo_uq` UNIQUE(`repo`)
);
--> statement-breakpoint
ALTER TABLE `github_change` ADD CONSTRAINT `github_change_repo_id_github_repo_id_fk` FOREIGN KEY (`repo_id`) REFERENCES `github_repo`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `github_change` ADD CONSTRAINT `github_change_entry_id_changelog_entry_id_fk` FOREIGN KEY (`entry_id`) REFERENCES `changelog_entry`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `github_change` ADD CONSTRAINT `github_change_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `github_repo` ADD CONSTRAINT `github_repo_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `github_change_status_idx` ON `github_change` (`status`,`merged_at`);