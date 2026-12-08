CREATE TABLE `candidate_answer` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`review_id` int unsigned NOT NULL,
	`question_id` int unsigned NOT NULL,
	`value` int,
	`text` text,
	`label` varchar(255) NOT NULL DEFAULT '',
	CONSTRAINT `candidate_answer_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `candidate_review` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`aar_id` int unsigned NOT NULL,
	`candidate_id` int unsigned NOT NULL,
	`reviewer_id` int unsigned NOT NULL,
	`kind` varchar(16) NOT NULL,
	`form` enum('full','simple') NOT NULL,
	`status` enum('requested','submitted','declined') NOT NULL DEFAULT 'requested',
	`group_size` tinyint unsigned,
	`requested_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`submitted_at` datetime(3),
	CONSTRAINT `candidate_review_id` PRIMARY KEY(`id`),
	CONSTRAINT `candidate_review_uq` UNIQUE(`aar_id`,`candidate_id`,`reviewer_id`)
);
--> statement-breakpoint
CREATE TABLE `candidate_verdict` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`aar_id` int unsigned NOT NULL,
	`candidate_id` int unsigned NOT NULL,
	`counts` boolean NOT NULL DEFAULT false,
	`comment` varchar(2000) NOT NULL DEFAULT '',
	`decided_by_id` int unsigned,
	`decided_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `candidate_verdict_id` PRIMARY KEY(`id`),
	CONSTRAINT `candidate_verdict_uq` UNIQUE(`aar_id`,`candidate_id`)
);
--> statement-breakpoint
ALTER TABLE `aar_question` MODIFY COLUMN `section` enum('mission','story','training','players','lead','role','equipment','comments','candidate') NOT NULL;--> statement-breakpoint
ALTER TABLE `record_entry` MODIFY COLUMN `kind` enum('EINTRITT','BEFÖRDERUNG','DEGRADIERUNG','LAUFBAHN','DIENSTPOSTEN','DISCORD','FEHLEN','SANKTION','ENTLASSUNG','WIEDERAUFNAHME','QUALIFIKATION','KORREKTUR','BEWERTUNG','SONSTIGES') NOT NULL;--> statement-breakpoint
ALTER TABLE `member` ADD `mentor_id` int unsigned;--> statement-breakpoint
ALTER TABLE `rank` ADD `candidate_form` enum('none','full','simple') DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `rank` ADD `candidate_optional` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `rank` ADD `candidate_reviewers` json;--> statement-breakpoint
ALTER TABLE `rank` ADD `candidate_required` json;--> statement-breakpoint
ALTER TABLE `rank` ADD `candidate_events` smallint unsigned;--> statement-breakpoint
ALTER TABLE `candidate_answer` ADD CONSTRAINT `candidate_answer_review_id_candidate_review_id_fk` FOREIGN KEY (`review_id`) REFERENCES `candidate_review`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidate_answer` ADD CONSTRAINT `candidate_answer_question_id_aar_question_id_fk` FOREIGN KEY (`question_id`) REFERENCES `aar_question`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidate_review` ADD CONSTRAINT `candidate_review_aar_id_aar_id_fk` FOREIGN KEY (`aar_id`) REFERENCES `aar`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidate_review` ADD CONSTRAINT `candidate_review_candidate_id_member_id_fk` FOREIGN KEY (`candidate_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidate_review` ADD CONSTRAINT `candidate_review_reviewer_id_member_id_fk` FOREIGN KEY (`reviewer_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidate_verdict` ADD CONSTRAINT `candidate_verdict_aar_id_aar_id_fk` FOREIGN KEY (`aar_id`) REFERENCES `aar`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidate_verdict` ADD CONSTRAINT `candidate_verdict_candidate_id_member_id_fk` FOREIGN KEY (`candidate_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidate_verdict` ADD CONSTRAINT `candidate_verdict_decided_by_id_member_id_fk` FOREIGN KEY (`decided_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `candidate_answer_review_idx` ON `candidate_answer` (`review_id`);--> statement-breakpoint
CREATE INDEX `candidate_review_reviewer_idx` ON `candidate_review` (`reviewer_id`,`status`);--> statement-breakpoint
CREATE INDEX `candidate_review_candidate_idx` ON `candidate_review` (`candidate_id`);--> statement-breakpoint
CREATE INDEX `candidate_verdict_candidate_idx` ON `candidate_verdict` (`candidate_id`);--> statement-breakpoint
ALTER TABLE `member` ADD CONSTRAINT `member_mentor_id_member_id_fk` FOREIGN KEY (`mentor_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
INSERT INTO `aar_question` (`key`,`section`,`label`,`hint`,`type`,`target`,`required`,`in_stats`,`restricted`,`options`,`conditions`,`sort`,`active`) VALUES
('cand_good','candidate','Was lief gut?','Konkrete Situationen, in denen der Anwärter überzeugt hat.','text','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',10,true),
('cand_bad','candidate','Was lief nicht gut?','Was sollte der Anwärter beim nächsten Mal anders machen?','text','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',20,true),
('cand_tactics','candidate','Taktische Fehler','Fehler in Bewegung, Deckung, Feuerverteilung oder Lagebeurteilung. „Keine“ ist eine gültige Antwort.','text','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',30,true),
('cand_radio','candidate','Zugfunk','Disziplin, Kürze und Verständlichkeit auf dem Zugfunk. 1 = schlecht, 5 = sehr gut.','scale','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',40,true),
('cand_radio_note','candidate','Kommentar zum Zugfunk','','text','none',0,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',50,true),
('cand_formations','candidate','Formationen','Wie viel der Mission hat die Gruppe in sinnvollen Formationen verbracht (in Prozent)?','percent','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',60,true),
('cand_formations_note','candidate','Kommentar zu Formationen','','text','none',0,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',70,true),
('cand_decisions','candidate','Entscheidungsfindung','Schnell, nachvollziehbar und der Lage angemessen? 1 = schlecht, 5 = sehr gut.','scale','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',80,true),
('cand_combat','candidate','Kampffähigkeit der Gruppe','Zustand der Gruppe am Ende der Mission.','choice','none',1,0,0,'["Voll einsatzfähig", "Eingeschränkt", "Nicht mehr einsatzfähig"]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',90,true),
('cand_combat_note','candidate','Kommentar zur Kampffähigkeit','','text','none',0,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',100,true),
('cand_talk','candidate','Nachgespräch nötig?','Soll jemand mit dem Anwärter noch einmal sprechen?','yesno','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}',110,true),
('cand_s_conduct','candidate','Verhalten','Auftreten, Disziplin und Umgang im Einsatz. 1 = schlecht, 5 = sehr gut.','scale','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["simple"]}',210,true),
('cand_s_radio','candidate','Funk','1 = schlecht, 5 = sehr gut.','scale','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["simple"]}',220,true),
('cand_s_orders','candidate','Befehle umgesetzt','Hat der Anwärter Befehle verstanden und umgesetzt? 1 = schlecht, 5 = sehr gut.','scale','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["simple"]}',230,true),
('cand_s_good','candidate','Was lief gut?','','text','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["simple"]}',240,true),
('cand_s_improve','candidate','Was kann besser werden?','','text','none',1,0,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["simple"]}',250,true);--> statement-breakpoint
INSERT INTO `aar_question` (`key`,`section`,`label`,`hint`,`type`,`target`,`required`,`in_stats`,`restricted`,`options`,`conditions`,`sort`,`active`)
SELECT 'cand_talk_note','candidate','Worüber?','Kurz, damit das Nachgespräch vorbereitet werden kann.','text','none',1,0,0,'[]',JSON_SET('{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":["full"]}','$.ifAnswer',JSON_OBJECT('questionId',p.`id`,'values',JSON_ARRAY(1))),120,true FROM `aar_question` p WHERE p.`key` = 'cand_talk';--> statement-breakpoint
UPDATE `rank` SET `candidate_form` = 'full', `candidate_optional` = false, `candidate_reviewers` = JSON_ARRAY('mentor','platoon_lead','main_zeus'), `candidate_required` = JSON_ARRAY('mentor','platoon_lead') WHERE `name` = 'Fahnenjunker';--> statement-breakpoint
UPDATE `rank` SET `candidate_form` = 'full', `candidate_optional` = false, `candidate_reviewers` = JSON_ARRAY('main_zeus','platoon_lead','participant','mentor'), `candidate_required` = JSON_ARRAY('main_zeus') WHERE `name` = 'Fähnrich';--> statement-breakpoint
UPDATE `rank` SET `candidate_form` = 'full', `candidate_optional` = true, `candidate_reviewers` = JSON_ARRAY('main_zeus','participant','mentor'), `candidate_required` = JSON_ARRAY() WHERE `name` = 'Oberfähnrich';
