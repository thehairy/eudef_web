CREATE TABLE `mission_plan` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`day` date NOT NULL,
	`start_time` varchar(5) NOT NULL DEFAULT '19:00',
	`end_time` varchar(5) NOT NULL DEFAULT '23:00',
	`type` enum('main_event','off_duty','drill','training') NOT NULL,
	`title` varchar(128) NOT NULL,
	`main_zeus_id` int unsigned,
	`builder_id` int unsigned,
	`map_id` int unsigned,
	`map_name` varchar(128) NOT NULL DEFAULT '',
	`loadout_id` int unsigned,
	`comment` varchar(1000) NOT NULL DEFAULT '',
	`status` enum('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
	`status_note` varchar(500) NOT NULL DEFAULT '',
	`decided_by_id` int unsigned,
	`decided_at` datetime(3),
	`mission_id` int unsigned,
	`change_kind` enum('move','swap'),
	`change_day` date,
	`change_start` varchar(5),
	`change_end` varchar(5),
	`change_swap_id` int unsigned,
	`change_by_id` int unsigned,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `mission_plan_id` PRIMARY KEY(`id`),
	CONSTRAINT `mission_plan_mission_uq` UNIQUE(`mission_id`)
);
--> statement-breakpoint
CREATE TABLE `mission_plan_block` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`day` date NOT NULL,
	`label` varchar(64) NOT NULL,
	`note` varchar(256) NOT NULL DEFAULT '',
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `mission_plan_block_id` PRIMARY KEY(`id`),
	CONSTRAINT `mission_plan_block_day_uq` UNIQUE(`day`)
);
--> statement-breakpoint
CREATE TABLE `mission_plan_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`plan_id` int unsigned NOT NULL,
	`actor_id` int unsigned,
	`text` varchar(300) NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `mission_plan_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_main_zeus_id_member_id_fk` FOREIGN KEY (`main_zeus_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_builder_id_member_id_fk` FOREIGN KEY (`builder_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_map_id_catalog_map_id_fk` FOREIGN KEY (`map_id`) REFERENCES `catalog_map`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_loadout_id_catalog_loadout_id_fk` FOREIGN KEY (`loadout_id`) REFERENCES `catalog_loadout`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_change_swap_id_mission_plan_id_fk` FOREIGN KEY (`change_swap_id`) REFERENCES `mission_plan`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_change_by_id_member_id_fk` FOREIGN KEY (`change_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan` ADD CONSTRAINT `mission_plan_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan_block` ADD CONSTRAINT `mission_plan_block_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan_log` ADD CONSTRAINT `mission_plan_log_plan_id_mission_plan_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `mission_plan`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_plan_log` ADD CONSTRAINT `mission_plan_log_actor_id_member_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `mission_plan_day_idx` ON `mission_plan` (`day`);--> statement-breakpoint
CREATE INDEX `mission_plan_zeus_idx` ON `mission_plan` (`main_zeus_id`);--> statement-breakpoint
CREATE INDEX `mission_plan_log_plan_idx` ON `mission_plan_log` (`plan_id`,`at`);