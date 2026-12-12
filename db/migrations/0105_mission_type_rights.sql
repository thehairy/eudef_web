-- FED-8: Ausbildung und Manöver bekommen je eine eigene Funktion. Bisher durfte jeder mit „Missionen erstellen“
-- jeden Typ anlegen; damit sich nichts ändert, erhält jede Laufbahn, jeder Dienstposten und jedes Mitglied mit
-- „Missionen erstellen“ beide neuen Funktionen. Texte = Startwert aus @eudef/domain PERMISSIONS. Ohne Katalog (frische
-- Datenbank) passiert nichts: dann legt das Portal die Funktionen in Code-Reihenfolge an.
INSERT IGNORE INTO `permission` (`key`, `name`, `area`, `description`, `sort`)
	SELECT n.`key`, n.`name`, 'Missionen', n.`description`, o.`sort`
	FROM `permission` o
	JOIN (
		SELECT 'mission.training' AS `key`, 'Ausbildungen erstellen' AS `name`, 'Zusammen mit „Missionen erstellen“: Typ Ausbildung im Assistenten wählen und die Art einer Mission auf Ausbildung ändern.' AS `description`
		UNION ALL SELECT 'mission.drill', 'Manöver erstellen', 'Zusammen mit „Missionen erstellen“: Typ Manöver im Assistenten wählen und die Art einer Mission auf Manöver ändern.'
	) n
	WHERE o.`key` = 'mission.create'--> statement-breakpoint
INSERT INTO `permission_grant` (`permission_id`, `career_id`, `post_id`, `member_id`)
	SELECT n.`id`, g.`career_id`, g.`post_id`, g.`member_id`
	FROM `permission_grant` g
	JOIN `permission` o ON o.`id` = g.`permission_id` AND o.`key` = 'mission.create'
	JOIN `permission` n ON n.`key` IN ('mission.training', 'mission.drill')
	-- NULL-sicher vergleichen: der eindeutige Index greift bei NULL-Spalten nicht
	WHERE NOT EXISTS (
		SELECT 1 FROM `permission_grant` x
		WHERE x.`permission_id` = n.`id` AND x.`career_id` <=> g.`career_id` AND x.`post_id` <=> g.`post_id` AND x.`member_id` <=> g.`member_id`
	);--> statement-breakpoint
INSERT INTO `grant_log` (`actor_id`, `text`, `data`)
	SELECT NULL, '„Ausbildungen erstellen“ und „Manöver erstellen“ an alle mit „Missionen erstellen“ vergeben (Migration)', JSON_OBJECT('grants', COUNT(*))
	FROM `permission_grant` g JOIN `permission` n ON n.`id` = g.`permission_id` AND n.`key` IN ('mission.training', 'mission.drill')
	HAVING COUNT(*) > 0;
