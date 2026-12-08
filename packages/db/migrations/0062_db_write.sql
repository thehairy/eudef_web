CREATE TABLE `db_write_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`at` datetime(3) NOT NULL,
	`member_id` int unsigned,
	`connection` varchar(32) NOT NULL,
	`table_name` varchar(64) NOT NULL,
	`kind` varchar(16) NOT NULL,
	`statement` text NOT NULL,
	`reason` varchar(300) NOT NULL,
	`rows` int unsigned NOT NULL,
	`key_columns` json NOT NULL,
	`before` json NOT NULL,
	`after` json NOT NULL,
	`undo_of` bigint unsigned,
	`undone_at` datetime(3),
	`undone_by_id` int unsigned,
	CONSTRAINT `db_write_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `db_write_log` ADD CONSTRAINT `db_write_log_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `db_write_log` ADD CONSTRAINT `db_write_log_undone_by_id_member_id_fk` FOREIGN KEY (`undone_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `db_write_log_at_idx` ON `db_write_log` (`at`);