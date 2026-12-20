CREATE TABLE `db_query_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`at` datetime(3) NOT NULL,
	`member_id` int unsigned,
	`connection` varchar(32) NOT NULL,
	`kind` varchar(16) NOT NULL,
	`statement` text NOT NULL,
	`table_name` varchar(64),
	`rows` int unsigned,
	`duration_ms` int unsigned,
	`note` varchar(500),
	CONSTRAINT `db_query_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `db_saved_query` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`statement` text NOT NULL,
	`connection` varchar(32) NOT NULL DEFAULT 'portal',
	`shared` boolean NOT NULL DEFAULT false,
	`member_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `db_saved_query_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `db_query_log` ADD CONSTRAINT `db_query_log_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `db_saved_query` ADD CONSTRAINT `db_saved_query_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `db_query_log_at_idx` ON `db_query_log` (`at`);--> statement-breakpoint
CREATE INDEX `db_query_log_member_idx` ON `db_query_log` (`member_id`,`at`);