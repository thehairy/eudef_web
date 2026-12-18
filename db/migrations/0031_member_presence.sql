CREATE TABLE `member_presence` (
	`member_id` int unsigned NOT NULL,
	`last_seen_at` datetime(3) NOT NULL,
	`last_active_at` datetime(3),
	CONSTRAINT `member_presence_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
ALTER TABLE `member_presence` ADD CONSTRAINT `member_presence_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;