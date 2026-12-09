CREATE TABLE `slot_guest` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`slot_id` int unsigned NOT NULL,
	`name` varchar(64) NOT NULL,
	`assigned_by_id` int unsigned,
	`assigned_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `slot_guest_id` PRIMARY KEY(`id`),
	CONSTRAINT `slot_guest_slot_uq` UNIQUE(`slot_id`)
);
--> statement-breakpoint
ALTER TABLE `mission` ADD `approval_note` varchar(1000) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `mission` ADD `approval_note_by_id` int unsigned;--> statement-breakpoint
ALTER TABLE `slot_guest` ADD CONSTRAINT `slot_guest_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_guest` ADD CONSTRAINT `slot_guest_slot_id_slot_id_fk` FOREIGN KEY (`slot_id`) REFERENCES `slot`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_guest` ADD CONSTRAINT `slot_guest_assigned_by_id_member_id_fk` FOREIGN KEY (`assigned_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `slot_guest_mission_idx` ON `slot_guest` (`mission_id`);--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_approval_note_by_id_member_id_fk` FOREIGN KEY (`approval_note_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;