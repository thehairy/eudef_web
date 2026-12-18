CREATE TABLE `aar_answer` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`feedback_id` int unsigned NOT NULL,
	`question_id` int unsigned NOT NULL,
	`target_member_id` int unsigned,
	`pick_member_id` int unsigned,
	`value` int,
	`text` text,
	`label` varchar(255) NOT NULL DEFAULT '',
	CONSTRAINT `aar_answer_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `aar_question` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(32),
	`section` enum('mission','story','training','players','lead','role','equipment','comments') NOT NULL,
	`label` varchar(255) NOT NULL,
	`hint` varchar(1000) NOT NULL DEFAULT '',
	`type` enum('scale','yesno','choice','percent','text','person') NOT NULL,
	`target` enum('none','each_zeus') NOT NULL DEFAULT 'none',
	`required` boolean NOT NULL DEFAULT false,
	`in_stats` boolean NOT NULL DEFAULT false,
	`restricted` boolean NOT NULL DEFAULT false,
	`options` json NOT NULL,
	`conditions` json NOT NULL,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_by_id` int unsigned,
	CONSTRAINT `aar_question_id` PRIMARY KEY(`id`),
	CONSTRAINT `aar_question_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP CONSTRAINT `mission_feedback_rating_chk`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP FOREIGN KEY `mission_feedback_best_member_id_member_id_fk`;
--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP FOREIGN KEY `mission_feedback_worst_member_id_member_id_fk`;
--> statement-breakpoint
ALTER TABLE `aar_answer` ADD CONSTRAINT `aar_answer_feedback_id_mission_feedback_id_fk` FOREIGN KEY (`feedback_id`) REFERENCES `mission_feedback`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_answer` ADD CONSTRAINT `aar_answer_question_id_aar_question_id_fk` FOREIGN KEY (`question_id`) REFERENCES `aar_question`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_answer` ADD CONSTRAINT `aar_answer_target_member_id_member_id_fk` FOREIGN KEY (`target_member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_answer` ADD CONSTRAINT `aar_answer_pick_member_id_member_id_fk` FOREIGN KEY (`pick_member_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `aar_question` ADD CONSTRAINT `aar_question_updated_by_id_member_id_fk` FOREIGN KEY (`updated_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `aar_answer_feedback_idx` ON `aar_answer` (`feedback_id`);--> statement-breakpoint
CREATE INDEX `aar_answer_question_idx` ON `aar_answer` (`question_id`);--> statement-breakpoint
-- Fragenkatalog: die bisherigen festen Fragen als mitgelieferte Fragen mit festem Schlüssel
INSERT INTO `aar_question` (`key`,`section`,`label`,`hint`,`type`,`target`,`required`,`in_stats`,`restricted`,`options`,`conditions`,`sort`,`active`) VALUES
('mission','mission','Mission insgesamt','Wie fandest du die Mission? 1 = schlecht, 5 = sehr gut.','scale','none',1,1,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',10,true),
('zeus','mission','Zeus','Wie fandest du den Zeus? Jeder Zeus wird einzeln bewertet, sich selbst bewertet man nicht.','scale','each_zeus',1,1,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',20,true),
('team','mission','Eigenes Team','','scale','none',1,1,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',30,true),
('lead','mission','Teamleitung','','scale','none',1,1,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',40,true),
('best','players','Bester Spieler','','person','none',0,1,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',10,true),
('worst','players','Schlechtester Spieler','Die Auswertung sehen nur Personen mit „Schlechtester Spieler einsehen“.','person','none',0,1,1,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',20,true),
('good','comments','Was lief gut?','','text','none',0,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',10,true),
('change','comments','Was sollten wir ändern?','','text','none',0,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',20,true),
('other','comments','Sonstiges','','text','none',0,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null}',30,true);--> statement-breakpoint
-- Bisherige Antworten überführen (Zeus-Note ohne Ziel = galt allen Zeus des Events)
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`value`,`label`) SELECT f.`id`, q.`id`, f.`rating_mission`, q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'mission';--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`value`,`label`) SELECT f.`id`, q.`id`, f.`rating_zeus`, q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'zeus' WHERE f.`rating_zeus` IS NOT NULL;--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`value`,`label`) SELECT f.`id`, q.`id`, f.`rating_team`, q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'team';--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`value`,`label`) SELECT f.`id`, q.`id`, f.`rating_lead`, q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'lead';--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`pick_member_id`,`text`,`label`) SELECT f.`id`, q.`id`, f.`best_member_id`, NULLIF(f.`best_reason`, ''), q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'best' WHERE f.`best_member_id` IS NOT NULL;--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`pick_member_id`,`text`,`label`) SELECT f.`id`, q.`id`, f.`worst_member_id`, NULLIF(f.`worst_reason`, ''), q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'worst' WHERE f.`worst_member_id` IS NOT NULL;--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`text`,`label`) SELECT f.`id`, q.`id`, f.`comment_good`, q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'good' WHERE f.`comment_good` IS NOT NULL AND f.`comment_good` <> '';--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`text`,`label`) SELECT f.`id`, q.`id`, f.`comment_change`, q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'change' WHERE f.`comment_change` IS NOT NULL AND f.`comment_change` <> '';--> statement-breakpoint
INSERT INTO `aar_answer` (`feedback_id`,`question_id`,`text`,`label`) SELECT f.`id`, q.`id`, f.`comment_other`, q.`label` FROM `mission_feedback` f JOIN `aar_question` q ON q.`key` = 'other' WHERE f.`comment_other` IS NOT NULL AND f.`comment_other` <> '';--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `rating_mission`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `rating_zeus`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `rating_team`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `rating_lead`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `best_member_id`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `best_reason`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `worst_member_id`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `worst_reason`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `comment_good`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `comment_change`;--> statement-breakpoint
ALTER TABLE `mission_feedback` DROP COLUMN `comment_other`;