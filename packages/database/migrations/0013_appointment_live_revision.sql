CREATE TABLE appointment_live_state (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0)
);
INSERT INTO appointment_live_state(singleton) VALUES(true);
CREATE FUNCTION bump_appointment_live_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN UPDATE appointment_live_state SET revision=revision+1 WHERE singleton; RETURN NULL; END $$;
CREATE TRIGGER appointment_live_revision AFTER INSERT OR UPDATE OR DELETE ON appointments
 FOR EACH STATEMENT EXECUTE FUNCTION bump_appointment_live_revision();
