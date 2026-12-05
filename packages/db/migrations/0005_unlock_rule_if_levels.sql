ALTER TABLE `unlock_rule` ADD `if_levels` varchar(16) NOT NULL;--> statement-breakpoint
UPDATE `unlock_rule` SET `if_levels` = CASE `min_level` WHEN 'X' THEN 'X' WHEN '1' THEN 'X,1' WHEN '2' THEN 'X,1,2' ELSE 'X,1,2,N' END;
