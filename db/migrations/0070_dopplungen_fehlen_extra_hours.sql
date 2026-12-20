-- extra_hours wurde nie beschrieben (Zusatzzeit läuft über training_booking kind 'extra'), die Tabelle ist leer.
DROP TABLE `extra_hours`;--> statement-breakpoint
-- Fehlen von Mitgliedern steht nur noch in `absence`. aar_slot.absence bleibt allein für Slots ohne Mitglied (Ehemalige aus den Altdaten).
UPDATE `aar_slot` SET `absence` = NULL WHERE `member_id` IS NOT NULL;
