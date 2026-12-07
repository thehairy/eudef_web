CREATE TABLE `status_notice` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('maintenance','incident','info') NOT NULL,
	`title` varchar(160) NOT NULL,
	`body` text NOT NULL,
	`services` json NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3),
	`resolved_at` datetime(3),
	`auto` boolean NOT NULL DEFAULT false,
	`discord_post` boolean NOT NULL DEFAULT false,
	`discord_started_at` datetime(3),
	`discord_ended_at` datetime(3),
	`notify_all` boolean NOT NULL DEFAULT false,
	`notified_at` datetime(3),
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `status_notice_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `status_notice_update` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`notice_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL,
	`text` varchar(1000) NOT NULL,
	`author_id` int unsigned,
	CONSTRAINT `status_notice_update_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `status_sample` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`service` varchar(32) NOT NULL,
	`at` datetime(3) NOT NULL,
	`state` enum('ok','slow','down','maint','off','unknown') NOT NULL,
	`latency_ms` int unsigned,
	CONSTRAINT `status_sample_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `status_service` (
	`key` varchar(32) NOT NULL,
	`state` enum('ok','slow','down','maint','off','unknown') NOT NULL DEFAULT 'unknown',
	`fail_count` int unsigned NOT NULL DEFAULT 0,
	`since` datetime(3) NOT NULL,
	`checked_at` datetime(3),
	`last_ok_at` datetime(3),
	`latency_ms` int unsigned,
	`info` json,
	`error` varchar(500),
	`notice_id` int unsigned,
	CONSTRAINT `status_service_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
ALTER TABLE `status_notice` ADD CONSTRAINT `status_notice_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `status_notice_update` ADD CONSTRAINT `status_notice_update_notice_id_status_notice_id_fk` FOREIGN KEY (`notice_id`) REFERENCES `status_notice`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `status_notice_update` ADD CONSTRAINT `status_notice_update_author_id_member_id_fk` FOREIGN KEY (`author_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `status_notice_starts_idx` ON `status_notice` (`starts_at`);--> statement-breakpoint
CREATE INDEX `status_notice_update_notice_idx` ON `status_notice_update` (`notice_id`);--> statement-breakpoint
CREATE INDEX `status_sample_service_at_idx` ON `status_sample` (`service`,`at`);--> statement-breakpoint
CREATE INDEX `status_sample_at_idx` ON `status_sample` (`at`);