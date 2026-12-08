ALTER TABLE `role` ADD `lead_area_id` int unsigned;--> statement-breakpoint
ALTER TABLE `role` ADD CONSTRAINT `role_lead_area_id_area_id_fk` FOREIGN KEY (`lead_area_id`) REFERENCES `area`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE `role` r JOIN `area` a ON a.`code` = 'San' SET r.`lead_area_id` = a.`id` WHERE r.`slug` IN ('leitenderarzt','ltdarzt');
