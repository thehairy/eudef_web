-- BUG-27: Die Sammelbegrenzung (BUG-26) hat Freigaben gesenkt, die vom Ausbildungscenter vergeben worden waren. Der
-- Merker unlock_grant blieb stehen, deshalb vergaben Ausbildungsregeln die Rolle nie wieder. Merker der Betroffenen
-- jeder bisherigen Begrenzung (audit_log roles.capUnlocks) löschen; künftig löscht die Begrenzung sie selbst.
DELETE g FROM `unlock_grant` g
JOIN `audit_log` a ON a.`action` = 'roles.capUnlocks' AND a.`entity` = 'role' AND a.`entity_id` = CAST(g.`role_id` AS CHAR)
JOIN JSON_TABLE(a.`data`, '$.changes[*]' COLUMNS (`member_id` INT PATH '$[0]')) jt ON jt.`member_id` = g.`member_id`;
