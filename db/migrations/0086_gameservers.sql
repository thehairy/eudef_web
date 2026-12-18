CREATE TABLE `game_server` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(80) NOT NULL,
	`host` varchar(255) NOT NULL,
	`game_port` smallint unsigned NOT NULL DEFAULT 2302,
	`query_port` smallint unsigned,
	`password` varchar(128) NOT NULL DEFAULT '',
	`note` varchar(255) NOT NULL DEFAULT '',
	`is_default` boolean NOT NULL DEFAULT false,
	`status_check` boolean NOT NULL DEFAULT false,
	`disabled` boolean NOT NULL DEFAULT false,
	`sort` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `game_server_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `mission` ADD `game_server_id` int unsigned;--> statement-breakpoint
ALTER TABLE `mission` ADD CONSTRAINT `mission_game_server_id_game_server_id_fk` FOREIGN KEY (`game_server_id`) REFERENCES `game_server`(`id`) ON DELETE set null ON UPDATE no action;