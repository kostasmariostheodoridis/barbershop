# Project status

The initial local catalog and owner authentication grew into staff qualifications, recurring schedules, date exceptions, transactional bookings and adjustments. Subsequent work added the notification queue, 24-hour reminders, the live calendar, daily/weekly/monthly views, appointment outcomes, employee diaries, and customer management.

The portfolio preparation phase verified the setup against actual PostgreSQL 18 and Mailpit, including browser bookings and staff/owner isolation. It updated the dependency lockfile, made demo initialization repeatable, and added lint and focused React regression checks. Current coverage and commands are in [testing](TESTING.md).

This repository presents a local, single-installation demonstration. Public operation, recovery procedures, and delivery to a production email provider are discussed in [deployment considerations](DEPLOYMENT.md).
