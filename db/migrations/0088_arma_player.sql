CREATE TABLE `arma_player` (
	`member_id` int unsigned NOT NULL,
	`steam_id` varchar(32) NOT NULL,
	`rang` varchar(16),
	`rang_zahl` smallint NOT NULL DEFAULT 0,
	`synced_at` datetime(3) NOT NULL,
	CONSTRAINT `arma_player_member_id` PRIMARY KEY(`member_id`)
);
--> statement-breakpoint
CREATE INDEX `arma_player_steam_idx` ON `arma_player` (`steam_id`);