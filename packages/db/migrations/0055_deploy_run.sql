CREATE TABLE `deploy_run` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`sha` varchar(40) NOT NULL,
	`built_at` datetime(3),
	`started_at` datetime(3) NOT NULL,
	`migrate_ms` int unsigned,
	CONSTRAINT `deploy_run_id` PRIMARY KEY(`id`),
	CONSTRAINT `deploy_run_sha` UNIQUE(`sha`)
);
