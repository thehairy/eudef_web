ALTER TABLE `mission` ADD `reminder2_note` varchar(1000) DEFAULT '' NOT NULL;--> statement-breakpoint
-- Bisher galt die Erinnerung für beide UPs: bestehende Missionen behalten sie auch beim 2nd UP
UPDATE `mission` SET `reminder2_note` = `reminder_note`;