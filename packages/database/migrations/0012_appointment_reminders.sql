ALTER TABLE notification_jobs DROP CONSTRAINT notification_jobs_event_id_key;
ALTER TABLE notification_jobs ADD COLUMN job_type text NOT NULL DEFAULT 'event' CHECK(job_type IN ('event','reminder'));
ALTER TABLE notification_jobs ADD COLUMN appointment_version integer;
ALTER TABLE notification_jobs ADD CONSTRAINT notification_jobs_event_type_unique UNIQUE(event_id,job_type);
ALTER TABLE notification_jobs ADD CONSTRAINT notification_jobs_version_check CHECK((job_type='reminder' AND appointment_version IS NOT NULL AND appointment_version>0) OR (job_type='event' AND appointment_version IS NULL));
ALTER TABLE notification_jobs DROP CONSTRAINT notification_jobs_status_check;
ALTER TABLE notification_jobs ADD CONSTRAINT notification_jobs_status_check CHECK(status IN ('pending','processing','sent','failed','cancelled'));
CREATE UNIQUE INDEX notification_reminder_version_unique ON notification_jobs(appointment_id,appointment_version) WHERE job_type='reminder';
CREATE FUNCTION schedule_appointment_reminder() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind NOT IN ('created','rescheduled','cancelled') THEN RETURN NEW; END IF;
 UPDATE notification_jobs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE appointment_id=NEW.appointment_id AND job_type='reminder' AND status IN ('pending','processing');
 IF NEW.kind IN ('created','rescheduled') THEN
  INSERT INTO notification_jobs(event_id,appointment_id,job_type,appointment_version,payload,available_at)
  SELECT NEW.id,a.id,'reminder',a.version,jsonb_build_object(
   'kind','reminder','appointmentId',a.id,'requestId',a.request_id,'reference',a.reference,
   'customerName',a.customer_name,'email',a.email,'serviceName',a.service_name,
   'employeeName',a.employee_name,'startAt',a.start_at,'endAt',a.end_at,
   'durationMinutes',a.duration_minutes,'priceCents',a.price_cents,'timezone',a.timezone,
   'businessName',b.name,'details','{}'::jsonb),a.start_at-interval '24 hours'
  FROM appointments a CROSS JOIN business_settings b
  WHERE a.id=NEW.appointment_id AND b.singleton AND a.status='confirmed'
   AND a.email IS NOT NULL AND a.email<>'' AND a.start_at>now()+interval '24 hours';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER appointment_reminder AFTER INSERT ON appointment_events
 FOR EACH ROW EXECUTE FUNCTION schedule_appointment_reminder();
-- Schedule existing eligible bookings once; never resend old immediate events.
INSERT INTO notification_jobs(event_id,appointment_id,job_type,appointment_version,payload,available_at)
SELECT e.id,a.id,'reminder',a.version,jsonb_build_object(
 'kind','reminder','appointmentId',a.id,'requestId',a.request_id,'reference',a.reference,
 'customerName',a.customer_name,'email',a.email,'serviceName',a.service_name,
 'employeeName',a.employee_name,'startAt',a.start_at,'endAt',a.end_at,
 'durationMinutes',a.duration_minutes,'priceCents',a.price_cents,'timezone',a.timezone,
 'businessName',b.name,'details','{}'::jsonb),a.start_at-interval '24 hours'
FROM appointments a CROSS JOIN business_settings b
JOIN LATERAL (SELECT id FROM appointment_events WHERE appointment_id=a.id AND kind IN ('created','rescheduled') ORDER BY id DESC LIMIT 1) e ON true
WHERE b.singleton AND a.status='confirmed' AND a.email IS NOT NULL AND a.email<>'' AND a.start_at>now()+interval '24 hours';
