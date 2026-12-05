ALTER TABLE `record_entry` MODIFY COLUMN `kind` enum('EINTRITT','BEFÖRDERUNG','DEGRADIERUNG','LAUFBAHN','DIENSTPOSTEN','DISCORD','FEHLEN','SANKTION','ENTLASSUNG','WIEDERAUFNAHME','QUALIFIKATION','KORREKTUR','SONSTIGES') NOT NULL;--> statement-breakpoint
ALTER TABLE `aar` ADD `result` enum('fulfilled','partial','failed');--> statement-breakpoint
ALTER TABLE `aar` ADD `extra_training` json;--> statement-breakpoint
ALTER TABLE `aar_slot` ADD `absence` enum('excused','unexcused');--> statement-breakpoint
ALTER TABLE `training_booking` ADD `kind` enum('training','trainer','extra') DEFAULT 'training' NOT NULL;