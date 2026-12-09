ALTER TABLE `mission` ADD `closed_at` datetime(3);--> statement-breakpoint
-- Bisher galt eine Mission mit dem Ende (ends_at) als vorbei: alle schon vorbei gelten als abgeschlossen
UPDATE `mission` SET `closed_at` = `ends_at` WHERE `ends_at` <= UTC_TIMESTAMP(3) AND `status` IN ('published', 'ended', 'cancelled');
