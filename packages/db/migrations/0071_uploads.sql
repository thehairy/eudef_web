-- Alle Bilder und Dateien in eine Tabelle `upload` (echte Binärdaten statt Base64). Übernimmt jede vorhandene Datei,
-- erst danach fallen die alten Tabellen und Spalten weg. `src` ist nur für die Zuordnung während dieser Migration.
CREATE TABLE `upload` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('rank_insignia','map_image','briefing','changelog','landing','gallery','wish') NOT NULL,
	`key` varchar(48),
	`mime` varchar(64) NOT NULL,
	`bytes` int unsigned NOT NULL,
	`data` mediumblob NOT NULL,
	`uploaded_by_id` int unsigned,
	`created_at` datetime(3) NOT NULL DEFAULT (CURRENT_TIMESTAMP(3)),
	`src` varchar(40),
	CONSTRAINT `upload_id` PRIMARY KEY(`id`),
	CONSTRAINT `upload_key_uq` UNIQUE(`key`),
	INDEX `upload_src_tmp` (`src`)
);
--> statement-breakpoint
-- Startseite zuerst und mit derselben ID: der Seiteninhalt (JSON) verweist per ID auf seine Bilder
INSERT INTO `upload` (`id`, `kind`, `mime`, `bytes`, `data`, `uploaded_by_id`, `created_at`)
  SELECT `id`, 'landing', `mime`, `bytes`, FROM_BASE64(`data`), `uploaded_by_id`, `created_at` FROM `landing_image`;--> statement-breakpoint
-- Changelog: der Schlüssel bleibt, Punkte und Discord-Posts verweisen darauf
INSERT INTO `upload` (`kind`, `key`, `mime`, `bytes`, `data`, `uploaded_by_id`, `created_at`)
  SELECT 'changelog', `key`, `mime`, `bytes`, FROM_BASE64(`data`), `uploaded_by_id`, `created_at` FROM `changelog_image`;--> statement-breakpoint
INSERT INTO `upload` (`kind`, `mime`, `bytes`, `data`, `created_at`, `src`)
  SELECT 'rank_insignia', `mime`, LENGTH(FROM_BASE64(`data`)), FROM_BASE64(`data`), `updated_at`, CONCAT('rank:', `rank_id`) FROM `rank_insignia`;--> statement-breakpoint
INSERT INTO `upload` (`kind`, `mime`, `bytes`, `data`, `created_at`, `src`)
  SELECT 'map_image', `mime`, LENGTH(FROM_BASE64(`data`)), FROM_BASE64(`data`), `updated_at`, CONCAT('map:', `map_id`) FROM `catalog_map_image`;--> statement-breakpoint
INSERT INTO `upload` (`kind`, `mime`, `bytes`, `data`, `uploaded_by_id`, `created_at`, `src`)
  SELECT 'briefing', `mime`, `bytes`, FROM_BASE64(`data`), `uploaded_by_id`, `created_at`, CONCAT('briefing:', `id`) FROM `briefing_attachment`;--> statement-breakpoint
INSERT INTO `upload` (`kind`, `mime`, `bytes`, `data`, `uploaded_by_id`, `created_at`, `src`)
  SELECT 'gallery', f.`mime`, f.`bytes`, f.`data`, i.`uploader_id`, i.`created_at`, CONCAT('gallery:', f.`image_id`, ':', f.`variant`)
  FROM `gallery_file` f JOIN `gallery_image` i ON i.`id` = f.`image_id`;--> statement-breakpoint
INSERT INTO `upload` (`kind`, `mime`, `bytes`, `data`, `uploaded_by_id`, `created_at`, `src`)
  SELECT 'wish', `mime`, `bytes`, `data`, `uploader_id`, `created_at`, CONCAT('wish:', `id`) FROM `portal_wish_file`;--> statement-breakpoint
