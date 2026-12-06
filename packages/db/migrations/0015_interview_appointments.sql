CREATE TABLE `interview_availability` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`weekday` tinyint unsigned NOT NULL,
	`start_minute` smallint unsigned NOT NULL,
	`end_minute` smallint unsigned NOT NULL,
	CONSTRAINT `interview_availability_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `interview_block` (
	`member_id` int unsigned NOT NULL,
	`day` date NOT NULL,
	CONSTRAINT `interview_block_member_id_day_pk` PRIMARY KEY(`member_id`,`day`)
);
--> statement-breakpoint
CREATE TABLE `interview_option` (
	`request_id` int unsigned NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	CONSTRAINT `interview_option_request_id_starts_at_pk` PRIMARY KEY(`request_id`,`starts_at`)
);
--> statement-breakpoint
CREATE TABLE `interview_request` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`discord_id` varchar(32) NOT NULL,
	`discord_name` varchar(128) NOT NULL,
	`note` varchar(500) NOT NULL DEFAULT '',
	`status` enum('open','scheduled','declined','cancelled') NOT NULL DEFAULT 'open',
	`scheduled_at` datetime(3),
	`interviewer_id` int unsigned,
	`closed_by_id` int unsigned,
	`closed_by_candidate` boolean NOT NULL DEFAULT false,
	`reason` varchar(500) NOT NULL DEFAULT '',
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `interview_request_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `interview_availability` ADD CONSTRAINT `interview_availability_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `interview_block` ADD CONSTRAINT `interview_block_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `interview_option` ADD CONSTRAINT `interview_option_request_id_interview_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `interview_request`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `interview_request` ADD CONSTRAINT `interview_request_interviewer_id_member_id_fk` FOREIGN KEY (`interviewer_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `interview_request` ADD CONSTRAINT `interview_request_closed_by_id_member_id_fk` FOREIGN KEY (`closed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `interview_availability_member_idx` ON `interview_availability` (`member_id`);--> statement-breakpoint
CREATE INDEX `interview_request_discord_idx` ON `interview_request` (`discord_id`);--> statement-breakpoint
CREATE INDEX `interview_request_status_idx` ON `interview_request` (`status`,`scheduled_at`);