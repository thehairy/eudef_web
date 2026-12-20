CREATE TABLE `job_run` (
	`name` varchar(64) NOT NULL,
	`last_run_at` datetime(3),
	`last_ok_at` datetime(3),
	`last_error` text,
	`locked_until` datetime(3),
	CONSTRAINT `job_run_name` PRIMARY KEY(`name`)
);
