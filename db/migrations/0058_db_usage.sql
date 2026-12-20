CREATE TABLE `db_migration_seen` (
	`migration_at` bigint NOT NULL,
	`hash` varchar(64) NOT NULL,
	`seen_at` datetime(3),
	`build` varchar(40),
	CONSTRAINT `db_migration_seen_migration_at` PRIMARY KEY(`migration_at`)
);
--> statement-breakpoint
CREATE TABLE `db_size_snapshot` (
	`day` date NOT NULL,
	`table_name` varchar(64) NOT NULL,
	`row_count` bigint unsigned NOT NULL,
	`data_bytes` bigint unsigned NOT NULL,
	`index_bytes` bigint unsigned NOT NULL,
	CONSTRAINT `db_size_snapshot_day_table_name_pk` PRIMARY KEY(`day`,`table_name`)
);
