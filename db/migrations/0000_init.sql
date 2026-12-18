CREATE TABLE `account_setting` (
	`member_id` int unsigned NOT NULL,
	`notify_missions` boolean NOT NULL DEFAULT true,
	`notify_slot` boolean NOT NULL DEFAULT true,
	`notify_feedback` boolean NOT NULL DEFAULT true,
	`notify_promotion` boolean NOT NULL DEFAULT true,
	`accent` enum('blue','olive','amber') NOT NULL DEFAULT 'blue',
	`slot_view` enum('tiles','list') NOT NULL DEFAULT 'tiles',
	CONSTRAINT `account_setting_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
CREATE TABLE `deletion_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`by_id` int unsigned,
	`alias` varchar(64) NOT NULL,
	`request_id` int unsigned,
	`replaced_texts` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `deletion_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `deletion_request` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned,
	`requested_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`status` enum('open','withdrawn','done') NOT NULL DEFAULT 'open',
	`done_at` datetime(3),
	`done_by_id` int unsigned,
	CONSTRAINT `deletion_request_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `login_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`device` varchar(255) NOT NULL DEFAULT '',
	`ip` varchar(45),
	CONSTRAINT `login_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id_hash` varchar(64) NOT NULL,
	`member_id` int unsigned NOT NULL,
	`device` varchar(255) NOT NULL DEFAULT '',
	`ip` varchar(45) NOT NULL DEFAULT '',
	`persistent` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`last_seen_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`expires_at` datetime(3) NOT NULL,
	`revoked_at` datetime(3),
	CONSTRAINT `session_id_hash` PRIMARY KEY(`id_hash`)
);
--> statement-breakpoint
CREATE TABLE `catalog_dlc` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(64) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `catalog_dlc_id` PRIMARY KEY(`id`),
	CONSTRAINT `catalog_dlc_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `catalog_loadout` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `catalog_loadout_id` PRIMARY KEY(`id`),
	CONSTRAINT `catalog_loadout_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `catalog_map` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(64) NOT NULL,
	`biome` varchar(16) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `catalog_map_id` PRIMARY KEY(`id`),
	CONSTRAINT `catalog_map_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `catalog_radio` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(64) NOT NULL,
	`is_default` boolean NOT NULL DEFAULT false,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `catalog_radio_id` PRIMARY KEY(`id`),
	CONSTRAINT `catalog_radio_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `changelog_entry` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`date` date NOT NULL,
	`title` varchar(255) NOT NULL,
	`tags` json NOT NULL,
	`items` json NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `changelog_entry_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `modset` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`version` varchar(32) NOT NULL,
	`core_name` varchar(128) NOT NULL,
	`additional_name` varchar(128) NOT NULL,
	`updated_on` date,
	`updated_by_id` int unsigned,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `modset_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `modset_group` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`exactly_one` boolean NOT NULL DEFAULT false,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `modset_group_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `modset_item` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('core','dlc') NOT NULL,
	`name` varchar(255) NOT NULL,
	`workshop_id` varchar(32),
	`steam_app_id` varchar(32),
	`compat_name` varchar(255),
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `modset_item_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `modset_option` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`group_id` int unsigned NOT NULL,
	`name` varchar(255) NOT NULL,
	`workshop_id` varchar(32),
	`description` text,
	`dependencies` json,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `modset_option_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `setting` (
	`key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_by_id` int unsigned,
	CONSTRAINT `setting_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `absence` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`aar_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`status` enum('unexcused','excused','open') NOT NULL,
	`reason` varchar(512) NOT NULL DEFAULT '',
	`role_id` int unsigned,
	`role_label` varchar(128) NOT NULL DEFAULT '',
	`kind` enum('slot','drill') NOT NULL,
	`by_id` int unsigned,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `absence_id` PRIMARY KEY(`id`),
	CONSTRAINT `absence_aar_member_uq` UNIQUE(`aar_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `absence_ack` (
	`member_id` int unsigned NOT NULL,
	`signature` varchar(128) NOT NULL,
	`acked_by_id` int unsigned,
	`acked_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `absence_ack_member_id_signature_pk` PRIMARY KEY(`member_id`,`signature`)
);
--> statement-breakpoint
CREATE TABLE `mission_feedback` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`aar_id` int unsigned NOT NULL,
	`member_id` int unsigned,
	`rating_mission` tinyint unsigned NOT NULL,
	`rating_zeus` tinyint unsigned,
	`rating_team` tinyint unsigned NOT NULL,
	`rating_lead` tinyint unsigned NOT NULL,
	`best_member_id` int unsigned,
	`best_reason` varchar(512) NOT NULL DEFAULT '',
	`worst_member_id` int unsigned,
	`worst_reason` varchar(512) NOT NULL DEFAULT '',
	`comment_good` text,
	`comment_change` text,
	`comment_other` text,
	`as_zeus` boolean NOT NULL DEFAULT false,
	`held` boolean NOT NULL DEFAULT false,
	`submitted_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`edited_at` datetime(3),
	CONSTRAINT `mission_feedback_id` PRIMARY KEY(`id`),
	CONSTRAINT `mission_feedback_aar_member_uq` UNIQUE(`aar_id`,`member_id`),
	CONSTRAINT `mission_feedback_rating_chk` CHECK(`mission_feedback`.`rating_mission` BETWEEN 1 AND 5 AND `mission_feedback`.`rating_team` BETWEEN 1 AND 5 AND `mission_feedback`.`rating_lead` BETWEEN 1 AND 5 AND (`mission_feedback`.`rating_zeus` IS NULL OR `mission_feedback`.`rating_zeus` BETWEEN 1 AND 5))
);
--> statement-breakpoint
CREATE TABLE `person_feedback` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`to_member_id` int unsigned NOT NULL,
	`from_member_id` int unsigned,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`kind` enum('praise','criticism') NOT NULL,
	`text` text NOT NULL,
	`aar_id` int unsigned,
	`mission_title` varchar(255) NOT NULL DEFAULT '',
	CONSTRAINT `person_feedback_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `discord_claim` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`discord_id` varchar(64) NOT NULL,
	`discord_name` varchar(128) NOT NULL,
	`requested_callsign` varchar(64) NOT NULL,
	`member_id` int unsigned,
	`status` enum('open','accepted','rejected') NOT NULL DEFAULT 'open',
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`decided_by_id` int unsigned,
	`decided_at` datetime(3),
	CONSTRAINT `discord_claim_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `external_identity` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`provider` enum('discord','teamspeak') NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`display_name` varchar(128) NOT NULL DEFAULT '',
	`via` varchar(64) NOT NULL DEFAULT '',
	`linked_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `external_identity_id` PRIMARY KEY(`id`),
	CONSTRAINT `external_identity_provider_external_uq` UNIQUE(`provider`,`external_id`),
	CONSTRAINT `external_identity_member_provider_uq` UNIQUE(`member_id`,`provider`)
);
--> statement-breakpoint
CREATE TABLE `import_alias` (
	`alias` varchar(128) NOT NULL,
	`member_id` int unsigned,
	`note` varchar(255) NOT NULL DEFAULT '',
	CONSTRAINT `import_alias_alias` PRIMARY KEY(`alias`)
);
--> statement-breakpoint
CREATE TABLE `leave_request` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`from_on` date,
	`to_on` date,
	`reason` varchar(255) NOT NULL DEFAULT '',
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`requested_at` datetime(3),
	`decided_by_id` int unsigned,
	`decided_at` datetime(3),
	CONSTRAINT `leave_request_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `member` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`callsign` varchar(64) NOT NULL,
	`kind` enum('person','placeholder') NOT NULL DEFAULT 'person',
	`career_id` int unsigned,
	`rank_id` int unsigned,
	`org_unit_id` int unsigned,
	`is_superuser` boolean NOT NULL DEFAULT false,
	`joined_on` date,
	`last_promotion_on` date,
	`last_active_on` date,
	`discharged_on` date,
	`discharge_reason` text,
	`discharged_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `member_id` PRIMARY KEY(`id`),
	CONSTRAINT `member_callsign_uq` UNIQUE(`callsign`)
);
--> statement-breakpoint
CREATE TABLE `member_post` (
	`member_id` int unsigned NOT NULL,
	`post_id` int unsigned NOT NULL,
	`since` date,
	CONSTRAINT `member_post_member_id_post_id_pk` PRIMARY KEY(`member_id`,`post_id`)
);
--> statement-breakpoint
CREATE TABLE `note` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`by_id` int unsigned,
	`text` text NOT NULL,
	CONSTRAINT `note_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `onboarding` (
	`member_id` int unsigned NOT NULL,
	`started_on` date NOT NULL,
	`started_by_id` int unsigned,
	`discord_name` varchar(128) NOT NULL DEFAULT '',
	`recruited_by` varchar(128) NOT NULL DEFAULT '',
	`completed_at` datetime(3),
	CONSTRAINT `onboarding_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
