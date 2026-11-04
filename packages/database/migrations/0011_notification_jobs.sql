CREATE TABLE notification_jobs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 event_id bigint NOT NULL UNIQUE REFERENCES appointment_events(id) ON DELETE RESTRICT,
 appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
 payload jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','sent','failed')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 available_at timestamptz NOT NULL DEFAULT now(),
 lease_until timestamptz, lease_token uuid,
 last_error text, sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_jobs_queue_idx ON notification_jobs(status,available_at,id);
CREATE FUNCTION enqueue_appointment_notification() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO notification_jobs(event_id,appointment_id,payload)
 SELECT NEW.id,a.id,jsonb_build_object(
  'kind',NEW.kind,'appointmentId',a.id,'requestId',a.request_id,'reference',a.reference,
  'customerName',a.customer_name,'email',a.email,'serviceName',a.service_name,
  'employeeName',a.employee_name,'startAt',a.start_at,'endAt',a.end_at,
  'durationMinutes',a.duration_minutes,'priceCents',a.price_cents,'timezone',a.timezone,
  'businessName',b.name,'details',NEW.details)
 FROM appointments a CROSS JOIN business_settings b
 WHERE a.id=NEW.appointment_id AND b.singleton AND a.email IS NOT NULL AND a.email<>''
 AND NEW.kind IN ('created','rescheduled','cancelled');
 RETURN NEW;
END $$;
CREATE TRIGGER appointment_notification AFTER INSERT ON appointment_events
 FOR EACH ROW EXECUTE FUNCTION enqueue_appointment_notification();