ALTER TABLE `rank` ADD `insignia_upload_id` int unsigned;--> statement-breakpoint
UPDATE `rank` r JOIN `upload` u ON u.`src` = CONCAT('rank:', r.`id`) SET r.`insignia_upload_id` = u.`id`;--> statement-breakpoint
ALTER TABLE `catalog_map` ADD `image_upload_id` int unsigned;--> statement-breakpoint
UPDATE `catalog_map` m JOIN `upload` u ON u.`src` = CONCAT('map:', m.`id`) SET m.`image_upload_id` = u.`id`;--> statement-breakpoint
ALTER TABLE `briefing_attachment` ADD `upload_id` int unsigned;--> statement-breakpoint
UPDATE `briefing_attachment` b JOIN `upload` u ON u.`src` = CONCAT('briefing:', b.`id`) SET b.`upload_id` = u.`id`;--> statement-breakpoint
ALTER TABLE `briefing_attachment` MODIFY COLUMN `upload_id` int unsigned NOT NULL;--> statement-breakpoint
ALTER TABLE `portal_wish_file` ADD `upload_id` int unsigned;--> statement-breakpoint
UPDATE `portal_wish_file` w JOIN `upload` u ON u.`src` = CONCAT('wish:', w.`id`) SET w.`upload_id` = u.`id`;--> statement-breakpoint
ALTER TABLE `portal_wish_file` MODIFY COLUMN `upload_id` int unsigned NOT NULL;--> statement-breakpoint
ALTER TABLE `gallery_image` ADD `large_upload_id` int unsigned;--> statement-breakpoint
ALTER TABLE `gallery_image` ADD `thumb_upload_id` int unsigned;--> statement-breakpoint
UPDATE `gallery_image` i JOIN `upload` u ON u.`src` = CONCAT('gallery:', i.`id`, ':large') SET i.`large_upload_id` = u.`id`;--> statement-breakpoint
UPDATE `gallery_image` i JOIN `upload` u ON u.`src` = CONCAT('gallery:', i.`id`, ':thumb') SET i.`thumb_upload_id` = u.`id`;--> statement-breakpoint
-- Bilder ohne Datei (gab es nicht, falls doch: ohne Daten nicht anzeigbar) fallen weg, damit NOT NULL greift
DELETE FROM `gallery_image` WHERE `large_upload_id` IS NULL OR `thumb_upload_id` IS NULL;--> statement-breakpoint
ALTER TABLE `gallery_image` MODIFY COLUMN `large_upload_id` int unsigned NOT NULL;--> statement-breakpoint
ALTER TABLE `gallery_image` MODIFY COLUMN `thumb_upload_id` int unsigned NOT NULL;--> statement-breakpoint
ALTER TABLE `upload` DROP INDEX `upload_src_tmp`;--> statement-breakpoint
ALTER TABLE `upload` DROP COLUMN `src`;--> statement-breakpoint
DROP TABLE `catalog_map_image`;--> statement-breakpoint
DROP TABLE `changelog_image`;--> statement-breakpoint
DROP TABLE `rank_insignia`;--> statement-breakpoint
DROP TABLE `landing_image`;--> statement-breakpoint
DROP TABLE `gallery_file`;--> statement-breakpoint
ALTER TABLE `briefing_attachment` DROP COLUMN `mime`;--> statement-breakpoint
ALTER TABLE `briefing_attachment` DROP COLUMN `bytes`;--> statement-breakpoint
ALTER TABLE `briefing_attachment` DROP COLUMN `data`;--> statement-breakpoint
ALTER TABLE `portal_wish_file` DROP COLUMN `mime`;--> statement-breakpoint
ALTER TABLE `portal_wish_file` DROP COLUMN `bytes`;--> statement-breakpoint
ALTER TABLE `portal_wish_file` DROP COLUMN `data`;--> statement-breakpoint
ALTER TABLE `upload` ADD CONSTRAINT `upload_uploaded_by_id_member_id_fk` FOREIGN KEY (`uploaded_by_id`) REFERENCES `member`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `upload_kind_created_idx` ON `upload` (`kind`,`created_at`);--> statement-breakpoint
ALTER TABLE `catalog_map` ADD CONSTRAINT `catalog_map_image_upload_id_upload_id_fk` FOREIGN KEY (`image_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `briefing_attachment` ADD CONSTRAINT `briefing_attachment_upload_id_upload_id_fk` FOREIGN KEY (`upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rank` ADD CONSTRAINT `rank_insignia_upload_id_upload_id_fk` FOREIGN KEY (`insignia_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `portal_wish_file` ADD CONSTRAINT `portal_wish_file_upload_id_upload_id_fk` FOREIGN KEY (`upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_image` ADD CONSTRAINT `gallery_image_large_upload_id_upload_id_fk` FOREIGN KEY (`large_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `gallery_image` ADD CONSTRAINT `gallery_image_thumb_upload_id_upload_id_fk` FOREIGN KEY (`thumb_upload_id`) REFERENCES `upload`(`id`) ON DELETE no action ON UPDATE no action;
