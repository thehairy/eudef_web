-- WUN-73: „Bester Spieler der Gruppe“ – Person wählen, Auswahl nur aus der eigenen Gruppe (Bezug „group“).
-- Einmal je Bogen, optional wie „Bester Spieler“; wer keine Gruppe hat, sieht die Frage nicht.
INSERT INTO `aar_question` (`key`,`section`,`label`,`hint`,`type`,`target`,`required`,`in_stats`,`restricted`,`options`,`conditions`,`sort`,`active`)
SELECT 'best_group','players','Bester Spieler der Gruppe','Wer war in deiner Gruppe am besten? Zur Auswahl stehen nur Mitglieder deiner eigenen Gruppe.','person','group',0,1,0,'[]','{"eventTypes":[],"respondent":"all","roleIds":[],"areaIds":[],"ifAnswer":null,"extraBlock":false,"hasLead":false,"leadLevels":[],"candidateForms":[]}',15,true
WHERE NOT EXISTS (SELECT 1 FROM `aar_question` WHERE `key` = 'best_group');
