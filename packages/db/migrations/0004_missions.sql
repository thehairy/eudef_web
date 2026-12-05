CREATE TABLE `mission_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`kind` enum('slots_changed','approved','rejected','reset','briefing','details','announcement','published') NOT NULL,
	`text` text NOT NULL,
	`items` json,
	`actor_id` int unsigned,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `mission_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `slot_log` MODIFY COLUMN `action` enum('take','leave','displaced','take_over','zeus_assign','zeus_remove','random','slot_changed','no_unlock','auto','zeus_confirm') NOT NULL;--> statement-breakpoint
ALTER TABLE `slot_log` ADD `previous_member_id` int unsigned;--> statement-breakpoint
ALTER TABLE `mission_log` ADD CONSTRAINT `mission_log_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_log` ADD CONSTRAINT `mission_log_actor_id_member_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `mission_log_mission_at_idx` ON `mission_log` (`mission_id`,`at`);--> statement-breakpoint
ALTER TABLE `slot_log` ADD CONSTRAINT `slot_log_previous_member_id_member_id_fk` FOREIGN KEY (`previous_member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;