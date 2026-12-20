CREATE TABLE `mission_skill` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`lms_project_id` varchar(128) NOT NULL,
	`lms_skill_id` varchar(128) NOT NULL,
	`lms_name` varchar(256) NOT NULL DEFAULT '',
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `mission_skill_id` PRIMARY KEY(`id`),
	CONSTRAINT `mission_skill_uq` UNIQUE(`mission_id`,`lms_project_id`,`lms_skill_id`)
);
--> statement-breakpoint
CREATE TABLE `mission_skill_pass` (
	`skill_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`by_id` int unsigned,
	`passed_at` datetime(3) NOT NULL,
	`status` enum('pending','ok','approval','error') NOT NULL DEFAULT 'pending',
	`detail` varchar(512) NOT NULL DEFAULT '',
	`tries` smallint unsigned NOT NULL DEFAULT 0,
	`next_try_at` datetime(3),
	`reported_at` datetime(3),
	CONSTRAINT `mission_skill_pass_skill_id_member_id_pk` PRIMARY KEY(`skill_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `mission_skill` ADD CONSTRAINT `mission_skill_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_skill_pass` ADD CONSTRAINT `mission_skill_pass_skill_id_mission_skill_id_fk` FOREIGN KEY (`skill_id`) REFERENCES `mission_skill`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_skill_pass` ADD CONSTRAINT `mission_skill_pass_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_skill_pass` ADD CONSTRAINT `mission_skill_pass_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `mission_skill_pass_member_idx` ON `mission_skill_pass` (`member_id`);