CREATE TABLE `operation_signup` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`operation_id` int unsigned NOT NULL,
	`member_id` int unsigned,
	`display_name` varchar(64) NOT NULL DEFAULT '',
	`status` enum('yes','later','no','reserve','leave') NOT NULL,
	`comment` varchar(512) NOT NULL DEFAULT '',
	CONSTRAINT `operation_signup_id` PRIMARY KEY(`id`),
	CONSTRAINT `operation_signup_operation_member_uq` UNIQUE(`operation_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `record_entry` ADD `import_ref` varchar(64);--> statement-breakpoint
ALTER TABLE `operation` ADD `builder_id` int unsigned;--> statement-breakpoint
ALTER TABLE `operation` ADD `builder_name` varchar(64) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `record_entry` ADD CONSTRAINT `record_entry_import_ref_uq` UNIQUE(`import_ref`);--> statement-breakpoint
ALTER TABLE `operation_signup` ADD CONSTRAINT `operation_signup_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `operation_signup` ADD CONSTRAINT `operation_signup_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `operation_signup_member_idx` ON `operation_signup` (`member_id`);--> statement-breakpoint
ALTER TABLE `operation` ADD CONSTRAINT `operation_builder_id_member_id_fk` FOREIGN KEY (`builder_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;