-- What the training block should achieve, in the runner's own words
ALTER TABLE training_blocks ADD COLUMN goal TEXT NOT NULL DEFAULT '';
