-- WUN-51 Wunschwand: allgemeine Wünsche an Clan und Server ohne Ticket (Wünsche, +1, Kommentare). Nummer 0110,
-- weil 0109 für den Missionskalender (WUN-49) reserviert ist.
CREATE TABLE `clan_wish` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`author_id` int unsigned,
	`topic` varchar(24) NOT NULL DEFAULT '',
	`text` varchar(500) NOT NULL,
	`anonymous` boolean NOT NULL DEFAULT false,
	`status` enum('new','talk','plan','done','no','ticket','merged') NOT NULL DEFAULT 'new',
	`status_changed_at` datetime(3),
	`answer` varchar(1000) NOT NULL DEFAULT '',
	`answered_by_id` int unsigned,
	`answered_at` datetime(3),
	`hidden` boolean NOT NULL DEFAULT false,
	`hidden_reason` varchar(256) NOT NULL DEFAULT '',
	`merged_into_id` int unsigned,
	`ticket_key` varchar(16),
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`edited_at` datetime(3),
	CONSTRAINT `clan_wish_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clan_wish_comment` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`wish_id` int unsigned NOT NULL,
	`author_id` int unsigned,
	`text` varchar(300) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `clan_wish_comment_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `clan_wish_vote` (
	`wish_id` int unsigned NOT NULL,
	`member_id` int unsigned NOT NULL,
	`at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `clan_wish_vote_wish_id_member_id_pk` PRIMARY KEY(`wish_id`,`member_id`)
);
--> statement-breakpoint
ALTER TABLE `clan_wish` ADD CONSTRAINT `clan_wish_author_id_member_id_fk` FOREIGN KEY (`author_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clan_wish` ADD CONSTRAINT `clan_wish_answered_by_id_member_id_fk` FOREIGN KEY (`answered_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clan_wish` ADD CONSTRAINT `clan_wish_merged_into_id_clan_wish_id_fk` FOREIGN KEY (`merged_into_id`) REFERENCES `clan_wish`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clan_wish_comment` ADD CONSTRAINT `clan_wish_comment_wish_id_clan_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `clan_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clan_wish_comment` ADD CONSTRAINT `clan_wish_comment_author_id_member_id_fk` FOREIGN KEY (`author_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clan_wish_vote` ADD CONSTRAINT `clan_wish_vote_wish_id_clan_wish_id_fk` FOREIGN KEY (`wish_id`) REFERENCES `clan_wish`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `clan_wish_vote` ADD CONSTRAINT `clan_wish_vote_member_id_member_id_fk` FOREIGN KEY (`member_id`) REFERENCES `member`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `clan_wish_author_idx` ON `clan_wish` (`author_id`);--> statement-breakpoint
CREATE INDEX `clan_wish_status_idx` ON `clan_wish` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `clan_wish_comment_wish_idx` ON `clan_wish_comment` (`wish_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `clan_wish_comment_author_idx` ON `clan_wish_comment` (`author_id`);--> statement-breakpoint
CREATE INDEX `clan_wish_vote_member_idx` ON `clan_wish_vote` (`member_id`);