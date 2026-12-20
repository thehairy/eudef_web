CREATE TABLE `skilltree_link` (
	`member_id` int unsigned NOT NULL,
	`username` varchar(128) NOT NULL,
	`requested_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`confirmed_at` datetime(3),
	`confirmed_by_id` int unsigned,
	CONSTRAINT `skilltree_link_member_id` PRIMARY KEY(`member_id`),
	CONSTRAINT `skilltree_link_username_uq` UNIQUE(`username`)
);
--> statement-breakpoint
ALTER TABLE `skilltree_link` ADD CONSTRAINT `skilltree_link_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `skilltree_link` ADD CONSTRAINT `skilltree_link_confirmed_by_id_member_id_fk` FOREIGN KEY (`confirmed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;