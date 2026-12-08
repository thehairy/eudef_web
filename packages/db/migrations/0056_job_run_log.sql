CREATE TABLE `job_run_log` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`job` varchar(64) NOT NULL,
	`started_at` datetime(3) NOT NULL,
	`duration_ms` int unsigned NOT NULL,
	`ok` boolean NOT NULL,
	`manual` boolean NOT NULL DEFAULT false,
	`result` varchar(160),
	`error` varchar(1000),
	CONSTRAINT `job_run_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `job_run_log_job` ON `job_run_log` (`job`,`started_at`);--> statement-breakpoint
CREATE INDEX `job_run_log_started` ON `job_run_log` (`started_at`);