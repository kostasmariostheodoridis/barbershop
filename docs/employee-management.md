# Employee management

The owner creates employee records, assigns services, and manages active status in `/admin/employees`. An active employee without an active service qualification cannot receive public bookings. Deactivation hides the employee from public availability while preserving records and historical appointments. Updating qualifications is atomic with the employee and audit writes. Invalid service references reject the entire update, and stale versions cannot overwrite newer data.

The employee's professional record is separate from the login account. Owners provision or update access on the same admin page. Former sessions are rejected after a credential change or deactivation. Staff see their own diary in `/employee` and cannot open owner pages. The diary omits contact details and private booking tokens.

See [weekly schedules](weekly-schedules.md), [authentication](authentication.md) and [testing](TESTING.md).
