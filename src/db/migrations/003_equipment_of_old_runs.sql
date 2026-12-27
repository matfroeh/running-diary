-- Corrects data from running-scheduler. Runs were linked to equipment by name there. If a shoe was renamed and a new one
-- got its old name, the runs of the old shoe were linked to the new one. The totals were kept with a negative distance
-- "used before" on the new shoe and the same positive one on the old shoe.
-- The conversion tool runs this file again on the converted data.
CREATE TEMP TABLE wrong_links AS
SELECT run_equipment.run_id, new.id AS new_id, old.id AS old_id, runs.distance, runs.duration
FROM equipment AS new
  JOIN equipment AS old ON old.id <> new.id AND old.base_distance > 0
  JOIN run_equipment ON run_equipment.equipment_id = new.id
  JOIN runs ON runs.id = run_equipment.run_id AND runs.local_date < new.in_use_since
-- The runs before the new shoe was used add up to exactly what the old shoe is missing
WHERE abs(old.base_distance - (
    SELECT sum(r.distance) FROM run_equipment AS link JOIN runs AS r ON r.id = link.run_id
    WHERE link.equipment_id = new.id AND r.local_date < new.in_use_since
  )) < 1;

INSERT OR IGNORE INTO run_equipment (run_id, equipment_id) SELECT run_id, old_id FROM wrong_links;
DELETE FROM run_equipment WHERE (run_id, equipment_id) IN (SELECT run_id, new_id FROM wrong_links);

UPDATE equipment SET
  base_distance = base_distance - (SELECT sum(distance) FROM wrong_links WHERE old_id = equipment.id),
  base_duration = base_duration - (SELECT sum(duration) FROM wrong_links WHERE old_id = equipment.id)
WHERE id IN (SELECT old_id FROM wrong_links);

DROP TABLE wrong_links;

-- A negative value makes no sense: it is left over from the correction above, or from old totals that were not updated
-- when a run was changed
UPDATE equipment SET base_distance = 0 WHERE base_distance < 1;
UPDATE equipment SET base_duration = 0 WHERE base_duration < 0;
