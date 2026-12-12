CREATE TABLE `bingo_card` (
	`mission_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`cells` json NOT NULL,
	`dealt_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `bingo_card_mission_id_member_id_pk` PRIMARY KEY(`mission_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `bingo_field` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`text` varchar(80) NOT NULL,
	`subject_id` int unsigned,
	`created_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `bingo_field_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bingo_objection` (
	`report_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `bingo_objection_report_id_member_id_pk` PRIMARY KEY(`report_id`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `bingo_player` (
	`member_id` int unsigned NOT NULL,
	`notify` boolean NOT NULL DEFAULT true,
	`joined_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `bingo_player_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
CREATE TABLE `bingo_report` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`mission_id` int unsigned NOT NULL,
	`ref` varchar(24) NOT NULL,
	`reported_by_id` int unsigned,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `bingo_report_id` PRIMARY KEY(`id`),
	CONSTRAINT `bingo_report_mission_ref_uq` UNIQUE(`mission_id`,`ref`)
);
--> statement-breakpoint
CREATE TABLE `bingo_round` (
	`mission_id` int unsigned NOT NULL,
	`dealt_at` datetime(3) NOT NULL,
	`finished_at` datetime(3),
	`posted_at` datetime(3),
	CONSTRAINT `bingo_round_mission_id` PRIMARY KEY(`mission_id`)
);
--> statement-breakpoint
ALTER TABLE `bingo_card` ADD CONSTRAINT `bingo_card_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_card` ADD CONSTRAINT `bingo_card_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_field` ADD CONSTRAINT `bingo_field_subject_id_member_id_fk` FOREIGN KEY (`subject_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_field` ADD CONSTRAINT `bingo_field_created_by_id_member_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_objection` ADD CONSTRAINT `bingo_objection_report_id_bingo_report_id_fk` FOREIGN KEY (`report_id`) REFERENCES `bingo_report`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_objection` ADD CONSTRAINT `bingo_objection_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_player` ADD CONSTRAINT `bingo_player_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_report` ADD CONSTRAINT `bingo_report_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_report` ADD CONSTRAINT `bingo_report_reported_by_id_member_id_fk` FOREIGN KEY (`reported_by_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bingo_round` ADD CONSTRAINT `bingo_round_mission_id_mission_id_fk` FOREIGN KEY (`mission_id`) REFERENCES `mission`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `bingo_field_subject_idx` ON `bingo_field` (`subject_id`);--> statement-breakpoint
INSERT INTO `bingo_field` (`text`) VALUES
	('Kein Funk (Funkstille über 2 Min)'), ('Teamkill'), ('Fahrzeug im Graben'), ('„Wer hat die Karte?“'),
	('Funkspruch im falschen Netz'), ('Arma stürzt bei jemandem ab'), ('Heli landet daneben'), ('Sani als Erster down'),
	('Rauch in falscher Farbe'), ('Granate prallt zurück'), ('„Kurze Pause“ über 5 Min'), ('Jemand verläuft sich'),
	('Zeus spawnt einen Panzer'), ('Desync-Sprung'), ('Mod fehlt beim Einloggen'), ('Zwei reden gleichzeitig im Funk'),
	('Falsche Frequenz eingestellt'), ('Befehl dreimal wiederholt'), ('Fahrzeug fährt ohne die Hälfte los'), ('Beschuss auf eigenes Fahrzeug'),
	('Jemand hat keine Munition mehr'), ('„Kann mich jemand hören?“');
