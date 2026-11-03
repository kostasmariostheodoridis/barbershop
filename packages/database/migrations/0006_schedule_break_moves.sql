CREATE OR REPLACE FUNCTION validate_schedule_breaks() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid; targets uuid[];
BEGIN
  IF TG_OP = 'DELETE' THEN targets := ARRAY[OLD.schedule_id];
  ELSIF TG_OP = 'UPDATE' THEN targets := ARRAY[OLD.schedule_id, NEW.schedule_id];
  ELSE targets := ARRAY[NEW.schedule_id]; END IF;
  FOREACH target IN ARRAY targets LOOP
    IF EXISTS (
      SELECT 1 FROM weekly_schedule_periods b WHERE b.schedule_id = target AND b.kind = 'break'
      AND NOT EXISTS (SELECT 1 FROM weekly_schedule_periods w WHERE w.schedule_id = target AND w.kind = 'work' AND w.weekday = b.weekday AND w.start_minute <= b.start_minute AND w.end_minute >= b.end_minute)
    ) THEN RAISE EXCEPTION 'Break must be contained in a working period' USING ERRCODE='23514'; END IF;
  END LOOP;
  RETURN NULL;
END $$;
