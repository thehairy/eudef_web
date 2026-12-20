CREATE TABLE `live_rev` (
	`scope` varchar(64) NOT NULL,
	`rev` int unsigned NOT NULL DEFAULT 0,
	`updated_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	CONSTRAINT `live_rev_scope` PRIMARY KEY(`scope`)
);
