CREATE TABLE `ts_client` (
	`uid` varchar(64) NOT NULL,
	`cldbid` int unsigned NOT NULL,
	`applied` json NOT NULL,
	`applied_at` datetime(3),
	`last_error` text,
	CONSTRAINT `ts_client_uid` PRIMARY KEY(`uid`)
);
--> statement-breakpoint
CREATE TABLE `ts_verification` (
	`member_id` int unsigned NOT NULL,
	`uid` varchar(64) NOT NULL,
	`cldbid` int unsigned NOT NULL,
	`nickname` varchar(128) NOT NULL,
	`code_hash` varchar(64) NOT NULL,
	`attempts` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`expires_at` datetime(3) NOT NULL,
	CONSTRAINT `ts_verification_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
ALTER TABLE `ts_verification` ADD CONSTRAINT `ts_verification_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;