CREATE TABLE `onboarding_progress` (
	`member_id` int unsigned NOT NULL,
	`step_id` int unsigned NOT NULL,
	`done_on` date NOT NULL,
	`done_by_id` int unsigned,
	CONSTRAINT `onboarding_progress_member_id_step_id_pk` PRIMARY KEY(`member_id`,`step_id`)
);
--> statement-breakpoint
CREATE TABLE `record_entry` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`date` date NOT NULL,
	`kind` enum('EINTRITT','BEFÖRDERUNG','DEGRADIERUNG','LAUFBAHN','DIENSTPOSTEN','DISCORD','FEHLEN','SANKTION','ENTLASSUNG','WIEDERAUFNAHME','SONSTIGES') NOT NULL,
	`text` text NOT NULL,
	`by_id` int unsigned,
	`by_name` varchar(128) NOT NULL DEFAULT '',
	`comment` text,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `record_entry_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `record_fix` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`record_entry_id` int unsigned,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`by_id` int unsigned,
	`text` text NOT NULL,
	CONSTRAINT `record_fix_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `briefing` (
	`mission_id` int unsigned NOT NULL,
	`data` json NOT NULL,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_by_id` int unsigned,
	CONSTRAINT `briefing_mission_id` PRIMARY KEY(`mission_id`)
);
--> statement-breakpoint
CREATE TABLE `dlc_confirmation` (
	`mission_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`dlc_id` int unsigned NOT NULL,
	`confirmed_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `dlc_confirmation_mission_id_member_id_dlc_id_pk` PRIMARY KEY(`mission_id`,`member_id`,`dlc_id`)
);
--> statement-breakpoint
CREATE TABLE `drill_absence_request` (
	`mission_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`reason` varchar(512) NOT NULL DEFAULT '',
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`requested_by_id` int unsigned,
	`requested_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`decided_by_id` int unsigned,
	`decided_at` datetime(3),
	`decision_reason` varchar(512) NOT NULL DEFAULT '',
	CONSTRAINT `drill_absence_request_mission_id_member_id_pk` PRIMARY KEY(`mission_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `mission` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`event_no` int,
	`type` enum('main_event','off_duty','drill','training') NOT NULL,
	`status` enum('draft','pending_approval','rejected','published','ended','cancelled') NOT NULL DEFAULT 'draft',
	`title` varchar(255) NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3) NOT NULL,
	`map_id` int unsigned,
	`map_name` varchar(128) NOT NULL DEFAULT '',
	`loadout_id` int unsigned,
	`builder_id` int unsigned,
	`created_by_id` int unsigned,
	`signup_opens_at` datetime(3),
	`published_at` datetime(3),
	`limits_overridden` boolean NOT NULL DEFAULT false,
	`source_team_set_id` int unsigned,
	`changed_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `mission_id` PRIMARY KEY(`id`),
	CONSTRAINT `mission_eventNo_unique` UNIQUE(`event_no`)
);
--> statement-breakpoint
CREATE TABLE `mission_approval` (
	`mission_id` int unsigned NOT NULL,
	`snapshot` json NOT NULL,
	`approved_keys` json NOT NULL,
	`approved_by_id` int unsigned,
	`approved_at` datetime(3),
	CONSTRAINT `mission_approval_mission_id` PRIMARY KEY(`mission_id`)
);
--> statement-breakpoint
CREATE TABLE `mission_dlc` (
	`mission_id` int unsigned NOT NULL,
	`dlc_id` int unsigned NOT NULL,
	CONSTRAINT `mission_dlc_mission_id_dlc_id_pk` PRIMARY KEY(`mission_id`,`dlc_id`)
);
--> statement-breakpoint
CREATE TABLE `mission_rejection` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`reason` text NOT NULL,
	`rejected_by_id` int unsigned,
	`rejected_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`seen_at` datetime(3),
	CONSTRAINT `mission_rejection_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `mission_training` (
	`mission_id` int unsigned NOT NULL,
	`area_id` int unsigned NOT NULL,
	`trainer_id` int unsigned,
	`contents` json NOT NULL,
	CONSTRAINT `mission_training_mission_id` PRIMARY KEY(`mission_id`)
);
--> statement-breakpoint
CREATE TABLE `mission_uptier` (
	`mission_id` int unsigned NOT NULL,
	`stage` tinyint unsigned NOT NULL,
	`at` datetime(3) NOT NULL,
	CONSTRAINT `mission_uptier_mission_id_stage_pk` PRIMARY KEY(`mission_id`,`stage`)
);
--> statement-breakpoint
CREATE TABLE `mission_zeus` (
	`mission_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`position` tinyint unsigned NOT NULL,
	CONSTRAINT `mission_zeus_mission_id_member_id_pk` PRIMARY KEY(`mission_id`,`member_id`),
	CONSTRAINT `mission_zeus_position_uq` UNIQUE(`mission_id`,`position`)
);
--> statement-breakpoint
CREATE TABLE `signup` (
	`mission_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`status` enum('yes','later','no','reserve','leave') NOT NULL,
	`comment` varchar(512) NOT NULL DEFAULT '',
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `signup_mission_id_member_id_pk` PRIMARY KEY(`mission_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `slot_assignment` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`slot_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`assigned_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`assigned_by_id` int unsigned,
	`zeus_confirmed_at` datetime(3),
	`zeus_confirmed_by_id` int unsigned,
	`random` boolean NOT NULL DEFAULT false,
	CONSTRAINT `slot_assignment_id` PRIMARY KEY(`id`),
	CONSTRAINT `slot_assignment_slot_uq` UNIQUE(`slot_id`),
	CONSTRAINT `slot_assignment_mission_member_uq` UNIQUE(`mission_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `slot_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`slot_id` int unsigned,
	`member_id` int unsigned,
	`action` enum('take','leave','displaced','take_over','zeus_assign','zeus_remove','random','slot_changed') NOT NULL,
	`actor_id` int unsigned,
	`label` varchar(255) NOT NULL DEFAULT '',
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `slot_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `aar` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`operation_id` int unsigned NOT NULL,
	`status` enum('draft','final') NOT NULL DEFAULT 'draft',
	`summary` text,
	`credit_start` datetime(3),
	`credit_end` datetime(3),
	`credit_factor` decimal(5,3) NOT NULL DEFAULT 1,
	`notes` json,
	`off_duty_count` int,
	`feedback_required` boolean NOT NULL DEFAULT false,
	`author_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`finalized_at` datetime(3),
	CONSTRAINT `aar_id` PRIMARY KEY(`id`),
	CONSTRAINT `aar_operationId_unique` UNIQUE(`operation_id`),
	CONSTRAINT `aar_credit_factor_chk` CHECK(`aar`.`credit_factor` > 0 AND `aar`.`credit_factor` <= 5)
);
--> statement-breakpoint
CREATE TABLE `aar_slot` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`aar_id` int unsigned NOT NULL,
	`group_name` varchar(128) NOT NULL,
	`group_side` varchar(16) NOT NULL DEFAULT '',
	`group_sort` smallint unsigned NOT NULL DEFAULT 0,
	`squad_key` varchar(8) NOT NULL DEFAULT '',
	`role_id` int unsigned,
	`role_name` varchar(64) NOT NULL,
	`area_id` int unsigned,
	`member_id` int unsigned,
	`display_name` varchar(64) NOT NULL DEFAULT '',
	`unlock_level` enum('X','1','2','N'),
	`no_show` boolean NOT NULL DEFAULT false,
	`change` enum('after','at','new'),
	`from_display_name` varchar(64) NOT NULL DEFAULT '',
	`buddy_team` tinyint unsigned,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `aar_slot_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `aar_timeline` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`aar_id` int unsigned NOT NULL,
	`time` varchar(5) NOT NULL,
	`text` varchar(512) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `aar_timeline_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `event_edit` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`operation_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`by_id` int unsigned,
	`text` text NOT NULL,
	CONSTRAINT `event_edit_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `extra_hours` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`area_id` int unsigned NOT NULL,
	`kind` enum('operation','training') NOT NULL,
	`hours` decimal(7,2) NOT NULL,
	`operation_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `extra_hours_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `legacy_hours` (
	`member_id` int unsigned NOT NULL,
	`area_id` int unsigned NOT NULL,
	`hours` decimal(7,2) NOT NULL,
	CONSTRAINT `legacy_hours_member_id_area_id_pk` PRIMARY KEY(`member_id`,`area_id`)
);
--> statement-breakpoint
CREATE TABLE `operation` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`event_no` int,
	`mission_id` int unsigned,
	`type` enum('main_event','off_duty','drill','training') NOT NULL,
	`title` varchar(255) NOT NULL,
	`date` date NOT NULL,
	`starts_at` datetime(3),
	`ends_at` datetime(3),
	`map_name` varchar(128) NOT NULL DEFAULT '',
	`credit_hours` decimal(7,2) NOT NULL DEFAULT 0,
	`duration_hours` decimal(7,2),
	`off_duty_counted` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `operation_id` PRIMARY KEY(`id`),
	CONSTRAINT `operation_eventNo_unique` UNIQUE(`event_no`),
	CONSTRAINT `operation_missionId_unique` UNIQUE(`mission_id`)
);
--> statement-breakpoint
CREATE TABLE `operation_zeus` (
	`operation_id` int unsigned NOT NULL,
	`position` tinyint unsigned NOT NULL,
	`member_id` int unsigned,
	`display_name` varchar(64) NOT NULL DEFAULT '',
	CONSTRAINT `operation_zeus_operation_id_position_pk` PRIMARY KEY(`operation_id`,`position`)
);
--> statement-breakpoint
CREATE TABLE `participation` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`operation_id` int unsigned NOT NULL,
	`member_id` int unsigned,
	`display_name` varchar(64) NOT NULL DEFAULT '',
	`role_id` int unsigned,
	`role_name` varchar(64) NOT NULL,
	`area_id` int unsigned NOT NULL,
	`credit_hours` decimal(7,2),
	`arrived_at` datetime(3),
	`left_at` datetime(3),
	`partial` boolean NOT NULL DEFAULT false,
	CONSTRAINT `participation_id` PRIMARY KEY(`id`),
	CONSTRAINT `participation_operation_member_uq` UNIQUE(`operation_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `promotion_plan` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`to_rank_id` int unsigned NOT NULL,
	`kind` enum('regular','extraordinary','demotion') NOT NULL DEFAULT 'regular',
	`reason` varchar(512) NOT NULL DEFAULT '',
	`effective_on` date,
	`status` enum('planned','pronounced','withdrawn') NOT NULL DEFAULT 'planned',
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`pronounced_at` datetime(3),
	`pronounced_by_id` int unsigned,
	`pronounced_operation_id` int unsigned,
	CONSTRAINT `promotion_plan_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `promotion_request` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`operation_id` int unsigned,
	`member_id` int unsigned NOT NULL,
	`from_rank_id` int unsigned,
	`to_rank_id` int unsigned NOT NULL,
	`kind` enum('regular','extraordinary','demotion') NOT NULL DEFAULT 'regular',
	`reason` varchar(512) NOT NULL DEFAULT '',
	`proposed_by_id` int unsigned,
	`proposed_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`decided_by_id` int unsigned,
	`decided_at` datetime(3),
	`decision_reason` varchar(512) NOT NULL DEFAULT '',
	CONSTRAINT `promotion_request_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `special_time` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`kind` enum('operation','training') NOT NULL,
	`area_id` int unsigned NOT NULL,
	`hours` decimal(7,2) NOT NULL,
	`reason` varchar(512) NOT NULL,
	`by_id` int unsigned,
	`offense_record_id` int unsigned,
	CONSTRAINT `special_time_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `training_booking` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`area_id` int unsigned NOT NULL,
	`trainer_id` int unsigned,
	`trainer_name` varchar(64) NOT NULL DEFAULT '',
	`hours` decimal(7,2) NOT NULL,
	`date` date,
	`operation_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `training_booking_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `training_credit` (
	`booking_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	CONSTRAINT `training_credit_booking_id_member_id_pk` PRIMARY KEY(`booking_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `career` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(64) NOT NULL,
	`exempt_from_drills` boolean NOT NULL DEFAULT false,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `career_id` PRIMARY KEY(`id`),
	CONSTRAINT `career_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `career_rule` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`career_id` int unsigned NOT NULL,
	`min_rank_id` int unsigned,
	`operation_hours` decimal(7,2),
	`operation_area_id` int unsigned,
	`training_hours` decimal(7,2),
	`training_area_id` int unsigned,
	`service_days` smallint unsigned,
	CONSTRAINT `career_rule_id` PRIMARY KEY(`id`),
	CONSTRAINT `career_rule_careerId_unique` UNIQUE(`career_id`)
);
--> statement-breakpoint
CREATE TABLE `onboarding_step` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`text` varchar(255) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `onboarding_step_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_department` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('command','staff','oe') NOT NULL,
	`code` varchar(8) NOT NULL DEFAULT '',
	`staff_code` varchar(8) NOT NULL DEFAULT '',
	`name` varchar(128) NOT NULL,
	`echelon` varchar(8),
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `org_department_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_post_slot` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`post_id` int unsigned NOT NULL,
	`department_id` int unsigned,
	`section_id` int unsigned,
	`title` varchar(128) NOT NULL DEFAULT '',
	`target` smallint unsigned NOT NULL DEFAULT 1,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `org_post_slot_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_post_slot_post_uq` UNIQUE(`post_id`)
);
--> statement-breakpoint
CREATE TABLE `org_section` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`department_id` int unsigned NOT NULL,
	`name` varchar(128) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `org_section_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `org_unit` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('oe','reserve','unassigned') NOT NULL DEFAULT 'oe',
	`name` varchar(128) NOT NULL,
	`color` varchar(7),
	`section_id` int unsigned,
	`lead_post_id` int unsigned,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `org_unit_id` PRIMARY KEY(`id`),
	CONSTRAINT `org_unit_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `post` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(64) NOT NULL,
	`min_rank_id` int unsigned,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `post_id` PRIMARY KEY(`id`),
	CONSTRAINT `post_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `post_career` (
	`post_id` int unsigned NOT NULL,
	`career_id` int unsigned NOT NULL,
	CONSTRAINT `post_career_post_id_career_id_pk` PRIMARY KEY(`post_id`,`career_id`)
);
--> statement-breakpoint
CREATE TABLE `rank` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`track_id` int unsigned NOT NULL,
	`group_id` int unsigned NOT NULL,
	`name` varchar(64) NOT NULL,
	`abbr` varchar(16) NOT NULL DEFAULT '',
	`ki_hours` decimal(7,2) NOT NULL DEFAULT 0,
	`ki_total_hours` decimal(7,2) NOT NULL DEFAULT 0,
	`lead_hours` decimal(7,2) NOT NULL DEFAULT 0,
	`platoon_lead_hours` decimal(7,2) NOT NULL DEFAULT 0,
	`mission_support_hours` decimal(7,2) NOT NULL DEFAULT 0,
	`min_time_factor` decimal(5,3),
	`fixed_min_days` smallint unsigned,
	`fixed_regular_days` smallint unsigned,
	`appointment` boolean NOT NULL DEFAULT false,
	`func` varchar(128) NOT NULL DEFAULT '',
	`note` varchar(255) NOT NULL DEFAULT '',
	`extra_requirement` varchar(255) NOT NULL DEFAULT '',
	`insignia` varchar(255),
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `rank_id` PRIMARY KEY(`id`),
	CONSTRAINT `rank_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `rank_group` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(16) NOT NULL,
	`name` varchar(64) NOT NULL,
	`color` varchar(7) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `rank_group_id` PRIMARY KEY(`id`),
	CONSTRAINT `rank_group_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `rank_track` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(4) NOT NULL,
	`name` varchar(64) NOT NULL,
	`career_id` int unsigned NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `rank_track_id` PRIMARY KEY(`id`),
	CONSTRAINT `rank_track_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `grant_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`actor_id` int unsigned,
	`text` varchar(512) NOT NULL,
	`data` json,
	CONSTRAINT `grant_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `permission` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(64) NOT NULL,
	`name` varchar(128) NOT NULL,
	`area` varchar(64) NOT NULL,
	`description` text,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `permission_id` PRIMARY KEY(`id`),
	CONSTRAINT `permission_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `permission_grant` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`permission_id` int unsigned NOT NULL,
	`career_id` int unsigned,
	`post_id` int unsigned,
	`member_id` int unsigned,
	CONSTRAINT `permission_grant_id` PRIMARY KEY(`id`),
	CONSTRAINT `permission_grant_uq` UNIQUE(`permission_id`,`career_id`,`post_id`,`member_id`),
	CONSTRAINT `permission_grant_one_target_chk` CHECK((`permission_grant`.`career_id` IS NOT NULL) + (`permission_grant`.`post_id` IS NOT NULL) + (`permission_grant`.`member_id` IS NOT NULL) = 1)
);
--> statement-breakpoint
CREATE TABLE `area` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(16) NOT NULL,
	`name` varchar(64) NOT NULL,
	`color` varchar(7) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `area_id` PRIMARY KEY(`id`),
	CONSTRAINT `area_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `area_transfer` (
	`from_area_id` int unsigned NOT NULL,
	`to_area_id` int unsigned NOT NULL,
	`factor` decimal(5,3) NOT NULL,
	CONSTRAINT `area_transfer_from_area_id_to_area_id_pk` PRIMARY KEY(`from_area_id`,`to_area_id`)
);
--> statement-breakpoint
CREATE TABLE `role` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(64) NOT NULL,
	`slug` varchar(64) NOT NULL,
	`area_id` int unsigned NOT NULL,
	`hint` varchar(255) NOT NULL DEFAULT '',
	`base_unlock` boolean NOT NULL DEFAULT false,
	`disabled` boolean NOT NULL DEFAULT false,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `role_id` PRIMARY KEY(`id`),
	CONSTRAINT `role_name_unique` UNIQUE(`name`),
	CONSTRAINT `role_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `unlock` (
	`member_id` int unsigned NOT NULL,
	`role_id` int unsigned NOT NULL,
	`level` enum('X','1','2','N') NOT NULL,
	`source` varchar(16),
	CONSTRAINT `unlock_member_id_role_id_pk` PRIMARY KEY(`member_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `unlock_rule` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`if_role_id` int unsigned NOT NULL,
	`min_level` enum('X','1','2','N') NOT NULL,
	`then_level` enum('X','1','2','N') NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `unlock_rule_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `unlock_rule_target` (
	`rule_id` int unsigned NOT NULL,
	`role_id` int unsigned NOT NULL,
	CONSTRAINT `unlock_rule_target_rule_id_role_id_pk` PRIMARY KEY(`rule_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `offense` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(32) NOT NULL,
	`name` varchar(255) NOT NULL,
	`auto_source` enum('training_absence','drill_absence'),
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `offense_id` PRIMARY KEY(`id`),
	CONSTRAINT `offense_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `offense_record` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`offense_id` int unsigned NOT NULL,
	`stage` tinyint unsigned NOT NULL,
	`at` datetime(3) NOT NULL,
	`by_id` int unsigned,
	`by_name` varchar(64) NOT NULL DEFAULT '',
	`reason` varchar(1024) NOT NULL DEFAULT '',
	`operation_id` int unsigned,
	`mission_id` int unsigned,
	`imported` boolean NOT NULL DEFAULT false,
	`revoked_at` datetime(3),
	`revoked_by_id` int unsigned,
	CONSTRAINT `offense_record_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `offense_record_penalty` (
	`record_id` int unsigned NOT NULL,
	`penalty_id` int unsigned NOT NULL,
	`params` json,
	`effects` json,
	CONSTRAINT `offense_record_penalty_record_id_penalty_id_pk` PRIMARY KEY(`record_id`,`penalty_id`)
);
--> statement-breakpoint
CREATE TABLE `offense_stage` (
	`offense_id` int unsigned NOT NULL,
	`stage` tinyint unsigned NOT NULL,
	`level_id` int unsigned NOT NULL,
	`min_text` varchar(255) NOT NULL DEFAULT '',
	`max_text` varchar(255) NOT NULL DEFAULT '',
	`mid_text` varchar(255) NOT NULL DEFAULT '',
	CONSTRAINT `offense_stage_offense_id_stage_pk` PRIMARY KEY(`offense_id`,`stage`)
);
--> statement-breakpoint
CREATE TABLE `offense_stage_penalty` (
	`offense_id` int unsigned NOT NULL,
	`stage` tinyint unsigned NOT NULL,
	`penalty_id` int unsigned NOT NULL,
	`automatic` boolean NOT NULL DEFAULT false,
	CONSTRAINT `offense_stage_penalty_offense_id_stage_penalty_id_pk` PRIMARY KEY(`offense_id`,`stage`,`penalty_id`)
);
--> statement-breakpoint
CREATE TABLE `penalty` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`code` varchar(8) NOT NULL,
	`name` varchar(128) NOT NULL,
	`effect` varchar(16) NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `penalty_id` PRIMARY KEY(`id`),
	CONSTRAINT `penalty_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `rank_lock` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`until` datetime(3) NOT NULL,
	`no_early` boolean NOT NULL DEFAULT false,
	`last_promotion_on` date,
	`offense_record_id` int unsigned,
	`revoked_at` datetime(3),
	CONSTRAINT `rank_lock_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sanction_effect` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`sanction_id` int unsigned NOT NULL,
	`kind` enum('wait','block','down','ban','noup') NOT NULL,
	`hours` smallint unsigned,
	`days` smallint unsigned,
	`events` smallint unsigned,
	`down_mode` enum('step','revoke'),
	CONSTRAINT `sanction_effect_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sanction_effect_role` (
	`effect_id` int unsigned NOT NULL,
	`role_id` int unsigned NOT NULL,
	CONSTRAINT `sanction_effect_role_effect_id_role_id_pk` PRIMARY KEY(`effect_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `sanction_level` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(16) NOT NULL,
	`name` varchar(64) NOT NULL,
	`level` tinyint unsigned NOT NULL,
	CONSTRAINT `sanction_level_id` PRIMARY KEY(`id`),
	CONSTRAINT `sanction_level_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `sanction_manual` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`by_id` int unsigned,
	`reason` varchar(1024) NOT NULL DEFAULT '',
	`offense_record_id` int unsigned,
	`revoked_at` datetime(3),
	CONSTRAINT `sanction_manual_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sanction_reset` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`by_id` int unsigned,
	`lift` boolean NOT NULL DEFAULT false,
	CONSTRAINT `sanction_reset_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `slot` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`group_id` int unsigned NOT NULL,
	`squad_key` varchar(8) NOT NULL DEFAULT '',
	`role_id` int unsigned NOT NULL,
	`area_id` int unsigned NOT NULL,
	`condition` json,
	`fixed_member_id` int unsigned,
	`buddy_team` tinyint unsigned,
	`note` varchar(512) NOT NULL DEFAULT '',
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `slot_id` PRIMARY KEY(`id`),
	CONSTRAINT `slot_buddy_team_chk` CHECK(`slot`.`buddy_team` IS NULL OR `slot`.`buddy_team` BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE `slot_dlc` (
	`slot_id` int unsigned NOT NULL,
	`dlc_id` int unsigned NOT NULL,
	CONSTRAINT `slot_dlc_slot_id_dlc_id_pk` PRIMARY KEY(`slot_id`,`dlc_id`)
);
--> statement-breakpoint
CREATE TABLE `slot_group` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`team_set_id` int unsigned,
	`mission_id` int unsigned,
	`owner_member_id` int unsigned,
	`key` varchar(32) NOT NULL,
	`name` varchar(128) NOT NULL,
	`kind` enum('fuehrung','gruppe','unterstuetzung','trupp') NOT NULL,
	`side` varchar(16) NOT NULL DEFAULT '',
	`mode` enum('on','on_demand','off') NOT NULL DEFAULT 'on',
	`is_open` boolean NOT NULL DEFAULT false,
	`note` varchar(512) NOT NULL DEFAULT '',
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `slot_group_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `slot_limit` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`scope` enum('mission','team','gruppe','trupp','fuehrung') NOT NULL,
	`per_role` boolean NOT NULL DEFAULT false,
	`min` smallint unsigned,
	`max` smallint unsigned,
	`note` varchar(255) NOT NULL DEFAULT '',
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `slot_limit_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `slot_limit_role` (
	`limit_id` int unsigned NOT NULL,
	`role_id` int unsigned NOT NULL,
	CONSTRAINT `slot_limit_role_limit_id_role_id_pk` PRIMARY KEY(`limit_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `slot_squad` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`group_id` int unsigned NOT NULL,
	`key` varchar(8) NOT NULL,
	`name` varchar(128) NOT NULL,
	`note` varchar(512) NOT NULL DEFAULT '',
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `slot_squad_id` PRIMARY KEY(`id`),
	CONSTRAINT `slot_squad_group_key_uq` UNIQUE(`group_id`,`key`)
);
--> statement-breakpoint
CREATE TABLE `team_set` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(128) NOT NULL,
	`is_standard` boolean NOT NULL DEFAULT false,
	`owner_member_id` int unsigned,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `team_set_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`actor_id` int unsigned,
	`action` varchar(64) NOT NULL,
	`entity` varchar(32) NOT NULL,
	`entity_id` varchar(64),
	`data` json,
	CONSTRAINT `audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `outbox` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` varchar(64) NOT NULL,
	`payload` json NOT NULL,
	`status` enum('pending','processing','done','failed') NOT NULL DEFAULT 'pending',
	`attempts` smallint unsigned NOT NULL DEFAULT 0,
	`last_error` text,
	`run_after` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`processed_at` datetime(3),
	CONSTRAINT `outbox_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `role_mapping` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`target` enum('discord','teamspeak') NOT NULL,
	`external_id` varchar(64) NOT NULL,
	`rank_id` int unsigned,
	`career_id` int unsigned,
	`post_id` int unsigned,
	`org_unit_id` int unsigned,
	`is_member_role` boolean NOT NULL DEFAULT false,
	CONSTRAINT `role_mapping_id` PRIMARY KEY(`id`),
	CONSTRAINT `role_mapping_source_chk` CHECK((`role_mapping`.`rank_id` IS NOT NULL) + (`role_mapping`.`career_id` IS NOT NULL) + (`role_mapping`.`post_id` IS NOT NULL) + (`role_mapping`.`org_unit_id` IS NOT NULL) + `role_mapping`.`is_member_role` = 1)
);
--> statement-breakpoint
ALTER TABLE `account_setting` ADD CONSTRAINT `account_setting_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `deletion_log` ADD CONSTRAINT `deletion_log_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `deletion_log` ADD CONSTRAINT `deletion_log_request_id_deletion_request_id_fk` FOREIGN KEY (`request_id`) REFERENCES `deletion_request`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `deletion_request` ADD CONSTRAINT `deletion_request_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `deletion_request` ADD CONSTRAINT `deletion_request_done_by_id_member_id_fk` FOREIGN KEY (`done_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `login_log` ADD CONSTRAINT `login_log_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `session` ADD CONSTRAINT `session_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `modset` ADD CONSTRAINT `modset_updated_by_id_member_id_fk` FOREIGN KEY (`updated_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `modset_option` ADD CONSTRAINT `modset_option_group_id_modset_group_id_fk` FOREIGN KEY (`group_id`) REFERENCES `modset_group`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `setting` ADD CONSTRAINT `setting_updated_by_id_member_id_fk` FOREIGN KEY (`updated_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `absence` ADD CONSTRAINT `absence_aar_id_aar_id_fk` FOREIGN KEY (`aar_id`) REFERENCES `aar`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `absence` ADD CONSTRAINT `absence_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `absence` ADD CONSTRAINT `absence_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `absence` ADD CONSTRAINT `absence_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `absence_ack` ADD CONSTRAINT `absence_ack_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `absence_ack` ADD CONSTRAINT `absence_ack_acked_by_id_member_id_fk` FOREIGN KEY (`acked_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_feedback` ADD CONSTRAINT `mission_feedback_aar_id_aar_id_fk` FOREIGN KEY (`aar_id`) REFERENCES `aar`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_feedback` ADD CONSTRAINT `mission_feedback_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_feedback` ADD CONSTRAINT `mission_feedback_best_member_id_member_id_fk` FOREIGN KEY (`best_member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_feedback` ADD CONSTRAINT `mission_feedback_worst_member_id_member_id_fk` FOREIGN KEY (`worst_member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `person_feedback` ADD CONSTRAINT `person_feedback_to_member_id_member_id_fk` FOREIGN KEY (`to_member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `person_feedback` ADD CONSTRAINT `person_feedback_from_member_id_member_id_fk` FOREIGN KEY (`from_member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `person_feedback` ADD CONSTRAINT `person_feedback_aar_id_aar_id_fk` FOREIGN KEY (`aar_id`) REFERENCES `aar`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `discord_claim` ADD CONSTRAINT `discord_claim_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `discord_claim` ADD CONSTRAINT `discord_claim_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `external_identity` ADD CONSTRAINT `external_identity_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `import_alias` ADD CONSTRAINT `import_alias_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `leave_request` ADD CONSTRAINT `leave_request_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `leave_request` ADD CONSTRAINT `leave_request_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member` ADD CONSTRAINT `member_career_id_career_id_fk` FOREIGN KEY (`career_id`) REFERENCES `career`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member` ADD CONSTRAINT `member_rank_id_rank_id_fk` FOREIGN KEY (`rank_id`) REFERENCES `rank`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member` ADD CONSTRAINT `member_org_unit_id_org_unit_id_fk` FOREIGN KEY (`org_unit_id`) REFERENCES `org_unit`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member` ADD CONSTRAINT `member_discharged_by_id_member_id_fk` FOREIGN KEY (`discharged_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_post` ADD CONSTRAINT `member_post_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `member_post` ADD CONSTRAINT `member_post_post_id_post_id_fk` FOREIGN KEY (`post_id`) REFERENCES `post`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `note` ADD CONSTRAINT `note_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `note` ADD CONSTRAINT `note_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `onboarding` ADD CONSTRAINT `onboarding_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `onboarding` ADD CONSTRAINT `onboarding_started_by_id_member_id_fk` FOREIGN KEY (`started_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `onboarding_progress` ADD CONSTRAINT `onboarding_progress_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `onboarding_progress` ADD CONSTRAINT `onboarding_progress_step_id_onboarding_step_id_fk` FOREIGN KEY (`step_id`) REFERENCES `onboarding_step`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `onboarding_progress` ADD CONSTRAINT `onboarding_progress_done_by_id_member_id_fk` FOREIGN KEY (`done_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `record_entry` ADD CONSTRAINT `record_entry_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `record_entry` ADD CONSTRAINT `record_entry_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `record_fix` ADD CONSTRAINT `record_fix_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `record_fix` ADD CONSTRAINT `record_fix_record_entry_id_record_entry_id_fk` FOREIGN KEY (`record_entry_id`) REFERENCES `record_entry`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `record_fix` ADD CONSTRAINT `record_fix_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `briefing` ADD CONSTRAINT `briefing_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `briefing` ADD CONSTRAINT `briefing_updated_by_id_member_id_fk` FOREIGN KEY (`updated_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `dlc_confirmation` ADD CONSTRAINT `dlc_confirmation_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `dlc_confirmation` ADD CONSTRAINT `dlc_confirmation_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `dlc_confirmation` ADD CONSTRAINT `dlc_confirmation_dlc_id_catalog_dlc_id_fk` FOREIGN KEY (`dlc_id`) REFERENCES `catalog_dlc`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `drill_absence_request` ADD CONSTRAINT `drill_absence_request_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `drill_absence_request` ADD CONSTRAINT `drill_absence_request_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `drill_absence_request` ADD CONSTRAINT `drill_absence_request_requested_by_id_member_id_fk` FOREIGN KEY (`requested_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `drill_absence_request` ADD CONSTRAINT `drill_absence_request_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_map_id_catalog_map_id_fk` FOREIGN KEY (`map_id`) REFERENCES `catalog_map`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_loadout_id_catalog_loadout_id_fk` FOREIGN KEY (`loadout_id`) REFERENCES `catalog_loadout`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_builder_id_member_id_fk` FOREIGN KEY (`builder_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_source_team_set_id_team_set_id_fk` FOREIGN KEY (`source_team_set_id`) REFERENCES `team_set`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_changed_by_id_member_id_fk` FOREIGN KEY (`changed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_approval` ADD CONSTRAINT `mission_approval_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_approval` ADD CONSTRAINT `mission_approval_approved_by_id_member_id_fk` FOREIGN KEY (`approved_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_dlc` ADD CONSTRAINT `mission_dlc_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_dlc` ADD CONSTRAINT `mission_dlc_dlc_id_catalog_dlc_id_fk` FOREIGN KEY (`dlc_id`) REFERENCES `catalog_dlc`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_rejection` ADD CONSTRAINT `mission_rejection_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_rejection` ADD CONSTRAINT `mission_rejection_rejected_by_id_member_id_fk` FOREIGN KEY (`rejected_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_training` ADD CONSTRAINT `mission_training_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_training` ADD CONSTRAINT `mission_training_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_training` ADD CONSTRAINT `mission_training_trainer_id_member_id_fk` FOREIGN KEY (`trainer_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_uptier` ADD CONSTRAINT `mission_uptier_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_zeus` ADD CONSTRAINT `mission_zeus_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mission_zeus` ADD CONSTRAINT `mission_zeus_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `signup` ADD CONSTRAINT `signup_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `signup` ADD CONSTRAINT `signup_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_assignment` ADD CONSTRAINT `slot_assignment_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_assignment` ADD CONSTRAINT `slot_assignment_slot_id_slot_id_fk` FOREIGN KEY (`slot_id`) REFERENCES `slot`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_assignment` ADD CONSTRAINT `slot_assignment_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_assignment` ADD CONSTRAINT `slot_assignment_assigned_by_id_member_id_fk` FOREIGN KEY (`assigned_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_assignment` ADD CONSTRAINT `slot_assignment_zeus_confirmed_by_id_member_id_fk` FOREIGN KEY (`zeus_confirmed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_log` ADD CONSTRAINT `slot_log_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_log` ADD CONSTRAINT `slot_log_slot_id_slot_id_fk` FOREIGN KEY (`slot_id`) REFERENCES `slot`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_log` ADD CONSTRAINT `slot_log_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_log` ADD CONSTRAINT `slot_log_actor_id_member_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar` ADD CONSTRAINT `aar_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar` ADD CONSTRAINT `aar_author_id_member_id_fk` FOREIGN KEY (`author_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_slot` ADD CONSTRAINT `aar_slot_aar_id_aar_id_fk` FOREIGN KEY (`aar_id`) REFERENCES `aar`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_slot` ADD CONSTRAINT `aar_slot_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_slot` ADD CONSTRAINT `aar_slot_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_slot` ADD CONSTRAINT `aar_slot_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_timeline` ADD CONSTRAINT `aar_timeline_aar_id_aar_id_fk` FOREIGN KEY (`aar_id`) REFERENCES `aar`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_edit` ADD CONSTRAINT `event_edit_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `event_edit` ADD CONSTRAINT `event_edit_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `extra_hours` ADD CONSTRAINT `extra_hours_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `extra_hours` ADD CONSTRAINT `extra_hours_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `extra_hours` ADD CONSTRAINT `extra_hours_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `legacy_hours` ADD CONSTRAINT `legacy_hours_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `legacy_hours` ADD CONSTRAINT `legacy_hours_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `operation` ADD CONSTRAINT `operation_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `operation_zeus` ADD CONSTRAINT `operation_zeus_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `operation_zeus` ADD CONSTRAINT `operation_zeus_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `participation` ADD CONSTRAINT `participation_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `participation` ADD CONSTRAINT `participation_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `participation` ADD CONSTRAINT `participation_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `participation` ADD CONSTRAINT `participation_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_plan` ADD CONSTRAINT `promotion_plan_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_plan` ADD CONSTRAINT `promotion_plan_to_rank_id_rank_id_fk` FOREIGN KEY (`to_rank_id`) REFERENCES `rank`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_plan` ADD CONSTRAINT `promotion_plan_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_plan` ADD CONSTRAINT `promotion_plan_pronounced_by_id_member_id_fk` FOREIGN KEY (`pronounced_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_plan` ADD CONSTRAINT `promotion_plan_pronounced_operation_id_operation_id_fk` FOREIGN KEY (`pronounced_operation_id`) REFERENCES `operation`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_request` ADD CONSTRAINT `promotion_request_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_request` ADD CONSTRAINT `promotion_request_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_request` ADD CONSTRAINT `promotion_request_from_rank_id_rank_id_fk` FOREIGN KEY (`from_rank_id`) REFERENCES `rank`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_request` ADD CONSTRAINT `promotion_request_to_rank_id_rank_id_fk` FOREIGN KEY (`to_rank_id`) REFERENCES `rank`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_request` ADD CONSTRAINT `promotion_request_proposed_by_id_member_id_fk` FOREIGN KEY (`proposed_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `promotion_request` ADD CONSTRAINT `promotion_request_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `special_time` ADD CONSTRAINT `special_time_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `special_time` ADD CONSTRAINT `special_time_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `special_time` ADD CONSTRAINT `special_time_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `training_booking` ADD CONSTRAINT `training_booking_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `training_booking` ADD CONSTRAINT `training_booking_trainer_id_member_id_fk` FOREIGN KEY (`trainer_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `training_booking` ADD CONSTRAINT `training_booking_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `training_credit` ADD CONSTRAINT `training_credit_booking_id_training_booking_id_fk` FOREIGN KEY (`booking_id`) REFERENCES `training_booking`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `training_credit` ADD CONSTRAINT `training_credit_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `career_rule` ADD CONSTRAINT `career_rule_career_id_career_id_fk` FOREIGN KEY (`career_id`) REFERENCES `career`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `career_rule` ADD CONSTRAINT `career_rule_min_rank_id_rank_id_fk` FOREIGN KEY (`min_rank_id`) REFERENCES `rank`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `career_rule` ADD CONSTRAINT `career_rule_operation_area_id_area_id_fk` FOREIGN KEY (`operation_area_id`) REFERENCES `area`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `career_rule` ADD CONSTRAINT `career_rule_training_area_id_area_id_fk` FOREIGN KEY (`training_area_id`) REFERENCES `area`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `org_post_slot` ADD CONSTRAINT `org_post_slot_post_id_post_id_fk` FOREIGN KEY (`post_id`) REFERENCES `post`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `org_post_slot` ADD CONSTRAINT `org_post_slot_department_id_org_department_id_fk` FOREIGN KEY (`department_id`) REFERENCES `org_department`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `org_post_slot` ADD CONSTRAINT `org_post_slot_section_id_org_section_id_fk` FOREIGN KEY (`section_id`) REFERENCES `org_section`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `org_section` ADD CONSTRAINT `org_section_department_id_org_department_id_fk` FOREIGN KEY (`department_id`) REFERENCES `org_department`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `org_unit` ADD CONSTRAINT `org_unit_section_id_org_section_id_fk` FOREIGN KEY (`section_id`) REFERENCES `org_section`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `org_unit` ADD CONSTRAINT `org_unit_lead_post_id_post_id_fk` FOREIGN KEY (`lead_post_id`) REFERENCES `post`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `post` ADD CONSTRAINT `post_min_rank_id_rank_id_fk` FOREIGN KEY (`min_rank_id`) REFERENCES `rank`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `post_career` ADD CONSTRAINT `post_career_post_id_post_id_fk` FOREIGN KEY (`post_id`) REFERENCES `post`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `post_career` ADD CONSTRAINT `post_career_career_id_career_id_fk` FOREIGN KEY (`career_id`) REFERENCES `career`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rank` ADD CONSTRAINT `rank_track_id_rank_track_id_fk` FOREIGN KEY (`track_id`) REFERENCES `rank_track`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rank` ADD CONSTRAINT `rank_group_id_rank_group_id_fk` FOREIGN KEY (`group_id`) REFERENCES `rank_group`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rank_track` ADD CONSTRAINT `rank_track_career_id_career_id_fk` FOREIGN KEY (`career_id`) REFERENCES `career`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `grant_log` ADD CONSTRAINT `grant_log_actor_id_member_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `permission_grant` ADD CONSTRAINT `permission_grant_permission_id_permission_id_fk` FOREIGN KEY (`permission_id`) REFERENCES `permission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `permission_grant` ADD CONSTRAINT `permission_grant_career_id_career_id_fk` FOREIGN KEY (`career_id`) REFERENCES `career`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `permission_grant` ADD CONSTRAINT `permission_grant_post_id_post_id_fk` FOREIGN KEY (`post_id`) REFERENCES `post`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `permission_grant` ADD CONSTRAINT `permission_grant_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `area_transfer` ADD CONSTRAINT `area_transfer_from_area_id_area_id_fk` FOREIGN KEY (`from_area_id`) REFERENCES `area`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `area_transfer` ADD CONSTRAINT `area_transfer_to_area_id_area_id_fk` FOREIGN KEY (`to_area_id`) REFERENCES `area`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role` ADD CONSTRAINT `role_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock` ADD CONSTRAINT `unlock_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock` ADD CONSTRAINT `unlock_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule` ADD CONSTRAINT `unlock_rule_if_role_id_role_id_fk` FOREIGN KEY (`if_role_id`) REFERENCES `role`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule_target` ADD CONSTRAINT `unlock_rule_target_rule_id_unlock_rule_id_fk` FOREIGN KEY (`rule_id`) REFERENCES `unlock_rule`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `unlock_rule_target` ADD CONSTRAINT `unlock_rule_target_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record` ADD CONSTRAINT `offense_record_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record` ADD CONSTRAINT `offense_record_offense_id_offense_id_fk` FOREIGN KEY (`offense_id`) REFERENCES `offense`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record` ADD CONSTRAINT `offense_record_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record` ADD CONSTRAINT `offense_record_operation_id_operation_id_fk` FOREIGN KEY (`operation_id`) REFERENCES `operation`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record` ADD CONSTRAINT `offense_record_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record` ADD CONSTRAINT `offense_record_revoked_by_id_member_id_fk` FOREIGN KEY (`revoked_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record_penalty` ADD CONSTRAINT `offense_record_penalty_record_id_offense_record_id_fk` FOREIGN KEY (`record_id`) REFERENCES `offense_record`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_record_penalty` ADD CONSTRAINT `offense_record_penalty_penalty_id_penalty_id_fk` FOREIGN KEY (`penalty_id`) REFERENCES `penalty`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_stage` ADD CONSTRAINT `offense_stage_offense_id_offense_id_fk` FOREIGN KEY (`offense_id`) REFERENCES `offense`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_stage` ADD CONSTRAINT `offense_stage_level_id_sanction_level_id_fk` FOREIGN KEY (`level_id`) REFERENCES `sanction_level`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_stage_penalty` ADD CONSTRAINT `offense_stage_penalty_offense_id_offense_id_fk` FOREIGN KEY (`offense_id`) REFERENCES `offense`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `offense_stage_penalty` ADD CONSTRAINT `offense_stage_penalty_penalty_id_penalty_id_fk` FOREIGN KEY (`penalty_id`) REFERENCES `penalty`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rank_lock` ADD CONSTRAINT `rank_lock_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rank_lock` ADD CONSTRAINT `rank_lock_offense_record_id_offense_record_id_fk` FOREIGN KEY (`offense_record_id`) REFERENCES `offense_record`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_effect` ADD CONSTRAINT `sanction_effect_sanction_id_sanction_manual_id_fk` FOREIGN KEY (`sanction_id`) REFERENCES `sanction_manual`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_effect_role` ADD CONSTRAINT `sanction_effect_role_effect_id_sanction_effect_id_fk` FOREIGN KEY (`effect_id`) REFERENCES `sanction_effect`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_effect_role` ADD CONSTRAINT `sanction_effect_role_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_manual` ADD CONSTRAINT `sanction_manual_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_manual` ADD CONSTRAINT `sanction_manual_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_manual` ADD CONSTRAINT `sanction_manual_offense_record_id_offense_record_id_fk` FOREIGN KEY (`offense_record_id`) REFERENCES `offense_record`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_reset` ADD CONSTRAINT `sanction_reset_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sanction_reset` ADD CONSTRAINT `sanction_reset_by_id_member_id_fk` FOREIGN KEY (`by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot` ADD CONSTRAINT `slot_group_id_slot_group_id_fk` FOREIGN KEY (`group_id`) REFERENCES `slot_group`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot` ADD CONSTRAINT `slot_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot` ADD CONSTRAINT `slot_area_id_area_id_fk` FOREIGN KEY (`area_id`) REFERENCES `area`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot` ADD CONSTRAINT `slot_fixed_member_id_member_id_fk` FOREIGN KEY (`fixed_member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_dlc` ADD CONSTRAINT `slot_dlc_slot_id_slot_id_fk` FOREIGN KEY (`slot_id`) REFERENCES `slot`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_dlc` ADD CONSTRAINT `slot_dlc_dlc_id_catalog_dlc_id_fk` FOREIGN KEY (`dlc_id`) REFERENCES `catalog_dlc`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_group` ADD CONSTRAINT `slot_group_team_set_id_team_set_id_fk` FOREIGN KEY (`team_set_id`) REFERENCES `team_set`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_group` ADD CONSTRAINT `slot_group_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_group` ADD CONSTRAINT `slot_group_owner_member_id_member_id_fk` FOREIGN KEY (`owner_member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_limit_role` ADD CONSTRAINT `slot_limit_role_limit_id_slot_limit_id_fk` FOREIGN KEY (`limit_id`) REFERENCES `slot_limit`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_limit_role` ADD CONSTRAINT `slot_limit_role_role_id_role_id_fk` FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `slot_squad` ADD CONSTRAINT `slot_squad_group_id_slot_group_id_fk` FOREIGN KEY (`group_id`) REFERENCES `slot_group`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `team_set` ADD CONSTRAINT `team_set_owner_member_id_member_id_fk` FOREIGN KEY (`owner_member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `audit_log` ADD CONSTRAINT `audit_log_actor_id_member_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_mapping` ADD CONSTRAINT `role_mapping_rank_id_rank_id_fk` FOREIGN KEY (`rank_id`) REFERENCES `rank`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_mapping` ADD CONSTRAINT `role_mapping_career_id_career_id_fk` FOREIGN KEY (`career_id`) REFERENCES `career`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_mapping` ADD CONSTRAINT `role_mapping_post_id_post_id_fk` FOREIGN KEY (`post_id`) REFERENCES `post`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_mapping` ADD CONSTRAINT `role_mapping_org_unit_id_org_unit_id_fk` FOREIGN KEY (`org_unit_id`) REFERENCES `org_unit`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `login_log_member_at_idx` ON `login_log` (`member_id`,`at`);--> statement-breakpoint
CREATE INDEX `session_member_idx` ON `session` (`member_id`);--> statement-breakpoint
CREATE INDEX `absence_member_idx` ON `absence` (`member_id`);--> statement-breakpoint
CREATE INDEX `person_feedback_to_idx` ON `person_feedback` (`to_member_id`);--> statement-breakpoint
CREATE INDEX `discord_claim_status_idx` ON `discord_claim` (`status`);--> statement-breakpoint
CREATE INDEX `leave_member_idx` ON `leave_request` (`member_id`);--> statement-breakpoint
CREATE INDEX `leave_status_idx` ON `leave_request` (`status`);--> statement-breakpoint
CREATE INDEX `member_org_unit_idx` ON `member` (`org_unit_id`);--> statement-breakpoint
CREATE INDEX `member_post_post_idx` ON `member_post` (`post_id`);--> statement-breakpoint
CREATE INDEX `note_member_idx` ON `note` (`member_id`);--> statement-breakpoint
CREATE INDEX `record_entry_member_date_idx` ON `record_entry` (`member_id`,`date`);--> statement-breakpoint
CREATE INDEX `record_fix_member_idx` ON `record_fix` (`member_id`);--> statement-breakpoint
CREATE INDEX `mission_starts_at_idx` ON `mission` (`starts_at`);--> statement-breakpoint
CREATE INDEX `mission_status_idx` ON `mission` (`status`);--> statement-breakpoint
CREATE INDEX `signup_member_idx` ON `signup` (`member_id`);--> statement-breakpoint
CREATE INDEX `slot_log_mission_at_idx` ON `slot_log` (`mission_id`,`at`);--> statement-breakpoint
CREATE INDEX `aar_slot_aar_idx` ON `aar_slot` (`aar_id`);--> statement-breakpoint
CREATE INDEX `event_edit_operation_idx` ON `event_edit` (`operation_id`);--> statement-breakpoint
CREATE INDEX `extra_hours_member_idx` ON `extra_hours` (`member_id`);--> statement-breakpoint
CREATE INDEX `operation_date_idx` ON `operation` (`date`);--> statement-breakpoint
CREATE INDEX `operation_zeus_member_idx` ON `operation_zeus` (`member_id`);--> statement-breakpoint
CREATE INDEX `participation_member_idx` ON `participation` (`member_id`);--> statement-breakpoint
CREATE INDEX `promotion_plan_member_idx` ON `promotion_plan` (`member_id`);--> statement-breakpoint
CREATE INDEX `promotion_request_status_idx` ON `promotion_request` (`status`);--> statement-breakpoint
CREATE INDEX `special_time_member_idx` ON `special_time` (`member_id`);--> statement-breakpoint
CREATE INDEX `training_credit_member_idx` ON `training_credit` (`member_id`);--> statement-breakpoint
CREATE INDEX `rank_track_sort_idx` ON `rank` (`track_id`,`sort`);--> statement-breakpoint
CREATE INDEX `permission_grant_post_idx` ON `permission_grant` (`post_id`);--> statement-breakpoint
CREATE INDEX `permission_grant_member_idx` ON `permission_grant` (`member_id`);--> statement-breakpoint
CREATE INDEX `unlock_role_idx` ON `unlock` (`role_id`);--> statement-breakpoint
CREATE INDEX `offense_record_member_idx` ON `offense_record` (`member_id`,`at`);--> statement-breakpoint
CREATE INDEX `rank_lock_member_idx` ON `rank_lock` (`member_id`);--> statement-breakpoint
CREATE INDEX `sanction_manual_member_idx` ON `sanction_manual` (`member_id`);--> statement-breakpoint
CREATE INDEX `sanction_reset_member_idx` ON `sanction_reset` (`member_id`);--> statement-breakpoint
CREATE INDEX `slot_group_sort_idx` ON `slot` (`group_id`,`sort`);--> statement-breakpoint
CREATE INDEX `slot_group_team_set_idx` ON `slot_group` (`team_set_id`);--> statement-breakpoint
CREATE INDEX `slot_group_mission_idx` ON `slot_group` (`mission_id`);--> statement-breakpoint
CREATE INDEX `audit_log_entity_idx` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE INDEX `audit_log_at_idx` ON `audit_log` (`at`);--> statement-breakpoint
CREATE INDEX `outbox_pending_idx` ON `outbox` (`status`,`run_after`);